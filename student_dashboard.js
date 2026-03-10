document.addEventListener('DOMContentLoaded', function() {
    console.log('[STUDENT DASHBOARD] DOMContentLoaded fired');
    initializeStudentDashboard();
    console.log('[STUDENT DASHBOARD] Initialization complete');
});

// Firebase imports and initialization (used for attendance stats)
import { initializeApp } from 'https://www.gstatic.com/firebasejs/9.22.0/firebase-app.js';
import { getDatabase, ref, get, onValue, set } from 'https://www.gstatic.com/firebasejs/9.22.0/firebase-database.js';
import { getAuth, signInAnonymously } from 'https://www.gstatic.com/firebasejs/9.22.0/firebase-auth.js';
import { attemptMarkAttendance, validateWifiConnection } from './attendance-client.js';

const firebaseConfig = {
    apiKey: "AIzaSyA7CjJb3SpL6Lcf0KKil6vMcdDIrUvuZ60",
    authDomain: "the-final-8602e.firebaseapp.com",
    projectId: "the-final-8602e",
    storageBucket: "the-final-8602e.firebasestorage.app",
    messagingSenderId: "219785573543",
    appId: "1:219785573543:web:30d21a7fbdfe6eec025782"
};

const fbApp = initializeApp(firebaseConfig);
const database = getDatabase(fbApp);
const auth = getAuth(fbApp);

// Wait for Firebase Auth to initialize (auth state from login should persist)
let authReady = false;
let authPromiseResolve = null;
const authReadyPromise = new Promise(resolve => {
    authPromiseResolve = resolve;
});

auth.onAuthStateChanged(async (user) => {
    console.log('[STUDENT DASHBOARD] Auth state changed:', user ? `Authenticated as ${user.uid}` : 'Not authenticated');
    if (!user) {
        // If not authenticated (e.g., direct page load), authenticate anonymously
        console.log('[STUDENT DASHBOARD] No auth found, attempting anonymous authentication');
        try {
            await signInAnonymously(auth);
            console.log('[STUDENT DASHBOARD] Anonymous authentication successful');
        } catch (error) {
            console.warn('[STUDENT DASHBOARD] Anonymous auth failed:', error);
        }
    }
    authReady = true;
    if (authPromiseResolve) {
        authPromiseResolve();
    }
});

function initializeStudentDashboard() {
    // Get student info from localStorage (assuming it's stored during login)
    const studentName = localStorage.getItem('currentStudentName') || 'Student';
    document.getElementById('studentName').textContent = studentName;

    // Load and display student details
    loadStudentDetails();

    // prepare welcome modal buttons
    const welcomeClose = document.getElementById('welcomeModalCloseBtn');
    if (welcomeClose) {
        welcomeClose.addEventListener('click', () => {
            const key = 'seenWelcome_' + (localStorage.getItem('userType') || '');
            localStorage.setItem(key,'1');
            document.querySelectorAll('.modal').forEach(m=>m.style.display='none');
        });
    }
    document.querySelectorAll('.close').forEach(btn => {
        btn.addEventListener('click', () => {
            if (btn.closest('#welcomeModal')) {
            const key = 'seenWelcome_' + (localStorage.getItem('userType') || '');
            localStorage.setItem(key,'1');
        }
            document.querySelectorAll('.modal').forEach(m=>m.style.display='none');
        });
    });
    maybeShowWelcome();

    // Check if attendance is already marked
    checkAttendanceStatus();

    // Update allowed WiFi display from any cached values
    updateAllowedWifiUI();

    // Wait for Firebase auth to be fully initialized before setting up listeners
    authReadyPromise.then(() => {
        console.log('[STUDENT DASHBOARD] Auth is ready, setting up Firebase listeners');
        
        // Load student's historical attendance stats
        loadStudentAttendanceStats();

        // Load date-wise attendance table
        loadStudentAttendanceByDate();

        // Load admin settings for OTP configuration
        loadAdminSettings();

        // Setup OTP validation NOW - AFTER admin settings are loaded so window.otpLength is defined
        setupOTPValidation();

        // Load admin-generated OTP from Firebase (now that auth is ready)
        loadAdminGeneratedOTP();
        
        // Subscribe to allowlist updates so students pick up changes live
        subscribeAllowedListUpdates();
        // Subscribe to attendance updates so name written in attendance by admin updates header
        subscribeToAttendanceNameUpdates();
    }).catch(err => {
        console.error('[STUDENT DASHBOARD] Error waiting for auth readiness:', err);
    });
}

// Listen for recent attendance writes and pick up any `studentName` written there
function subscribeToAttendanceNameUpdates() {
    try {
        const studentEmail = localStorage.getItem('currentStudentEmail');
        const studentUid = localStorage.getItem('uid');
        if (!studentEmail && !studentUid) return;

        const attendanceRefRoot = ref(database, 'attendance');
        onValue(attendanceRefRoot, (snapshot) => {
            if (!snapshot.exists()) return;
            // iterate over dates
            snapshot.forEach((dateSnap) => {
                dateSnap.forEach((recSnap) => {
                    // recSnap may be either keyed by device or student
                    recSnap.forEach((innerSnap) => {
                        const data = innerSnap.val();
                        if (!data) return;
                        // If admin saved a studentName into an attendance record, prefer it
                        const possibleName = data.studentName || data.name || data.student || null;
                        const emailMatch = data.email && studentEmail && data.email === studentEmail;
                        const uidMatch = (data.uid && studentUid && data.uid === studentUid) || (innerSnap.key && innerSnap.key === studentUid);
                        if (possibleName && (emailMatch || uidMatch)) {
                            try {
                                const headerEl = document.getElementById('studentName');
                                const infoNameEl = document.getElementById('infoName');
                                const displayName = possibleName.toString();
                                if (headerEl) headerEl.textContent = displayName;
                                if (infoNameEl) infoNameEl.textContent = displayName;
                                // update localStorage so next reload keeps it
                                const stored = JSON.parse(localStorage.getItem('studentDetails') || '{}');
                                stored.name = displayName;
                                try { localStorage.setItem('studentDetails', JSON.stringify(stored)); } catch(e){}
                                try { localStorage.setItem('currentStudentName', displayName); } catch(e){}
                                console.log('[STUDENT DASHBOARD] Updated displayed name from attendance record:', displayName);
                            } catch (e) { console.warn('Error applying name from attendance record', e); }
                        }
                    });
                });
            });
        }, (err) => console.warn('[STUDENT DASHBOARD] attendance name listener error', err));
    } catch (err) {
        console.warn('[STUDENT DASHBOARD] subscribeToAttendanceNameUpdates error', err);
    }
}

