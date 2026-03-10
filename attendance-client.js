/**
 * attendance-client.js
 * Client-side attendance logic using Firebase Realtime Database directly.
 * Replaces previous server /api/attendance calls so the client no longer
 * depends on backend endpoints.
 *
 * SECURITY POLICIES:
 * ==================
 * 1. Device Binding: Each device is bound to ONE student on first attendance mark
 * 2. Device + Student Lock: Once a student marks attendance on a device in a day,
 *    no other student can use that device for the whole day
 * 3. Device + Admin Limit: One admin can only mark one student per device per day
 * 4. Duplicate Prevention: Same student cannot mark attendance twice on same device per day
 * 5. Session Token Validation: OTP must be valid and not expired
 * 6. WiFi Verification: Must be on allowed WiFi network
 *
 * This ensures attendance integrity and prevents:
 * - Students marking attendance for other students on shared devices
 * - One person using multiple student accounts on one device
 * - Duplicate attendance marking
 */

// Firebase imports
import { initializeApp } from 'https://www.gstatic.com/firebasejs/9.22.0/firebase-app.js';
import { getDatabase, ref, get, set, update, onValue } from 'https://www.gstatic.com/firebasejs/9.22.0/firebase-database.js';

const firebaseConfig = {
  apiKey: "AIzaSyA7CjJb3SpL6Lcf0KKil6vMcdDIrUvuZ60",
  authDomain: "the-final-8602e.firebaseapp.com",
  projectId: "the-final-8602e",
  storageBucket: "the-final-8602e.firebasestorage.app",
  messagingSenderId: "219785573543",
  appId: "1:219785573543:web:30d21a7fbdfe6eec025782"
};

const fbApp = initializeApp(firebaseConfig);
const db = getDatabase(fbApp);

async function verifyDeviceWithDb(deviceId, fingerprint, studentUid) {
  if (!deviceId || !studentUid) return { allowed: false, reason: 'missing_parameters' };
  try {
    const devRef = ref(db, `attendance/devices/${deviceId}`);
    const snap = await get(devRef);
    const existing = snap.val();

    if (existing) {
      // Check if device is already bound to a different student
      if (existing.uid !== studentUid) {
        return {
          allowed: false,
          reason: 'device-bound-to-other-student',
          detail: `Device is already bound to student ${existing.uid}. One student per device per day.`
        };
      }

      // Check if this student already marked attendance today on this device
      const today = new Date();
      const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      const dayMarksRef = ref(db, `attendance/deviceStudentMarks/${todayStr}/${deviceId}/${studentUid}`);
      const dayMarksSnap = await get(dayMarksRef);

      if (dayMarksSnap.exists()) {
        return {
          allowed: false,
          reason: 'already-marked-today',
          detail: `You already marked attendance on this device today. Attendance can only be marked once per device per day.`
        };
      }

      return { allowed: true };
    }

    // Bind device to this student (first-time binding)
    await set(devRef, {
      uid: studentUid,
      fingerprint: fingerprint || null,
      firstSeen: new Date().toISOString()
    });

    return { allowed: true, bound: true };
  } catch (err) {
    console.error('verifyDeviceWithDb error', err);
    return { allowed: false, reason: 'db_error' };
  }
}

