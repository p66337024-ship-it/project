import { initializeApp } from 'https://www.gstatic.com/firebasejs/9.22.0/firebase-app.js';
import { getAuth, signInWithEmailAndPassword, signOut, signInAnonymously } from 'https://www.gstatic.com/firebasejs/9.22.0/firebase-auth.js';
import { getDatabase, ref, set, onValue } from 'https://www.gstatic.com/firebasejs/9.22.0/firebase-database.js';
import attendanceClient from './attendance-client.js';

const firebaseConfig = {
  apiKey: "AIzaSyA7CjJb3SpL6Lcf0KKil6vMcdDIrUvuZ60",
  authDomain: "the-final-8602e.firebaseapp.com",
  projectId: "the-final-8602e",
  storageBucket: "the-final-8602e.firebasestorage.app",
  messagingSenderId: "219785573543",
  appId: "1:219785573543:web:30d21a7fbdfe6eec025782"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);

// DOM
const adminEmail = document.getElementById('adminEmail');
const adminPass = document.getElementById('adminPass');
const adminSignInBtn = document.getElementById('adminSignInBtn');
const adminSignOutBtn = document.getElementById('adminSignOutBtn');
const generateOtpBtn = document.getElementById('generateOtpBtn');
const lastOtp = document.getElementById('lastOtp');
const otpLength = document.getElementById('otpLength');
const otpValidity = document.getElementById('otpValidity');

const studentEmail = document.getElementById('studentEmail');
const studentPass = document.getElementById('studentPass');
const studentSignInBtn = document.getElementById('studentSignInBtn');
const studentAnonBtn = document.getElementById('studentAnonBtn');
const setIpBtn = document.getElementById('setIpBtn');
const clearIpBtn = document.getElementById('clearIpBtn');
const forcedIp = document.getElementById('forcedIp');
const observedOtpEl = document.getElementById('observedOtp');
const autoMark = document.getElementById('autoMark');
const manualMarkBtn = document.getElementById('manualMarkBtn');
const resultArea = document.getElementById('resultArea');

let currentOtp = null;

// Admin sign-in
adminSignInBtn.addEventListener('click', async () => {
  try {
    const email = adminEmail.value.trim();
    const pass = adminPass.value;
    if (!email || !pass) return alert('Enter admin credentials');
    if (!/^[^@\s]+@smtec\.ac\.in$/.test(email)) return alert('Admin email must be at smtec.ac.in');
    await signInWithEmailAndPassword(auth, email, pass);
    alert('Signed in as ' + email);
  } catch (err) {
    console.error(err); alert('Admin sign-in failed: ' + err.message);
  }
});

adminSignOutBtn.addEventListener('click', async () => {
  try { await signOut(auth); alert('Signed out'); } catch (e) { console.error(e); }
});

// Generate OTP (writes to /currentOTP) - requires admin to be signed-in per rules
generateOtpBtn.addEventListener('click', async () => {
  try {
    const user = auth.currentUser;
    if (!user) return alert('Sign in as admin first');
    const len = parseInt(otpLength.value || '6');
    const val = parseInt(otpValidity.value || '3');
    let otp = '';
    for (let i=0;i<len;i++) otp += Math.floor(Math.random()*10);

    const otpRef = ref(db, 'currentOTP');
    await set(otpRef, { code: otp, timestamp: Date.now(), validityMinutes: val, generatedBy: user.email });
    alert('OTP generated: ' + otp);
  } catch (err) {
    console.error(err); alert('Generate OTP failed: ' + err.message);
  }
});

// Student sign-in
studentSignInBtn.addEventListener('click', async () => {
  try {
    const email = studentEmail.value.trim();
    const pass = studentPass.value;
    if (!email || !pass) return alert('Enter student credentials');
    await signInWithEmailAndPassword(auth, email, pass);
    // store local keys used by attendance-client
    const u = auth.currentUser;
    if (u) {
      localStorage.setItem('uid', u.uid);
      localStorage.setItem('currentStudentEmail', u.email || '');
      alert('Student signed in: ' + (u.email || u.uid));
    }
  } catch (err) { console.error(err); alert('Student sign-in failed: ' + err.message); }
});

studentAnonBtn.addEventListener('click', async () => {
  try {
    const res = await signInAnonymously(auth);
    const u = res.user;
    localStorage.setItem('uid', u.uid);
    localStorage.setItem('currentStudentEmail', 'anonymous@local');
    alert('Signed in anonymously as ' + u.uid);
  } catch (err) { console.error(err); alert('Anon sign-in failed: ' + err.message); }
});

// Force test IP handling
setIpBtn.addEventListener('click', () => {
  const ip = forcedIp.value.trim();
  if (!ip) return alert('Enter IP');
  localStorage.setItem('forcedClientIp', ip);
  alert('Forced IP set: ' + ip);
});
clearIpBtn.addEventListener('click', () => {
  localStorage.removeItem('forcedClientIp');
  alert('Forced IP cleared');
});

// Observe currentOTP in DB
onValue(ref(db, 'currentOTP'), (snap) => {
  const val = snap.val();
  if (!val) { observedOtpEl.textContent = '-'; currentOtp = null; return; }
  observedOtpEl.textContent = val.code + ' (valid ' + (val.validityMinutes||3) + 'm)';
  currentOtp = val.code;
  lastOtp.textContent = val.code;

  // If autoMark enabled, attempt to mark
  if (autoMark.checked) {
    setTimeout(async () => {
      try {
        resultArea.textContent = 'Auto-mark: invoking attemptMarkAttendance...';
        const res = await attendanceClient.attemptMarkAttendance(currentOtp);
        resultArea.textContent = JSON.stringify(res, null, 2);
      } catch (err) {
        resultArea.textContent = 'Error: ' + err.message;
      }
    }, 500);
  }
});

manualMarkBtn.addEventListener('click', async () => {
  try {
    if (!currentOtp) return alert('No OTP observed');
    resultArea.textContent = 'Invoking attemptMarkAttendance...';
    const res = await attendanceClient.attemptMarkAttendance(currentOtp);
    resultArea.textContent = JSON.stringify(res, null, 2);
  } catch (err) {
    console.error(err); resultArea.textContent = 'Error: ' + err.message;
  }
});

// Expose quick helpers on window for manual steps
window.testHelpers = {
  setForcedIp: (ip) => { localStorage.setItem('forcedClientIp', ip); },
  clearForcedIp: () => { localStorage.removeItem('forcedClientIp'); }
};

console.log('Test harness loaded. Open test_harness.html in browser and follow UI.');