// Subscribe to adminSettings allowlist so clients pick up changes live
function subscribeAllowedListUpdates() {
    try {
        const allowedRef = ref(database, 'adminSettings/allowedWifiIPs');
        onValue(allowedRef, (snap) => {
            if (!snap.exists()) {
                localStorage.removeItem('allowedWifiIp');
                console.log('[STUDENT DASHBOARD] allowedWifiIPs cleared');
                try { showMessage('WiFi allowlist updated', 'info'); } catch(e){}
                updateAllowedWifiUI();
                return;
            }
            const data = snap.val();
            const ips = Object.values(data).filter(Boolean);
            localStorage.setItem('allowedWifiIp', ips.join(','));
            console.log('[STUDENT DASHBOARD] allowedWifiIPs updated:', ips);
            try { showMessage('WiFi allowlist updated', 'info'); } catch(e){}
            updateAllowedWifiUI();
        }, (err) => {
            console.warn('[STUDENT DASHBOARD] allowedWifiIPs listener error', err);
        });

        const subnetRef = ref(database, 'adminSettings/allowedWifiSubnets');
        onValue(subnetRef, (snap) => {
            if (!snap.exists()) {
                localStorage.removeItem('allowedWifiSubnets');
                console.log('[STUDENT DASHBOARD] allowedWifiSubnets cleared');
                updateAllowedWifiUI();
                return;
            }
            const data = snap.val();
            const subs = Object.values(data).filter(Boolean);
            localStorage.setItem('allowedWifiSubnets', subs.join(','));
            console.log('[STUDENT DASHBOARD] allowedWifiSubnets updated:', subs);
            updateAllowedWifiUI();
        }, (err) => {
            console.warn('[STUDENT DASHBOARD] allowedWifiSubnets listener error', err);
        });
    } catch (err) {
        console.warn('[STUDENT DASHBOARD] subscribeAllowedListUpdates error', err);
    }
}

function updateAllowedWifiUI(){
    try{
        const el = document.getElementById('allowedWifiInfo');
        if(!el) return;
        const ips = localStorage.getItem('allowedWifiIp') || '';
        const subs = localStorage.getItem('allowedWifiSubnets') || '';
        if(!ips && !subs){
            el.textContent = 'Campus WiFi: not configured';
            return;
        }
        const parts = [];
        if(ips) parts.push('IPs: ' + ips);
        if(subs) parts.push('Subnets: ' + subs);
        el.textContent = 'Allowed WiFi — ' + parts.join(' | ');
    }catch(e){console.warn('updateAllowedWifiUI error', e)}
}