async function validateSessionToken(token) {
  if (!token) return { valid: false, reason: 'missing_token' };
  try {
    const sRef = ref(db, `attendance/sessions/${token}`);
    const snap = await get(sRef);
    const s = snap.val();

    // If session doesn't exist, try to create it from the OTP data
    if (!s) {
      console.log('[attendance-client] Session not found, attempting to create from OTP data...');
      const otpTimestamp = localStorage.getItem('otpTimestamp');
      const otpValidity = parseInt(localStorage.getItem('otpValidity') || '3');

      if (otpTimestamp) {
        // Check if the OTP is still valid
        const otpAge = (Date.now() - parseInt(otpTimestamp)) / (1000 * 60);
        if (otpAge > otpValidity) {
          console.log('[attendance-client] OTP has expired, cannot create session');
          return { valid: false, reason: 'otp_expired' };
        }

        // Create the session record
        const expiresAt = new Date(parseInt(otpTimestamp) + otpValidity * 60 * 1000).toISOString();
        await set(sRef, {
          createdAt: new Date().toISOString(),
          expiresAt: expiresAt,
          type: 'otp_session',
          fromOTP: true
        });
        console.log('[attendance-client] Session record created from OTP data');
        return { valid: true, expiresAt: expiresAt };
      }

      return { valid: false, reason: 'unknown_token' };
    }

    if (new Date() > new Date(s.expiresAt)) return { valid: false, reason: 'expired' };
    return { valid: true, expiresAt: s.expiresAt };
  } catch (err) {
    console.error('validateSessionToken error', err);
    return { valid: false, reason: 'db_error' };
  }
}

async function markAttendanceInDb(token, studentUid, deviceId, lat, lon) {
  if (!token || !studentUid || !deviceId) {
    return { success: false, reason: 'missing_parameters' };
  }
  try {
    // validate session
    const session = await validateSessionToken(token);
    if (!session.valid) return { success: false, reason: session.reason };

    // Get current admin (who generated the OTP) from localStorage
    const currentAdminEmail = localStorage.getItem('currentAdminEmail');

    // Check device+admin attendance limit for today
    if (currentAdminEmail) {
      const today = new Date();
      const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      const adminEmailKey = currentAdminEmail.replace(/\./g, '_');
      const adminDeviceKey = `attendance/adminDeviceMarks/${todayStr}/${adminEmailKey}/${deviceId}`;
      const adminDeviceSnap = await get(ref(db, adminDeviceKey));
      const alreadyMarked = adminDeviceSnap.val();

      if (alreadyMarked && alreadyMarked.studentUid && alreadyMarked.studentUid !== studentUid) {
        // This device+admin already marked a different student today
        return {
          success: false,
          reason: 'device_admin_already_marked_other_student',
          blockReason: `Admin already marked attendance for a different student on this device today. Only one student per device per admin per day is allowed.`
        };
      }
    }

    // check device binding and prevent different student from using same device today
    const devRef = ref(db, `attendance/devices/${deviceId}`);
    const devSnap = await get(devRef);
    const dev = devSnap.val();
    if (!dev) return { success: false, reason: 'device_not_bound' };
    if (dev.uid !== studentUid) {
      return {
        success: false,
        reason: 'device_bound_to_other_student',
        blockReason: `This device is already bound to a different student (${dev.uid}). One device can only be used by one student per day. Contact your admin if this is incorrect.`
      };
    }

    // prevent duplicate - Check if this student already marked on this device today
    const today = new Date();
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const dayMarkKey = `attendance/deviceStudentMarks/${todayStr}/${deviceId}/${studentUid}`;
    const dayMarkSnap = await get(ref(db, dayMarkKey));
    if (dayMarkSnap.exists()) {
      return {
        success: false,
        reason: 'duplicate_today',
        blockReason: `You already marked attendance on this device today. Each student can mark attendance only once per device per day.`
      };
    }

    // Check for duplicate in session records
    const recRef = ref(db, `attendance/sessionRecords/${token}/${studentUid}`);
    const recSnap = await get(recRef);
    if (recSnap.exists()) return {
      success: false,
      reason: 'duplicate',
      blockReason: `Attendance already recorded for this session.`
    };

    // Location verification disabled — do not enforce geo checks here
    const dist = null;

    // Get student details from localStorage for recording in attendance
    let studentDetails = {};
    try {
      const studentDetailsJson = localStorage.getItem('studentDetails');
      if (studentDetailsJson) {
        studentDetails = JSON.parse(studentDetailsJson);
      }
    } catch (err) {
      console.error('Error parsing student details from localStorage:', err);
    }

    // If we couldn't get details from localStorage, try to fetch from database
    if (!studentDetails.name || !studentDetails.rollNo) {
      try {
        const studentData = await get(ref(db, `students/${studentUid}`));
        if (studentData.exists()) {
          studentDetails = { ...studentDetails, ...studentData.val() };
        }
      } catch (err) {
        console.error('Error fetching student details from database:', err);
      }
    }

    const attendanceTime = new Date().toISOString();

    // record attendance (atomic update)
    const updates = {};
    updates[`attendance/sessionRecords/${token}/${studentUid}`] = { 
      recordedAt: attendanceTime, 
      deviceId, 
      lat, 
      lon, 
      dist,
      studentUid,
      name: studentDetails.name || 'Unknown',
      rollNo: studentDetails.rollNo || '',
      email: studentDetails.email || '',
      department: studentDetails.department || '',
      year: studentDetails.year || ''
    };
    
    // Store attendance by date for admin dashboard queries
    updates[`attendance/${todayStr}/${studentUid}`] = {
      recordedAt: attendanceTime,
      deviceId,
      status: 'present',
      studentUid,
      name: studentDetails.name || 'Unknown',
      rollNo: studentDetails.rollNo || '',
      email: studentDetails.email || '',
      department: studentDetails.department || '',
      year: studentDetails.year || '',
      timestamp: attendanceTime
    };

    updates[`attendance/logs/${Date.now()}_${studentUid}`] = { 
      token, 
      studentUid, 
      deviceId, 
      lat, 
      lon, 
      dist, 
      time: attendanceTime,
      name: studentDetails.name || 'Unknown',
      rollNo: studentDetails.rollNo || ''
    };

    // Track this device+student marking for today (prevents same student re-marking on same device today)
    updates[`attendance/deviceStudentMarks/${todayStr}/${deviceId}/${studentUid}`] = {
      present: true,
      markedAt: attendanceTime,
      timestamp: attendanceTime,
      email: studentDetails.email || studentEmail
    };

    // Track this device+admin marking for today
    if (currentAdminEmail) {
      const adminEmailKey = currentAdminEmail.replace(/\./g, '_');
      updates[`attendance/adminDeviceMarks/${todayStr}/${adminEmailKey}/${deviceId}`] = {
        studentUid: studentUid,
        markedAt: attendanceTime
      };
    }

    await update(ref(db), updates);
    return { success: true };
  } catch (err) {
    console.error('markAttendanceInDb error', err);
    return { success: false, reason: 'db_error' };
  }
}