function loadStudentDetails() {
    try {
        const studentDetailsJson = localStorage.getItem('studentDetails');
        console.log('[STUDENT DASHBOARD] loadStudentDetails - JSON from storage:', studentDetailsJson);
        if (studentDetailsJson) {
            let studentDetails = JSON.parse(studentDetailsJson);
            console.log('[STUDENT DASHBOARD] Parsed student details:', studentDetails);

            // Helper: apply details to the UI
            const applyStudentDetails = (details) => {
                try {
                    const candidateName = (
                        details.name ||
                        details.studentName ||
                        details.fullName ||
                        details.displayName ||
                        details.gmailid ||
                        details.email ||
                        ''
                    ).toString().trim();
                    const displayName = candidateName && candidateName !== '' ? candidateName : '-';
                    const infoNameEl = document.getElementById('infoName');
                    if (infoNameEl) infoNameEl.textContent = displayName;
                    const rollEl = document.getElementById('infoRollNo'); if (rollEl) rollEl.textContent = details.rollNo || details.rollNoRaw || '-';
                    // Support both new field name (registerNo) and old field name (regNo) for backwards compatibility
                    const regEl = document.getElementById('infoRegisterNo'); if (regEl) regEl.textContent = details.registerNo || details.regNo || '-';
                    const emailEl = document.getElementById('infoEmail'); if (emailEl) emailEl.textContent = details.email || details.gmailid || '-';
                    const deptEl = document.getElementById('infoDepartment'); if (deptEl) deptEl.textContent = details.department || details.dept || '-';
                    const yearEl = document.getElementById('infoYear'); if (yearEl) yearEl.textContent = details.year || details.academicYear || '-';

                    // Update header greeting if present
                    const headerNameEl = document.getElementById('studentName');
                    if (headerNameEl) headerNameEl.textContent = displayName === '-' ? 'Student' : displayName;

                    // Format date of birth if present (support both new field name dateOfBirth and old field name dob)
                    const dobEl = document.getElementById('infoDob');
                    if (dobEl) {
                        const dateOfBirthValue = details.dateOfBirth || details.dob;
                        if (dateOfBirthValue) {
                            const dob = new Date(dateOfBirthValue);
                            const formattedDob = isNaN(dob.getTime()) ? dateOfBirthValue : dob.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
                            dobEl.textContent = formattedDob;
                        } else {
                            dobEl.textContent = '-';
                        }
                    }

                    const bloodEl = document.getElementById('infoBloodGroup'); if (bloodEl) bloodEl.textContent = details.bloodGroup || '-';
                    const phoneEl = document.getElementById('infoPhone'); if (phoneEl) phoneEl.textContent = details.phone || details.mobile || '-';

                    // Persist a fallback currentStudentName for other pages
                    try { localStorage.setItem('currentStudentName', displayName === '-' ? '' : displayName); } catch (e) {}

                } catch (e) {
                    console.warn('[STUDENT DASHBOARD] applyStudentDetails error', e);
                }
            };

            // Initially apply whatever we have
            try { applyStudentDetails(studentDetails); } catch (e) { console.warn('Initial applyStudentDetails failed', e); }

            // Persist possibly-normalized studentDetails back to localStorage
            try { localStorage.setItem('studentDetails', JSON.stringify(studentDetails)); } catch (e) {}

            // Subscribe to database changes for this student so admin edits reflect live
            try {
                // Candidate ID fields in different records
                const candidateId = studentDetails.id || studentDetails.studentId || studentDetails.uid || studentDetails.userId || studentDetails.sid || null;
                if (candidateId) {
                    const studentRef = ref(database, 'students/' + candidateId);
                    onValue(studentRef, (snap) => {
                        if (!snap.exists()) return;
                        const updated = snap.val();
                        console.log('[STUDENT DASHBOARD] Student DB update received for id', candidateId, updated);
                        // Merge and apply
                        studentDetails = Object.assign({}, studentDetails, updated);
                        try { applyStudentDetails(studentDetails); } catch (e) { console.warn('applyStudentDetails after DB update failed', e); }
                        try { localStorage.setItem('studentDetails', JSON.stringify(studentDetails)); } catch (e) {}
                    }, (err) => {
                        console.warn('[STUDENT DASHBOARD] studentRef listener error', err);
                    });
                } else {
                    // If no id available, try to resolve by email once and subscribe
                    const lookupEmail = (studentDetails.email || studentDetails.gmailid || localStorage.getItem('currentStudentEmail') || '').toString().trim();
                    if (lookupEmail) {
                        const studentsRef = ref(database, 'students');
                        get(studentsRef).then(snap => {
                            if (!snap.exists()) return;
                            const all = snap.val();
                            for (const k in all) {
                                const s = all[k];
                                if (s && (s.email === lookupEmail || s.gmailid === lookupEmail || s.name === lookupEmail)) {
                                    const resolvedId = s.id || k;
                                    const studentRef2 = ref(database, 'students/' + resolvedId);
                                    onValue(studentRef2, (snap2) => {
                                        if (!snap2.exists()) return;
                                        const updated = snap2.val();
                                        console.log('[STUDENT DASHBOARD] Student DB update received for resolved id', resolvedId, updated);
                                        studentDetails = Object.assign({}, studentDetails, updated);
                                        try { applyStudentDetails(studentDetails); } catch (e) { console.warn('applyStudentDetails after resolved DB update failed', e); }
                                        try { localStorage.setItem('studentDetails', JSON.stringify(studentDetails)); } catch (e) {}
                                    }, (err) => console.warn('resolved studentRef2 listener err', err));
                                    break;
                                }
                            }
                        }).catch(err => console.warn('[STUDENT DASHBOARD] Error looking up students by email', err));
                    }
                }
            } catch (err) {
                console.warn('[STUDENT DASHBOARD] Error subscribing to student DB updates:', err);
            }

            console.log('[STUDENT DASHBOARD] Student details loaded and displayed');
        } else {
            console.warn('[STUDENT DASHBOARD] Student details not found in localStorage - attempting to resolve from auth/local keys');
            // Attempt to resolve from stored uid or email if localStorage was cleared
            (async function tryResolve() {
                try {
                    const uid = localStorage.getItem('uid') || localStorage.getItem('studentUid');
                    const email = (localStorage.getItem('currentStudentEmail') || '').toString().trim();

                    if (uid) {
                        try {
                            const studentRef = ref(database, 'students/' + uid);
                            const snap = await get(studentRef);
                            if (snap.exists()) {
                                const studentData = snap.val();
                                try { localStorage.setItem('studentDetails', JSON.stringify(studentData)); } catch(e){}
                                try { applyStudentDetails(studentData); } catch(e){}
                                console.log('[STUDENT DASHBOARD] Resolved studentDetails by uid:', uid);
                                return;
                            }
                        } catch (err) {
                            console.warn('[STUDENT DASHBOARD] Error fetching student by uid', err);
                        }
                    }

                    if (email) {
                        try {
                            const studentsRef = ref(database, 'students');
                            const snap = await get(studentsRef);
                            if (snap.exists()) {
                                const all = snap.val();
                                for (const k in all) {
                                    const s = all[k];
                                    if (!s) continue;
                                    if (s.email === email || s.gmailid === email || (s.name && s.name === email)) {
                                        const studentData = s;
                                        try { localStorage.setItem('studentDetails', JSON.stringify(studentData)); } catch(e){}
                                        try { applyStudentDetails(studentData); } catch(e){}
                                        console.log('[STUDENT DASHBOARD] Resolved studentDetails by email:', email, 'id:', studentData.id || k);
                                        return;
                                    }
                                }
                            }
                        } catch (err) {
                            console.warn('[STUDENT DASHBOARD] Error fetching students list by email', err);
                        }
                    }

                    // Nothing resolved — keep placeholders but keep listening for future attendance/name updates
                    console.warn('[STUDENT DASHBOARD] Could not resolve student details from uid/email; placeholders remain');
                } catch (err) {
                    console.error('[STUDENT DASHBOARD] Fallback resolution failed:', err);
                }
            })();
        }
    } catch (err) {
        console.error('[STUDENT DASHBOARD] Error loading student details:', err);
    }
}