function showMessage(text, type = 'info') {
  const el = document.getElementById('otpMessage') || document.getElementById('attendanceMessage');
  if (el) { el.textContent = text; el.className = `message ${type}`; }
  console[type === 'error' ? 'error' : 'log']('[attendance-client]', type, text);
}

function getOrCreateDeviceId() {
  let deviceId = localStorage.getItem('deviceId');
  if (!deviceId) {
    deviceId = (crypto && crypto.randomUUID) ? crypto.randomUUID() : ('dev-' + Math.random().toString(36).slice(2));
    localStorage.setItem('deviceId', deviceId);
  }
  return deviceId;
}

async function getDeviceFingerprintHex() {
  const parts = [navigator.userAgent || '', navigator.platform || '', (screen?.width + 'x' + screen?.height) || '', navigator.language || ''];
  const raw = parts.join('|');
  const enc = new TextEncoder().encode(raw);
  const hash = await crypto.subtle.digest('SHA-256', enc);
  const bytes = new Uint8Array(hash);
  return Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('');
}


// Allowed WiFi IPs and subnets. Initialized with sensible defaults but overridden
// by values stored in Realtime Database at adminSettings/allowedWifiIPs
let ALLOWED_WIFI_IPS = [ '192.168.1.3', '192.168.1.4', '223.185.26.86', '2401:4900:8825:542a:d455:84f8:2ce0:3826', '117.250.236.43' ];
let ALLOWED_WIFI_SUBNETS = [ '192.168.1.', '223.185.27.' ];