function loadAdminSettings() {
    // Set up real-time listener for admin settings
    const settingsRef = ref(database, 'adminSettings');
    onValue(settingsRef, (snapshot) => {
        try {
            const adminSettings = snapshot.exists() ? snapshot.val() : {};
            localStorage.setItem('adminSettings', JSON.stringify(adminSettings));
            window.otpLength = adminSettings.otpLength || 6;
            window.otpValidityMinutes = adminSettings.otpValidity || 3;
            window.maxAttempts = 2; // Fixed max attempts

            // Update UI to reflect OTP length and validity
            const otpInput = document.getElementById('otpInput');
            const otpNotice = document.querySelector('.otp-notice');
            const otpExpiry = document.querySelector('.otp-expiry');

            // If single OTP input exists, update it; otherwise recreate digit inputs if present
            const otpInputsContainer = document.getElementById('otpInputs');
            if (otpInputsContainer) {
                // If setupOTPValidation already created digits, recreate them to match new length
                try { const createFn = window.createOtpDigits || null; } catch(e) {}
                // We rely on setupOTPValidation.createOtpDigits by calling setup again if necessary
                // Simple approach: dispatch a custom event to request recreation if handler exists
                const ev = new CustomEvent('ams:otpLengthChanged', { detail: { length: window.otpLength } });
                window.dispatchEvent(ev);
            } else if (otpInput) {
                otpInput.placeholder = `Enter ${window.otpLength}-digit OTP`;
                otpInput.maxLength = window.otpLength;
            }

            if (otpNotice) {
                otpNotice.textContent = `Enter the ${window.otpLength}-digit OTP provided by your administrator`;
            }

            if (otpExpiry) {
                otpExpiry.textContent = `⚠️ OTP expires in ${window.otpValidityMinutes} minutes`;
            }

            updateAttemptsDisplay(window.maxAttempts);
            console.log('[STUDENT DASHBOARD] Admin settings updated in real-time:', adminSettings);
        } catch (error) {
            console.error('[STUDENT DASHBOARD] Error updating admin settings:', error);
        }
    }, (error) => {
        console.error('[STUDENT DASHBOARD] Admin settings listener error:', error);
    });
}

function loadAdminGeneratedOTP() {
    const currentOtpRef = ref(database, 'currentOTP');

    // Listen for live changes so students receive OTPs generated after page load
    onValue(currentOtpRef, (snapshot) => {
        try {
            if (!snapshot.exists()) {
                console.log('[STUDENT DASHBOARD] No admin OTP found in Firebase (listener)');
                // Clear any stored OTP
                localStorage.removeItem('currentOTP');
                localStorage.removeItem('otpTimestamp');
                localStorage.removeItem('otpValidity');
                localStorage.removeItem('otpLength');
                return;
            }

            const otpData = snapshot.val();
            console.log('[STUDENT DASHBOARD] OTP data retrieved from Firebase:', {
                hasCode: !!otpData.code,
                hasTimestamp: !!otpData.timestamp,
                validityMinutes: otpData.validityMinutes,
                otpLength: otpData.otpLength
            });

            const otpCode = otpData.code;
            const otpTimestamp = otpData.timestamp;
            const validityMinutes = otpData.validityMinutes || 3;
            const otpLength = otpData.otpLength || otpCode.length || 6; // Use actual code length as fallback

            // Validate OTP data
            if (!otpCode || !otpTimestamp) {
                console.warn('[STUDENT DASHBOARD] Invalid OTP data - missing code or timestamp');
                localStorage.removeItem('currentOTP');
                localStorage.removeItem('otpTimestamp');
                localStorage.removeItem('otpValidity');
                localStorage.removeItem('otpLength');
                return;
            }

            // Check if OTP is still valid
            const otpAge = (Date.now() - otpTimestamp) / (1000 * 60); // Age in minutes
            if (otpAge > validityMinutes) {
                console.log('[STUDENT DASHBOARD] Admin OTP expired (listener) - Age:', otpAge.toFixed(2), 'minutes');
                localStorage.removeItem('currentOTP');
                localStorage.removeItem('otpTimestamp');
                localStorage.removeItem('otpValidity');
                localStorage.removeItem('otpLength');
                return;
            }

            // Store the admin-generated OTP in localStorage so validateOTP/validateSessionToken can use it
            localStorage.setItem('currentOTP', otpCode);
            localStorage.setItem('otpTimestamp', otpTimestamp.toString());
            localStorage.setItem('otpValidity', validityMinutes.toString());
            localStorage.setItem('otpLength', otpLength.toString());
            localStorage.setItem('otpAttempts', '0');

            console.log('[STUDENT DASHBOARD] Admin OTP loaded (listener):', '****', 'Length:', otpLength, 'Age:', otpAge.toFixed(2), 'minutes, Valid for:', validityMinutes, 'minutes');
            // Inform the user briefly (do not reveal OTP on student UI)
            try { showMessage('New OTP received from administrator. Enter it to mark attendance.', 'info'); } catch(e){}
        } catch (err) {
            console.error('[STUDENT DASHBOARD] Error in OTP listener:', err, 'Error message:', err.message);
        }
    }, (err) => {
        console.error('[STUDENT DASHBOARD] OTP listener failed:', err, 'Error code:', err.code, 'Error message:', err.message);
    });
}

function setupOTPValidation() {
    const submitBtn = document.getElementById('submitOtpBtn');
    const otpInputsContainer = document.getElementById('otpInputs');

    if (!otpInputsContainer || !submitBtn) {
        console.warn('OTP inputs container or submit button not found. OTP flow disabled.');
        try { showMessage('OTP controls not available on this page.', 'error'); } catch (e) {}
        return;
    }

    // Create digit inputs based on configured OTP length
    const createOtpDigits = () => {
        otpInputsContainer.innerHTML = '';
        const len = window.otpLength || 6;
        for (let i = 0; i < len; i++) {
            const inp = document.createElement('input');
            inp.type = 'text';
            inp.inputMode = 'numeric';
            inp.maxLength = 1;
            inp.className = 'otp-digit';
            inp.setAttribute('aria-label', 'OTP digit ' + (i + 1));
            inp.addEventListener('input', onDigitInput);
            inp.addEventListener('keydown', onDigitKeyDown);
            otpInputsContainer.appendChild(inp);
        }
        // focus first
        const first = otpInputsContainer.querySelector('input');
        if (first) first.focus();
    };

    // Expose a way to recreate digits when OTP length changes from admin settings
    window.addEventListener('ams:otpLengthChanged', (e) => {
        if (e && e.detail && e.detail.length) {
            window.otpLength = e.detail.length;
            createOtpDigits();
            startOtpCountdown();
        }
    });

    function onDigitInput(e) {
        const el = e.target;
        el.value = el.value.replace(/[^0-9]/g, '');
        if (el.value.length === 1) {
            const next = el.nextElementSibling;
            if (next) next.focus();
            else {
                // auto-submit when complete
                // small timeout to ensure UI updates
                setTimeout(() => checkWiFiAndValidateOTP(), 150);
            }
        }
    }

    function onDigitKeyDown(e) {
        const el = e.target;
        if (e.key === 'Backspace' && !el.value) {
            const prev = el.previousElementSibling;
            if (prev) { prev.focus(); prev.value = ''; }
        } else if (e.key === 'ArrowLeft') {
            const prev = el.previousElementSibling; if (prev) prev.focus();
        } else if (e.key === 'ArrowRight') {
            const next = el.nextElementSibling; if (next) next.focus();
        } else if (e.key === 'Enter') {
            e.preventDefault(); checkWiFiAndValidateOTP();
        }
    }

    createOtpDigits();

    submitBtn.addEventListener('click', function (e) {
        e.preventDefault && e.preventDefault();
        try { checkWiFiAndValidateOTP(); } catch (err) { console.error(err); }
    });

    // Start OTP countdown if an OTP exists
    startOtpCountdown();
}

// WiFi + OTP Validation: Student must be on the correct WiFi network AND enter valid OTP

async function checkWiFiAndValidateOTP() {
    showMessage('Checking WiFi connection...', 'info');
    try {
        const wifi = await validateWifiConnection();
        if (!wifi.valid) {
            showMessage('WiFi not allowed: ' + (wifi.reason || 'unknown') + ' (IP: ' + (wifi.ip || 'unknown') + ')', 'error');
            return;
        }
        console.log('[STUDENT DASHBOARD] WiFi validation passed, proceeding to OTP validation');
    } catch (err) {
        console.warn('WiFi check failed:', err);
        showMessage('WiFi validation failed. Please try again.', 'error');
        return;
    }

    showMessage('Validating OTP...', 'info');
    validateOTP();
}

function disableOTPInputs() {
    const otpInputsContainer = document.getElementById('otpInputs');
    const submitBtn = document.getElementById('submitOtpBtn');
    if (otpInputsContainer) {
        const inputs = otpInputsContainer.querySelectorAll('input.otp-digit');
        inputs.forEach(i => i.disabled = true);
    } else {
        const otpInput = document.getElementById('otpInput');
        if (otpInput) otpInput.disabled = true;
    }
    if (submitBtn) submitBtn.disabled = true;
}

async function validateOTP() {
    // Read entered OTP from digit inputs
    const otpInputsContainer = document.getElementById('otpInputs');
    let enteredOTP = '';
    if (otpInputsContainer) {
        const digits = otpInputsContainer.querySelectorAll('input.otp-digit');
        digits.forEach(d => { enteredOTP += (d.value || '').trim(); });
    } else {
        const single = document.getElementById('otpInput');
        enteredOTP = single ? single.value.trim() : '';
    }

    if (enteredOTP.length !== window.otpLength) {
        showMessage(`Please enter a valid ${window.otpLength}-digit OTP`, 'error');
        return;
    }

    // Get stored OTP and attempts from localStorage
    const storedOTP = localStorage.getItem('currentOTP');
    const otpTimestamp = localStorage.getItem('otpTimestamp');
    let attempts = parseInt(localStorage.getItem('otpAttempts') || '0');

    // Check if OTP exists
    if (!storedOTP) {
        console.warn('[STUDENT DASHBOARD] OTP validation failed - no OTP in localStorage');
        console.warn('[STUDENT DASHBOARD] Available localStorage keys:', Object.keys(localStorage).filter(k => k.includes('otp') || k.includes('OTP')));
        showMessage('No active OTP found. Please contact your administrator.', 'error');
        return;
    }

    // Check if OTP is expired
    if (otpTimestamp && (Date.now() - parseInt(otpTimestamp)) > window.otpValidityMinutes * 60 * 1000) {
        console.log('[STUDENT DASHBOARD] OTP has expired');
        showMessage(`OTP has expired. Please request a new one from your administrator.`, 'error');
        resetOTPAttempts();
        // stop timer
        stopOtpCountdown();
        return;
    }

    attempts++;
    localStorage.setItem('otpAttempts', attempts.toString());

    if (enteredOTP === storedOTP) {
        // OTP is correct — attempt server-side attendance marking
        const sessionToken = storedOTP; // using the current OTP as session token
        showMessage('Valid OTP. Recording attendance...', 'info');
        const res = await attemptMarkAttendance(sessionToken);
        if (res && res.ok) {
            markAttendance(true);
            showMessage('Attendance marked successfully!', 'success');
        } else {
            markAttendance(false);
            // Display detail/blockReason if available, otherwise reason
            const errorMsg = res?.detail || res?.reason || 'server rejected';
            showMessage('Attendance failed: ' + errorMsg, 'error');
        }

        updateAttemptsDisplay(window.maxAttempts); // Reset display
        document.getElementById('attendanceStatus').style.display = 'block';
        const otpInput = document.getElementById('otpInput');
        if (otpInput) otpInput.disabled = true;
        document.getElementById('submitOtpBtn').disabled = true;

        // Clear the OTP from localStorage after attempt
        localStorage.removeItem('currentOTP');
        localStorage.removeItem('otpTimestamp');
        stopOtpCountdown();
    } else {
        // OTP is incorrect
        const remainingAttempts = window.maxAttempts - attempts;

        if (remainingAttempts > 0) {
            showMessage(`Incorrect OTP. You have ${remainingAttempts} attempt${remainingAttempts === 1 ? '' : 's'} remaining.`, 'error');
            updateAttemptsDisplay(remainingAttempts);
            
            // Clear both digit-based and single input OTP fields
            const otpInputsContainer = document.getElementById('otpInputs');
            if (otpInputsContainer) {
                const digits = otpInputsContainer.querySelectorAll('input.otp-digit');
                digits.forEach(d => d.value = '');
                // Focus first digit for retry
                const first = digits[0];
                if (first) first.focus();
            } else {
                const otpInput = document.getElementById('otpInput');
                if (otpInput) {
                    otpInput.value = ''; // Clear input for retry
                    otpInput.focus();
                }
            }
        } else {
            // No more attempts
            markAttendance(false);
            showMessage('Maximum attempts reached. Attendance marked as absent.', 'error');
            updateAttemptsDisplay(0);
            document.getElementById('attendanceStatus').style.display = 'block';
            const otpInputsContainer = document.getElementById('otpInputs');
            if (otpInputsContainer) {
                const digits = otpInputsContainer.querySelectorAll('input.otp-digit');
                digits.forEach(d => d.disabled = true);
            } else {
                const otpInput = document.getElementById('otpInput');
                if (otpInput) otpInput.disabled = true;
            }
            document.getElementById('submitOtpBtn').disabled = true;
        }
    }
}