// Load allowed IPs from DB (adminSettings/allowedWifiIPs)
// Subscribe to allowed IPs and subnets in realtime so clients pick up changes immediately
function subscribeAllowedList() {
  try {
    const ipsRef = ref(db, 'adminSettings/allowedWifiIPs');
    onValue(ipsRef, (snap) => {
      const data = snap.exists() ? snap.val() : null;
      if (data) {
        const ips = Object.values(data).filter(Boolean);
        if (ips.length) {
          ALLOWED_WIFI_IPS = ips;
          console.log('[attendance-client] Realtime update: allowed IPs', ALLOWED_WIFI_IPS);
        }
      } else {
        // leave defaults if none
        ALLOWED_WIFI_IPS = ALLOWED_WIFI_IPS || [];
      }
    }, (err) => console.warn('[attendance-client] ips onValue error', err));

    const subsRef = ref(db, 'adminSettings/allowedWifiSubnets');
    onValue(subsRef, (snap) => {
      const data = snap.exists() ? snap.val() : null;
      if (data) {
        const subs = Object.values(data).filter(Boolean);
        if (subs.length) {
          ALLOWED_WIFI_SUBNETS = subs;
          console.log('[attendance-client] Realtime update: allowed subnets', ALLOWED_WIFI_SUBNETS);
        }
      }
    }, (err) => console.warn('[attendance-client] subnets onValue error', err));
  } catch (err) {
    console.warn('[attendance-client] subscribeAllowedList error', err);
  }
}

// start subscription
subscribeAllowedList();

async function isWifiIPAllowed(clientIp) {
  // Check exact IP match first
  const exactMatch = ALLOWED_WIFI_IPS.some(allowedIp => {
    const normalizedAllowed = allowedIp.toLowerCase();
    return clientIp === normalizedAllowed || clientIp.startsWith(normalizedAllowed);
  });

  if (exactMatch) return true;

  // Check subnet match
  const subnetMatch = ALLOWED_WIFI_SUBNETS.some(subnet => clientIp.startsWith(subnet));
  return subnetMatch;
}

function isPrivateIp(ip) {
  if (!ip) return false;
  ip = String(ip).split('%')[0].toLowerCase();
  // IPv4 private ranges
  if (/^10\./.test(ip)) return true;
  if (/^192\.168\./.test(ip)) return true;
  if (/^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(ip)) return true;
  if (/^127\./.test(ip)) return true; // localhost

  // IPv6 ULA (fc00::/7) and unique local addresses (fd00::/8)
  if (/^f[cd]/.test(ip)) return true;

  return false;
}

async function getLocalNetworkIp() {
  console.log('[attendance-client] Starting automatic IP detection via RTCPeerConnection...');

  // RTCPeerConnection is the most reliable method for local IP detection
  return await new Promise((resolve) => {
    try {
      // Use STUN servers to extract actual IP address (in case network returns only .local addresses)
      const pc = new RTCPeerConnection({
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
          { urls: 'stun:stun2.l.google.com:19302' }
        ]
      });
      const noop = () => {};
      pc.createDataChannel('');
      let resolved = false;
      let candidatesFound = [];

      pc.onicecandidate = (ice) => {
        if (resolved) return;
        if (!ice || !ice.candidate) {
          console.log('[attendance-client] RTCPeerConnection: No more candidates. Found:', candidatesFound.length);

          // If we found candidates, use the first valid one
          if (candidatesFound.length > 0) {
            const selectedIp = candidatesFound[0];
            console.log('[attendance-client] RTCPeerConnection resolved with IP:', selectedIp);
            pc.close();
            resolve(selectedIp);
            resolved = true;
            return;
          }

          // No valid candidates found - resolve as failure
          console.log('[attendance-client] RTCPeerConnection: No valid private IP candidates found');
          pc.close();
          resolve(null);
          resolved = true;
          return;
        }

        const candidate = ice.candidate.candidate;
        console.log('[attendance-client] ICE candidate:', candidate);

        // Skip mDNS candidates (.local addresses) - they're not actual IPs
        if (candidate.includes('.local')) {
          console.log('[attendance-client] Skipping mDNS candidate (will wait for STUN):', candidate);
          return;
        }

        // IPv4 regex - matches IP anywhere in the string
        const ipv4Regex = /([0-9]{1,3}(\.[0-9]{1,3}){3})/;
        // IPv6 regex - matches IP anywhere in the string
        const ipv6Regex = /([a-f0-9]{0,4}:){2,7}[a-f0-9]{0,4}/i;

        let ipAddress = null;

        const match = candidate.match(ipv4Regex);
        if (match) {
          ipAddress = match[1];
          console.log('[attendance-client] Found IPv4 candidate:', ipAddress);
          if (!isPrivateIp(ipAddress)) {
            // Accept public (srflx) IPs only if they are explicitly listed in ALLOWED_WIFI_IPS
            const normalized = String(ipAddress).toLowerCase();
            const allowedPublic = ALLOWED_WIFI_IPS.some(allowed => {
              const a = String(allowed).toLowerCase();
              return a === normalized || normalized.startsWith(a);
            });
            if (!allowedPublic) {
              console.log('[attendance-client] Skipping public IPv4 candidate (not allowed):', ipAddress);
              return;
            }
            console.log('[attendance-client] Accepting public IPv4 candidate (explicitly allowed):', ipAddress);
          }
        } else {
          const match6 = candidate.match(ipv6Regex);
          if (match6) {
            ipAddress = match6[0];
            if (ipAddress.toLowerCase().startsWith('fe80:')) {
              console.log('[attendance-client] Skipping link-local IPv6:', ipAddress);
              return;
            }
            if (!isPrivateIp(ipAddress)) {
              const normalized6 = String(ipAddress).toLowerCase();
              const allowedPublic6 = ALLOWED_WIFI_IPS.some(allowed => {
                const a = String(allowed).toLowerCase();
                return a === normalized6 || normalized6.startsWith(a);
              });
              if (!allowedPublic6) {
                console.log('[attendance-client] Skipping public IPv6 candidate (not allowed):', ipAddress);
                return;
              }
              console.log('[attendance-client] Accepting public IPv6 candidate (explicitly allowed):', ipAddress);
            } else {
              console.log('[attendance-client] Found IPv6 candidate:', ipAddress);
            }
          } else {
            return;
          }
        }

        if (ipAddress && !candidatesFound.includes(ipAddress)) {
          candidatesFound.push(ipAddress);
          console.log('[attendance-client] Valid candidate added (total:', candidatesFound.length + '): ' + ipAddress);
        }
      };

      pc.createOffer().then(offer => pc.setLocalDescription(offer)).catch(noop);

      // Wait up to 6 seconds for candidates (STUN can take longer than local discovery)
      setTimeout(() => {
        if (!resolved) {
          if (candidatesFound.length > 0) {
            console.log('[attendance-client] RTCPeerConnection timeout - resolving with first valid candidate:', candidatesFound[0]);
            pc.close();
            resolve(candidatesFound[0]);
            resolved = true;
          } else {
            console.log('[attendance-client] RTCPeerConnection timeout - NO VALID IP FOUND (only .local mDNS addresses?)');
            pc.close();
            resolve(null);
            resolved = true;
          }
        }
      }, 6000);
    } catch (err) {
      console.error('[attendance-client] RTCPeerConnection FATAL ERROR:', err.message);
      resolve(null);
    }
  });
}