// OTP countdown timer
let _otpTimerInterval = null;
function startOtpCountdown(){
    try{
        const ts = parseInt(localStorage.getItem('otpTimestamp')) || 0;
        const validity = parseInt(localStorage.getItem('otpValidity')) || window.otpValidityMinutes || 3;
        const el = document.getElementById('otpTimer');
        if(!el || !ts) return;
        function update(){
            const expiry = ts + validity * 60 * 1000;
            const remaining = Math.max(0, expiry - Date.now());
            const sec = Math.floor(remaining / 1000);
            const mm = String(Math.floor(sec/60)).padStart(2,'0');
            const ss = String(sec%60).padStart(2,'0');
            el.textContent = `${mm}:${ss}`;
            if(remaining <= 0){
                showMessage('OTP expired', 'error');
                disableOTPInputs();
                stopOtpCountdown();
            }
        }
        update();
        _otpTimerInterval && clearInterval(_otpTimerInterval);
        _otpTimerInterval = setInterval(update, 500);
    }catch(e){console.warn('startOtpCountdown error', e)}
}
function stopOtpCountdown(){ if(_otpTimerInterval){ clearInterval(_otpTimerInterval); _otpTimerInterval = null; const el=document.getElementById('otpTimer'); if(el) el.textContent='00:00'; } }

function showMessage(message, type) {
    const messageElement = document.getElementById('otpMessage');
    messageElement.textContent = message;
    messageElement.className = `message ${type}`;

    // Clear message after 5 seconds for non-error messages
    if (type !== 'error') {
        setTimeout(() => {
            messageElement.textContent = '';
            messageElement.className = 'message';
        }, 5000);
    }
}

function updateAttemptsDisplay(remaining) {
    const attemptsElement = document.getElementById('attemptsLeft');
    if (remaining > 0) {
        attemptsElement.textContent = `You have ${remaining} attempt${remaining === 1 ? '' : 's'} remaining`;
    } else {
        attemptsElement.textContent = 'No attempts remaining';
    }
}

function markAttendance(isPresent) {
    const studentEmail = localStorage.getItem('currentStudentEmail');
    const statusIndicator = document.getElementById('statusIndicator');
    const statusText = document.getElementById('statusText');
    const statusTime = document.getElementById('statusTime');

    // Update local status display
    if (isPresent) {
        statusIndicator.className = 'status-indicator status-present';
        statusText.textContent = 'Present';
    } else {
        statusIndicator.className = 'status-indicator status-absent';
        statusText.textContent = 'Absent';
    }

    // Record timestamp
    const now = new Date();
    statusTime.textContent = `Marked on ${now.toLocaleDateString()} at ${now.toLocaleTimeString()}`;

    // Store attendance status locally
    const attendanceRecord = {
        email: studentEmail,
        present: isPresent,
        timestamp: now.toISOString(),
        otpValidated: isPresent,
        otpLength: window.otpLength,
        validityMinutes: window.otpValidityMinutes
    };

    localStorage.setItem('lastAttendance', JSON.stringify(attendanceRecord));

    // Reset OTP attempts for next time
    resetOTPAttempts();

    // Show success animation
    showAttendanceAnimation(isPresent);

    // Show device binding status after successful marking
    showDeviceBindingStatus();
}

function showDeviceBindingStatus() {
    const deviceBindingEl = document.getElementById('deviceBindingStatus');
    if (deviceBindingEl) {
        deviceBindingEl.style.display = 'block';
        // Add entrance animation
        deviceBindingEl.style.animation = 'slideInUp 0.6s ease-out';
    }
}

function showAttendanceAnimation(isPresent) {
    const statusCard = document.getElementById('attendanceStatus');
    statusCard.style.animation = 'none';
    setTimeout(() => {
        statusCard.style.animation = isPresent ? 'bounceIn 0.6s ease-out' : 'shake 0.6s ease-out';
    }, 10);
}