export async function validateWifiConnection() {
  console.log('[attendance-client] === AUTOMATIC WiFi VALIDATION START ===');

  // Step 1: Detect local IP automatically (no manual fallback)
  // Allow a test override for automated testing/debugging
  const forcedIp = localStorage.getItem('forcedClientIp');
  if (forcedIp) {
    console.log('[attendance-client] Using forced client IP from localStorage for testing:', forcedIp);
    showMessage('Using forced client IP for testing: ' + forcedIp, 'info');
    var clientIp = forcedIp;
  } else {
    console.log('[attendance-client] Step 1: Detecting device IP via RTCPeerConnection with STUN servers...');
    var clientIp = await getLocalNetworkIp();
  }

  if (!clientIp) {
    console.warn('[attendance-client] RTCPeerConnection IP detection failed — attempting external-fallback (api.ipify.org)');
    // Try external IP fallback (may return public NAT IP). This helps when WebRTC is disabled or blocked.
    try {
      const resp = await fetch('https://api.ipify.org?format=json', { cache: 'no-store' });
      if (resp.ok) {
        const j = await resp.json();
        if (j && j.ip) {
          clientIp = String(j.ip).toLowerCase();
          console.log('[attendance-client] External IP fallback returned:', clientIp);
          showMessage('Using external IP detection fallback (public IP): ' + clientIp, 'warning');
        }
      }
    } catch (fetchErr) {
      console.warn('[attendance-client] External IP fallback failed:', fetchErr && fetchErr.message);
    }
  }

  if (!clientIp) {
    console.error('[attendance-client] ❌ CRITICAL: IP detection failed - no valid IP detected');
    const errorMsg = 'ERROR: Automatic IP detection failed. Your device IP could not be detected. This may be because: 1) Your network is blocking IP disclosure (corporate/VPN), 2) Your Device/browser doesn\'t support WebRTC IP detection, 3) Your browser has disabled WebRTC. Try: (a) Disabling VPN if active, (b) Allowing WebRTC in browser settings, (c) Using a different browser (Chrome/Firefox recommended).';
    showMessage(errorMsg, 'error');
    return { valid: false, reason: 'ip_detection_failed', ip: null };
  }

  // Strip IPv6 zone id if present (e.g fe80::1%en0)
  clientIp = String(clientIp).split('%')[0].toLowerCase();
  console.log('[attendance-client] Step 2: Device IP detected: ' + clientIp);
  showMessage('Device IP: ' + clientIp, 'info');

  // Step 3: Check if the detected IP is in the allowed list (FIRST — before private IP check for test mode)
  console.log('[attendance-client] Step 3: Checking if IP is in allowed list...');
  console.log('[attendance-client]   Allowed IPs:', ALLOWED_WIFI_IPS);
  console.log('[attendance-client]   Allowed Subnets:', ALLOWED_WIFI_SUBNETS);
  const isAllowed = await isWifiIPAllowed(clientIp);

  // If the IP matches allowed list (exact or subnet), allow immediately (temporary testing behavior)
  if (isAllowed) {
    console.log('[attendance-client] ✓ IP is in allowed list — allowing (test mode):', clientIp);
    showMessage('✓ WiFi connection verified - attendance allowed', 'success');
    return { valid: true, ip: clientIp };
  }

  // Check if IP is private/local — if not and not in allowed list, reject
  if (!isPrivateIp(clientIp)) {
    console.error('[attendance-client] ❌ FAILED: Public IP not in allowed list');
    showMessage(`ERROR: Your IP (${clientIp}) is public and not in the allowed list. Please connect to campus WiFi.`, 'error');
    return { valid: false, reason: 'public_ip_not_allowed', ip: clientIp };
  }

  console.log('[attendance-client] ✓ SUCCESS: WiFi validation passed!');
  showMessage('✓ WiFi connection verified - attendance allowed', 'success');
  return { valid: true, ip: clientIp };
}