function checkAttendanceStatus() {
    const lastAttendance = localStorage.getItem('lastAttendance');
    if (lastAttendance) {
        const record = JSON.parse(lastAttendance);
        const attendanceStatus = document.getElementById('attendanceStatus');
        const statusIndicator = document.getElementById('statusIndicator');
        const statusText = document.getElementById('statusText');
        const statusTime = document.getElementById('statusTime');

        attendanceStatus.style.display = 'block';

        if (record.present) {
            statusIndicator.className = 'status-indicator status-present';
            statusText.textContent = 'Present';
        } else {
            statusIndicator.className = 'status-indicator status-absent';
            statusText.textContent = 'Absent';
        }

        const markedTime = new Date(record.timestamp);
        statusTime.textContent = `Marked on ${markedTime.toLocaleDateString()} at ${markedTime.toLocaleTimeString()}`;

        // Check if already marked today
        const today = new Date().toDateString();
        const markedDate = markedTime.toDateString();
        if (today === markedDate) {
                // disable OTP inputs (supports digit inputs or single input)
                disableOTPInputs();
            showMessage('Attendance already marked for today', 'success');

            // Add visual indicator
            const otpSection = document.querySelector('.otp-section');
            if (otpSection) {
                otpSection.classList.add('completed');
            }

            // Show device binding status
            showDeviceBindingStatus();
        }
    }
}


// --- utility helpers ----------------------------------------------------

/**
 * true if the supplied yyyy‑mm‑dd string falls on a Sunday
 */
function isSunday(date) {
    const d = new Date(date);
    return !isNaN(d) && d.getDay() === 0;
}

/**
 * determine the type of the day: "working", "holiday" or "sunday".
 * holidays must be fetched from the database; the caller can supply a set
 * of holiday keys (yyyy-mm-dd) if already known.
 */
function getDayType(date, holidaySet = new Set()) {
    if (isSunday(date)) return 'sunday';
    if (holidaySet.has(date)) return 'holiday';
    return 'working';
}


// --- welcome helper -----------------------------------------------
function maybeShowWelcome() {
    const key = 'seenWelcome_' + (localStorage.getItem('userType') || '');
    if (!localStorage.getItem(key)) {
        const modal = document.getElementById('welcomeModal');
        if (modal) modal.style.display = 'block';
    }
}

// Calculate and display student's attendance summary across recorded dates
function loadStudentAttendanceStats() {
    const studentEmail = localStorage.getItem('currentStudentEmail');
    const studentUid = localStorage.getItem('uid');

    const attendanceRootRef = ref(database, 'attendance');

    // Read attendance once and compute stats
    // fetch holidays once so we can filter them locally
    get(ref(database, 'holidays')).then(holSnap => {
        const holidaySet = new Set();
        if (holSnap.exists()) {
            const hols = holSnap.val();
            Object.keys(hols).forEach(d => {
                if (hols[d] === true) holidaySet.add(d);
            });
        }

        get(attendanceRootRef).then((snapshot) => {
            if (!snapshot.exists()) {
                displayAttendanceStats(0, 0);
                return;
            }

            let workingDays = 0;
            let presentDays = 0;

            snapshot.forEach((dateSnapshot) => {
                // Each dateSnapshot corresponds to a date node (e.g., 2026-02-08)
                const dateKey = dateSnapshot.key;
                if (!dateKey) return;

                const d = new Date(dateKey);
                if (isNaN(d)) return; // invalid key

                // skip Sundays automatically
                if (d.getDay() === 0) return;
                // skip explicit holidays
                if (holidaySet.has(dateKey)) return;

                const records = [];
                dateSnapshot.forEach((rec) => {
                    records.push(rec.val());
                });

                // If no records for this day, skip
                if (records.length === 0) return;

                // Count this date as a working day
                workingDays++;

            // Find a matching record for the student
            const matched = records.find(r => {
                if (!r) return false;
                // Support multiple possible keys: email, studentEmail, uid
                const emailMatch = (r.email && studentEmail && r.email === studentEmail) || (r.studentEmail && studentEmail && r.studentEmail === studentEmail);
                const uidMatch = (r.uid && studentUid && r.uid === studentUid);
                return emailMatch || uidMatch;
            });

            if (matched) {
                // If record has explicit present flag, use it; otherwise assume presence if record exists
                if (typeof matched.present === 'boolean') {
                    if (matched.present) presentDays++;
                } else if (typeof matched.otpValidated === 'boolean') {
                    if (matched.otpValidated) presentDays++;
                } else {
                    presentDays++;
                }
            }
        });

        displayAttendanceStats(workingDays, presentDays);
    }).catch((err) => {
        console.error('Error loading attendance:', err);
        displayAttendanceStats(0, 0);
    });
    });
}

// Load date-wise attendance for this student and render a table
function loadStudentAttendanceByDate() {
    const studentEmail = localStorage.getItem('currentStudentEmail');
    const studentUid = localStorage.getItem('uid');
    
    // Also try to get studentId from stored details (matches attendance records better)
    let studentDetails = {};
    try {
        const detailsJson = localStorage.getItem('studentDetails');
        if (detailsJson) studentDetails = JSON.parse(detailsJson);
    } catch(e) {}
    
    console.log('[STUDENT DASHBOARD] loadStudentAttendanceByDate - studentEmail:', studentEmail, 'studentUid:', studentUid, 'studentId:', studentDetails.studentId);

    // Read from the correct attendance path: attendance/deviceStudentMarks/
    const attendanceRootRef = ref(database, 'attendance/deviceStudentMarks');

    get(attendanceRootRef).then((snapshot) => {
        const tbody = document.getElementById('attendanceByDateBody');
        if (!tbody) return;
        tbody.innerHTML = '';

        console.log('[STUDENT DASHBOARD] Attendance snapshot exists:', snapshot.exists());

        if (!snapshot.exists()) {
            const tr = document.createElement('tr');
            tr.innerHTML = `<td colspan="2">No attendance records found in database</td>`;
            tbody.appendChild(tr);
            return;
        }

        const attendanceMap = {}; // Map of dateKey -> present status

        // snapshot contains dates: { '2026-02-08': { deviceId: { studentUid: { data } } } }
        snapshot.forEach((dateSnapshot) => {
            const dateKey = dateSnapshot.key; // e.g., '2026-02-08'
            console.log('[STUDENT DASHBOARD] Processing date:', dateKey);

            // Look for this student's records on this date
            dateSnapshot.forEach((deviceSnapshot) => {
                const deviceId = deviceSnapshot.key;
                deviceSnapshot.forEach((studentSnapshot) => {
                    const uid = studentSnapshot.key;
                    const recordData = studentSnapshot.val();

                    console.log('[STUDENT DASHBOARD] Checking record - uid:', uid, 'data:', recordData);

                    // Match this student by multiple IDs (studentId, UID, or email)
                    const studentIdMatch = (uid === studentDetails.studentId);
                    const uidMatch = (uid === studentUid);
                    const emailMatch = (recordData && recordData.email && recordData.email === studentEmail);

                    if (studentIdMatch || uidMatch || emailMatch) {
                        console.log('[STUDENT DASHBOARD] MATCH FOUND - studentIdMatch:', studentIdMatch, 'uidMatch:', uidMatch, 'emailMatch:', emailMatch);
                        // If this student has any record on this date, mark as present
                        const present = recordData && (recordData.present === true || recordData.markedAt);
                        
                        // Only update if we found present=true, or first time finding this date
                        if (present || !attendanceMap.hasOwnProperty(dateKey)) {
                            attendanceMap[dateKey] = present;
                        }
                    }
                });
            });
        });

        console.log('[STUDENT DASHBOARD] Final attendanceMap:', attendanceMap);

        // Convert map to array and sort by date descending
        const rows = Object.keys(attendanceMap)
            .filter(dateKey => dateKey.match(/^\d{4}-\d{2}-\d{2}$/)) // Only valid dates
            .map(dateKey => ({ dateKey, present: attendanceMap[dateKey] }))
            .sort((a, b) => {
                const da = Date.parse(a.dateKey) || 0;
                const db = Date.parse(b.dateKey) || 0;
                return db - da;
            });

        console.log('[STUDENT DASHBOARD] Filtered and sorted rows:', rows);

        // Render rows
        if (rows.length === 0) {
            const tr = document.createElement('tr');
            tr.innerHTML = `<td colspan="2">No attendance records found</td>`;
            tbody.appendChild(tr);
        } else {
            rows.forEach(r => {
                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td>${formatDateLabel(r.dateKey)}</td>
                    <td>${r.present ? '<span class="status-present">Present</span>' : '<span class="status-absent">Absent</span>'}</td>
                `;
                tbody.appendChild(tr);
            });
        }
    }).catch((err) => {
        console.error('Error loading date-wise attendance:', err);
        const tbody = document.getElementById('attendanceByDateBody');
        if (tbody) tbody.innerHTML = `<td colspan="2">Error loading attendance: ${err.message}</td>`;
    });
}

function formatDateLabel(dateKey) {
    // Try to parse ISO date strings like '2026-02-08'
    const parsed = Date.parse(dateKey);
    if (!isNaN(parsed)) {
        const d = new Date(parsed);
        return d.toLocaleDateString();
    }
    // Fallback: return the raw key
    return dateKey;
}

function formatTimestamp(ts) {
    try {
        const d = new Date(ts);
        if (isNaN(d.getTime())) return ts;
        return `${d.toLocaleDateString()} ${d.toLocaleTimeString()}`;
    } catch (e) {
        return ts;
    }
}

function displayAttendanceStats(workingDays, presentDays) {
    const absentDays = Math.max(0, workingDays - presentDays);
    const percent = workingDays > 0 ? Math.round((presentDays / workingDays) * 100) : 0;

    document.getElementById('workingDays').textContent = workingDays;
    document.getElementById('presentDays').textContent = presentDays;
    document.getElementById('absentDays').textContent = absentDays;
    document.getElementById('attendancePercent').textContent = percent + '%';
}

function resetOTPAttempts() {
    localStorage.removeItem('otpAttempts');
    updateAttemptsDisplay(window.maxAttempts);
}

function logout() {
    localStorage.clear();
    window.location.replace('signin.html');
}

// Add some CSS animations for better UX
const style = document.createElement('style');
style.textContent = `
    @keyframes bounceIn {
        0% { transform: scale(0.3); opacity: 0; }
        50% { transform: scale(1.05); }
        70% { transform: scale(0.9); }
        100% { transform: scale(1); opacity: 1; }
    }

    @keyframes shake {
        0%, 100% { transform: translateX(0); }
        10%, 30%, 50%, 70%, 90% { transform: translateX(-10px); }
        20%, 40%, 60%, 80% { transform: translateX(10px); }
    }

    .otp-section.completed {
        opacity: 0.6;
        pointer-events: none;
    }

    .message {
        padding: 10px 15px;
        border-radius: 6px;
        margin: 10px 0;
        font-weight: 500;
        transition: all 0.3s ease;
    }

    .message.success {
        background-color: #d4edda;
        color: #155724;
        border: 1px solid #c3e6cb;
    }

    .message.error {
        background-color: #f8d7da;
        color: #721c24;
        border: 1px solid #f5c6cb;
    }

    .message.warning {
        background-color: #fff3cd;
        color: #856404;
        border: 1px solid #ffeaa7;
    }
`;
document.head.appendChild(style);

// Make functions global for HTML onclick handlers
window.logout = logout;