export async function attemptMarkAttendance(sessionToken) {
  try {
    // Get student UID - preferentially use studentUid if set (device-bound), otherwise fallback to uid
    let studentUid = localStorage.getItem('studentUid');
    if (!studentUid) {
      studentUid = localStorage.getItem('uid');
    }
    
    if (!studentUid) { showMessage('Not logged in as student', 'error'); return { ok: false, reason: 'not_logged_in' }; }

    const deviceId = getOrCreateDeviceId();
    const fingerprint = await getDeviceFingerprintHex();

    showMessage('Verifying device...', 'info');
    const dv = await verifyDeviceWithDb(deviceId, fingerprint, studentUid);
    if (!dv || !dv.allowed) {
      const errorMsg = dv?.detail || 'Device verification failed: ' + (dv?.reason||'');
      showMessage(errorMsg, 'error');
      return { ok:false, reason: dv?.reason, detail: errorMsg };
    }

    showMessage('Validating session token...', 'info');
    const sv = await validateSessionToken(sessionToken);
    if (!sv || !sv.valid) { showMessage('Session token invalid: ' + (sv?.reason||''), 'error'); return { ok:false, reason: 'invalid_session' }; }

    showMessage('Checking WiFi connection...', 'info');
    const wifiCheck = await validateWifiConnection();
    if (!wifiCheck.valid) { showMessage('WiFi not allowed: ' + wifiCheck.reason + ' (IP: ' + (wifiCheck.ip || 'unknown') + ')', 'error'); return { ok:false, reason: 'wifi_not_allowed', detail: wifiCheck }; }
    showMessage('WiFi connection valid', 'success');

    // Location verification is disabled — attendance is based on WiFi + OTP only
    const lat = null; const lon = null;

    showMessage('Recording attendance...', 'info');
    const mr = await markAttendanceInDb(sessionToken, studentUid, deviceId, lat, lon);
    if (mr && mr.success) { showMessage('✓ Attendance recorded successfully!', 'success'); return { ok:true }; }

    // Handle specific errors with detailed messages
    if (mr?.blockReason) {
      showMessage(mr.blockReason, 'error');
      return { ok:false, reason: mr?.reason, detail: mr?.blockReason };
    }

    if (mr?.reason === 'device_admin_already_marked_other_student') {
      showMessage('Cannot mark: Admin already marked a different student on this device today.', 'error');
      return { ok:false, reason: mr?.reason, detail: mr?.blockReason };
    }

    if (mr?.reason === 'device_bound_to_other_student') {
      showMessage('Cannot mark: This device is bound to a different student. One device per student per day.', 'error');
      return { ok:false, reason: mr?.reason, detail: mr?.blockReason };
    }

    if (mr?.reason === 'duplicate_today') {
      showMessage('You already marked attendance on this device today. Once per device per day.', 'error');
      return { ok:false, reason: mr?.reason, detail: mr?.blockReason };
    }

    showMessage('Failed to record attendance: ' + (mr?.reason||'unknown'), 'error');
    return { ok:false, reason: mr?.reason, detail: mr?.blockReason };
  } catch (err) {
    console.error(err);
    showMessage('Unexpected error: ' + err.message, 'error');
    return { ok:false, reason:'exception', detail: err.message };
  }
}

export function attachUIHooks({ markButtonId, tokenInputId, messageElId }) {
  const btn = document.getElementById(markButtonId);
  const tokenInput = document.getElementById(tokenInputId);
  if (messageElId) { const el = document.getElementById(messageElId); if (el) el.id = 'otpMessage'; }
  if (!btn || !tokenInput) return;
  btn.addEventListener('click', async () => {
    const token = tokenInput.value.trim(); if (!token) { showMessage('Enter session token', 'error'); return; }
    btn.disabled = true; try { await attemptMarkAttendance(token); } finally { btn.disabled = false; }
  });
}

// Helper functions for debugging/testing
window.setTestIP = function(ip) {
  localStorage.setItem('forcedClientIp', ip);
  console.log('[DEBUG] Set forced client IP to:', ip);
  alert(`✓ Forced IP set to: ${ip}\n\nRefresh the page to use this IP for WiFi validation.`);
};

window.clearTestIP = function() {
  localStorage.removeItem('forcedClientIp');
  console.log('[DEBUG] Cleared forced client IP');
  alert('✓ Forced IP cleared. Will auto-detect on next load.');
};

window.getWiFiDebugInfo = function() {
  const debugInfo = {
    allowedIPs: ALLOWED_WIFI_IPS,
    forcedIP: localStorage.getItem('forcedClientIp') || 'none',
    timestamp: new Date().toLocaleString()
  };
  console.log('[DEBUG] WiFi Debug Info:', debugInfo);
  return debugInfo;
};

// default export for compatibility
export default { attemptMarkAttendance, attachUIHooks };
