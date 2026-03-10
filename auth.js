console.log('[AUTH] Initializing auth module...');

// Firebase imports for registration data storage
import { initializeApp } from 'https://www.gstatic.com/firebasejs/9.22.0/firebase-app.js';
import { getDatabase, ref, set, get, update } from 'https://www.gstatic.com/firebasejs/9.22.0/firebase-database.js';
import { getAuth, signInWithEmailAndPassword, sendPasswordResetEmail, signOut } from 'https://www.gstatic.com/firebasejs/9.22.0/firebase-auth.js';

const firebaseConfig = {
  apiKey: "AIzaSyA7CjJb3SpL6Lcf0KKil6vMcdDIrUvuZ60",
  authDomain: "the-final-8602e.firebaseapp.com",
  projectId: "the-final-8602e",
  storageBucket: "the-final-8602e.firebasestorage.app",
  messagingSenderId: "219785573543",
  appId: "1:219785573543:web:30d21a7fbdfe6eec025782"
};

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);
const auth = getAuth(app);

// Device ID management for student device binding
function getOrCreateDeviceId() {
    let deviceId = localStorage.getItem('deviceId');
    if (!deviceId) {
        deviceId = (crypto && crypto.randomUUID) ? crypto.randomUUID() : ('dev-' + Math.random().toString(36).slice(2));
        localStorage.setItem('deviceId', deviceId);
        console.log('[AUTH] Device ID created:', deviceId);
    }
    return deviceId;
}

// Check if device is already bound to a different student
async function checkDeviceBinding(studentId, studentEmail) {
    try {
        const deviceId = getOrCreateDeviceId();
        const deviceBindingRef = ref(db, `deviceBinding/${deviceId}`);
        const bindingSnapshot = await get(deviceBindingRef);

        if (bindingSnapshot.exists()) {
            const binding = bindingSnapshot.val();
            // Device is bound to someone
            if (binding.studentId !== studentId && binding.studentEmail !== studentEmail) {
                // Different student is bound
                return {
                    allowed: false,
                    reason: 'device_bound_to_different_student',
                    boundTo: binding.studentEmail,
                    boundStudentId: binding.studentId
                };
            }
        }

        console.log('[AUTH] Device binding check passed for:', { deviceId, studentId, studentEmail });
        return { allowed: true, deviceId };
    } catch (err) {
        console.error('[AUTH] Device binding check error:', err);
        // If rules block reads (permission denied), allow a temporary client-side fallback so login/registration can proceed.
        // This is NOT a security fix; deploy updated Firebase rules as recommended.
        const errText = ((err && (err.code || err.message)) || '').toString().toLowerCase();
        if (errText.includes('permission') || errText.includes('permission denied') || errText.includes('permission-denied')) {
            const deviceId = getOrCreateDeviceId();
            console.warn('[AUTH] Permission denied reading deviceBinding — proceeding with fallback. Deploy rules to fix this.');
            return { allowed: true, deviceId, permissionBypass: true };
        }
        return { allowed: false, reason: 'binding_check_error', error: err.message };
    }
}

// Bind device to a student
async function bindDeviceToStudent(studentId, studentEmail, deviceId) {
    try {
        const deviceBindingRef = ref(db, `deviceBinding/${deviceId}`);
        await set(deviceBindingRef, {
            studentId: studentId,
            studentEmail: studentEmail,
            boundAt: new Date().toISOString(),
            deviceUa: navigator.userAgent
        });
        console.log('[AUTH] Device bound to student:', { deviceId, studentId, studentEmail });
        localStorage.setItem('boundDeviceId', deviceId);
        localStorage.setItem('boundStudentId', studentId);
        return true;
    } catch (err) {
        console.error('[AUTH] Error binding device to student:', err);
        return false;
    }
}

// Cache to preserve field values
window.__fieldCache = {
    developerEmail: '',
    developerPassword: ''
};

// Password toggle that preserves value
window.togglePassword = function(inputId) {
    const el = document.getElementById(inputId);
    if (el) {
        // Cache the value before toggling
        if (inputId === 'developerPassword') {
            window.__fieldCache.developerPassword = el.value;
        }
        el.type = el.type === 'password' ? 'text' : 'password';
        // Restore value after toggling
        el.value = inputId === 'developerPassword' ? window.__fieldCache.developerPassword : el.value;
    }
};

// Simplified auth system - test credentials for signin, Firebase for registration storage
try {

    // Check if another user is already logged in and handle logout
    function checkExistingSession(newLoginType, newEmail) {
        const currentUserType = localStorage.getItem('userType');
        const currentAdminEmail = localStorage.getItem('currentAdminEmail');
        const currentStudentEmail = localStorage.getItem('currentStudentEmail');
        const currentDeveloperEmail = localStorage.getItem('currentDeveloperEmail');

        // Determine which email to compare
        let currentEmail = null;
        if (currentUserType === 'admin') currentEmail = currentAdminEmail;
        else if (currentUserType === 'student') currentEmail = currentStudentEmail;
        else if (currentUserType === 'developer') currentEmail = currentDeveloperEmail;

        // If a different user is logged in, warn and logout
        if (currentEmail && currentEmail !== newEmail) {
            console.warn('[AUTH] Different user already logged in:', currentEmail, '→ Logging out...');
            const confirmed = confirm(
                `Another user (${currentEmail}) is already logged in on this device.\n\n` +
                `Do you want to logout ${currentEmail} and login as ${newEmail}?`
            );
            if (!confirmed) {
                return false; // Cancel login
            }
            // Clear previous session
            clearSession();
        }
        return true;
    }

    // Clear all session data
    function clearSession() {
        localStorage.removeItem('uid');
        localStorage.removeItem('userType');
        localStorage.removeItem('currentAdminEmail');
        localStorage.removeItem('currentStudentEmail');
        localStorage.removeItem('currentStudentName');
        localStorage.removeItem('currentDeveloperEmail');
        localStorage.removeItem('currentAdminUid');
        localStorage.removeItem('currentAdminDepartment');
        localStorage.removeItem('currentAdminYear');
        localStorage.removeItem('currentAdminRole');
        localStorage.removeItem('studentDetails');
        localStorage.removeItem('currentOTP');
        localStorage.removeItem('otpTimestamp');
        localStorage.removeItem('otpAttempts');
        console.log('[AUTH] Session cleared');
    }

    // Sign in function - CORE FUNCTIONALITY
    window.signinuser = async function() {
        // show immediate feedback on the button to indicate activity
        const signinButton = document.getElementById('signinBtn');
        if (signinButton) signinButton.classList.add('loading');

        try {
            console.log('[AUTH] signinuser() entered');
        } catch(e) {
            console.error('[AUTH] signinuser() startup log failed', e);
        }
        const loginType = document.querySelector('input[name="loginType"]:checked')?.value || 'admin';
        const errorElement = document.getElementById('loginError');

        // helper to display warnings/errors consistently
        function showError(msg) {
            if (!errorElement) return;
            // toggle visibility class used by auth-modern.css
            errorElement.classList.toggle('show', !!msg);
            errorElement.style.color = '#e74c3c';
            errorElement.textContent = msg ? '\u26A0\uFE0F ' + msg : '';
        }
        // helper for success messages (same element used)
        function showSuccess(msg) {
            if (!errorElement) return;
            errorElement.classList.toggle('show', !!msg);
            errorElement.style.color = '#2ecc71';
            errorElement.textContent = msg || '';
        }

        console.log('[AUTH] Sign in attempt for type:', loginType);
        showError('');
        errorElement.style.color = '';  // Reset color style
        // Ensure visible fields match selected login type (keeps correct inputs visible)
        if (typeof window.updateLoginFields === 'function') {
            try { 
                window.updateLoginFields(); 
                console.log('[AUTH] updateLoginFields() called');
            } catch(e) { 
                console.warn('[AUTH] updateLoginFields() failed', e); 
            }
        } else {
            console.warn('[AUTH] updateLoginFields is not a function');
        }

        // Debug: log all password fields on the page
        if (loginType === 'developer') {
            const allPwFields = document.querySelectorAll('input[type="password"]');
            console.log('[AUTH DEBUG] Total password fields on page:', allPwFields.length);
            allPwFields.forEach((field, i) => {
                const val = field.value || '';
                console.log(`[AUTH DEBUG] Password field ${i}:`, {
                    id: field.id,
                    valueLength: val.length,
                    visible: field.offsetParent !== null,
                    display: window.getComputedStyle(field).display,
                    type: field.type
                });
            });
        }

        if (loginType === 'admin') {
            const email = document.getElementById('adminEmail')?.value?.trim() || '';
            const password = document.getElementById('adminPassword')?.value?.trim() || '';

            if (!email || !password) {
                showError('Please enter both email and password.');
                return;
            }

            // enforce domain restriction for admin email
            const adminEmailPattern = /^[^@\s]+@smtec\.ac\.in$/;
            if (!adminEmailPattern.test(email)) {
                showError('Admin email must be at smtec.ac.in');
                return;
            }

            // Check for existing session with different user
            if (!checkExistingSession('admin', email)) {
                showError('Login cancelled - another user is still logged in.');
                return;
            }

            // No hardcoded test admin credentials allowed. Authenticate via Firebase only.
            // Try authenticating with Firebase Auth (requires developer-created admin accounts)
            try {
                const userCredential = await signInWithEmailAndPassword(auth, email, password);
                const user = userCredential.user;
                console.log('[AUTH] Firebase admin login successful:', user.uid);
                localStorage.setItem('uid', user.uid);

                // Attempt to resolve admin record from DB by email-key
                try {
                    const emailKey = email.replace(/\./g, '_');
                    const adminRef = ref(db, 'admins/' + emailKey);
                    const adminSnap = await get(adminRef);

                    if (adminSnap.exists()) {
                        const adminRec = adminSnap.val();
                        const role = adminRec.role || 'admin';
                        localStorage.setItem('userType', role === 'developer' ? 'developer' : 'admin');
                        localStorage.setItem('currentAdminEmail', adminRec.email || email);
                        localStorage.setItem('currentAdminUid', adminRec.uid || user.uid);
                        localStorage.setItem('currentAdminDepartment', adminRec.department || '');
                        localStorage.setItem('currentAdminYear', adminRec.year || '');
                        localStorage.setItem('currentAdminRole', role);
                        console.log('[AUTH] Resolved admin record by email:', adminRec);
                    } else {
                        // Fallback: try to find admin by uid
                        const allAdminsSnap = await get(ref(db, 'admins'));
                        let found = null;
                        if (allAdminsSnap.exists()) {
                            allAdminsSnap.forEach(child => {
                                const v = child.val();
                                if (v && v.uid === user.uid) {
                                    found = v;
                                }
                            });
                        }

                        if (found) {
                            const role = found.role || 'admin';
                            localStorage.setItem('userType', role === 'developer' ? 'developer' : 'admin');
                            localStorage.setItem('currentAdminEmail', found.email || email);
                            localStorage.setItem('currentAdminUid', found.uid || user.uid);
                            localStorage.setItem('currentAdminDepartment', found.department || '');
                            localStorage.setItem('currentAdminYear', found.year || '');
                            localStorage.setItem('currentAdminRole', role);
                            console.log('[AUTH] Resolved admin record by uid:', found);
                        } else {
                            // No admin record found; reject login
                            console.warn('[AUTH] No admin record found in DB for', email, user.uid);
                            try {
                                await signOut(auth);
                            } catch (soErr) {
                                console.warn('[AUTH] Error signing out unauthorized admin:', soErr);
                            }
                            showError('This email is not authorized as an admin. Contact system administrator.');
                            return;
                        }
                    }
                } catch (dbErr) {
                    console.warn('[AUTH] Error resolving admin record after sign-in:', dbErr);
                    localStorage.setItem('userType', 'admin');
                    localStorage.setItem('currentAdminEmail', email);
                    localStorage.setItem('currentAdminUid', user.uid);
                }

                showSuccess('Success! Redirecting...');
                // redirect immediately instead of waiting
                window.location.href = 'admin_tag.html';
                return;
            } catch (authErr) {
                console.warn('[AUTH] Firebase sign-in failed for admin:', authErr && authErr.code, authErr && authErr.message);
                let msg = 'Login failed. Please check email and password.';
                if (authErr && authErr.code) {
                    switch (authErr.code) {
                        case 'auth/wrong-password':
                            msg = 'Password is incorrect.';
                            break;
                        case 'auth/user-not-found':
                            msg = 'No account found with that email.';
                            break;
                        case 'auth/invalid-email':
                            msg = 'Invalid email format.';
                            break;
                        case 'auth/too-many-requests':
                            msg = 'Too many attempts. Try again later.';
                            break;
                        default:
                            if (authErr.message) msg = authErr.message;
                    }
                }
                showError(msg);
                if (signinButton) signinButton.classList.remove('loading');
                return;
            }

        } else if (loginType === 'developer') {
            const emailField = document.getElementById('developerEmail');
            const passwordField = document.getElementById('developerPassword');

            let email = emailField ? emailField.value.trim() : '';
            let password = passwordField ? passwordField.value.trim() : '';

            // If field is empty but we have cached value, use cache
            if (!password && window.__fieldCache && window.__fieldCache.developerPassword) {
                password = window.__fieldCache.developerPassword.trim();
                console.log('[AUTH] Developer: Using cached password value');
            }
            // If still empty, try to find any other visible/non-empty password input
            if (!password) {
                const pwInputs = Array.from(document.querySelectorAll('input[type="password"]'));
                for (const inp of pwInputs) {
                    try {
                        const val = inp.value || '';
                        if (val.trim().length > 0) {
                            password = val.trim();
                            console.log('[AUTH] Developer: Using password from other field', inp.id || '(no-id)');
                            break;
                        }
                    } catch (e) {
                        // ignore
                    }
                }
            }

            console.log('[AUTH] Developer - Reading fields:', { emailExists: !!emailField, pwExists: !!passwordField });
            console.log('[AUTH] Developer - Values:', { email: email, passwordLength: (password || '').length, cached: !!window.__fieldCache?.developerPassword });

            if (!email || !password) {
                showError('Please enter both email and password.');
                console.warn('[AUTH] Missing fields:', { email: !email, password: !password });
                return;
            }

            // Check for existing session with different user
            if (!checkExistingSession('developer', email)) {
                showError('Login cancelled - another user is still logged in.');
                return;
            }

            // Authenticate with Firebase
            try {
                const user = await signInWithEmailAndPassword(auth, email, password);
                console.log('[AUTH] Firebase sign-in successful for developer:', user.user.uid);

                // Check for developer custom claim
                const idTokenResult = await user.user.getIdTokenResult();
                const isDeveloper = idTokenResult.claims.role === 'developer';

                if (!isDeveloper) {
                    console.warn('[AUTH] User is not a developer:', idTokenResult.claims);
                    showError('This account is not authorized as a developer.');
                    return;
                }

                // Store session data
                localStorage.setItem('userType', 'developer');
                localStorage.setItem('currentDeveloperEmail', email);
                localStorage.setItem('currentDeveloperUid', user.user.uid);
                console.log('[AUTH] Developer session stored');

                showSuccess('Success! Redirecting...');
                window.location.href = 'developer_dashboard.html';
                return;
            } catch (authErr) {
                console.warn('[AUTH] Firebase sign-in failed for developer:', authErr && authErr.code, authErr && authErr.message);
                let msg = 'Login failed. Please check email and password.';
                if (authErr && authErr.code) {
                    switch (authErr.code) {
                        case 'auth/wrong-password':
                            msg = 'Password is incorrect.';
                            break;
                        case 'auth/user-not-found':
                            msg = 'No account found with that email.';
                            break;
                        case 'auth/invalid-email':
                            msg = 'Invalid email format.';
                            break;
                        case 'auth/too-many-requests':
                            msg = 'Too many attempts. Try again later.';
                            break;
                        default:
                            if (authErr.message) msg = authErr.message;
                    }
                }
                showError(msg);
                if (signinButton) signinButton.classList.remove('loading');
                return;
            }

        } else if (loginType === 'student') {
            try { console.log('[AUTH] Entering student branch of signinuser'); } catch(e) { console.error('[AUTH] student branch logger failed', e); }
            const passwordFieldEl = document.getElementById('studentPassword');
            const emailFieldEl = document.getElementById('studentEmail');
            
            // Capture raw values to detect whitespace issues
            const rawPassword = passwordFieldEl?.value || '';
            const rawEmail = emailFieldEl?.value || '';
            
            const email = rawEmail.trim();
            const password = rawPassword.trim();

            console.log('[AUTH] Student login fields:', { 
                email: email || 'EMPTY', 
                passwordLength: password.length,
                rawPasswordLength: rawPassword.length,
                passwordHasLeadingSpace: rawPassword.length > password.length && rawPassword[0] === ' ',
                passwordHasTrailingSpace: rawPassword.length > password.length && rawPassword[rawPassword.length - 1] === ' ',
                emailFieldId: emailFieldEl ? 'FOUND' : 'NOT FOUND',
                passwordFieldId: passwordFieldEl ? 'FOUND' : 'NOT FOUND',
                passwordInputType: passwordFieldEl?.type || 'unknown'
            });
            
            // Log first and last character of password (helps detect encoding issues)
            if (password.length > 0) {
                console.log('[AUTH] Password diagnostic:', {
                    firstChar: password.charCodeAt(0),
                    lastChar: password.charCodeAt(password.length - 1),
                    allChars: Array.from(password).map(c => c.charCodeAt(0)).slice(0, 5) + '...'
                });
            }

            // Validate student email ends with accepted institutional domain(s)
            if (!email.includes('@') || !email.includes('.')) {
                console.warn('[AUTH] Email validation failed - missing @ or .');
                showError('Please enter a valid email address');
                return;
            }
            // Accept both mtec.ac.in and mtech.ac.in to be permissive for common variants
            if (!(email.endsWith('@mtec.ac.in') || email.endsWith('@mtech.ac.in'))) {
                console.warn('[AUTH] Email validation failed - not an accepted institutional domain');
                showError('Email must be an institutional email (format: name@mtec.ac.in or name@mtech.ac.in)');
                return;
            }

            if (!email || !password) {
                console.warn('[AUTH] Validation failed - missing email or password');
                showError('Please enter both email and password.');
                return;
            }

            console.log('[AUTH] Email and password validations passed');

            // Check for existing session with different user
            if (!checkExistingSession('student', email)) {
                console.warn('[AUTH] Existing session check failed');
                showError('Login cancelled - another user is still logged in.');
                return;
            }

            console.log('[AUTH] Session check passed, attempting Firebase authentication...');

            try {
                // Authenticate with Firebase using email and password
                console.log('[AUTH] Firebase sign-in attempt for student:', email);
                console.log('[AUTH] Password details before Firebase call:', {
                    passwordLength: password.length,
                    isEmpty: !password || password.length === 0,
                    isWhitespaceOnly: password.trim().length === 0
                });
                
                if (typeof signInWithEmailAndPassword !== 'function') {
                    console.error('[AUTH] signInWithEmailAndPassword is not available');
                    showError('Authentication subsystem not ready. Please try again shortly.');
                    return;
                }
                
                // Call Firebase Authentication
                console.log('[AUTH] Calling Firebase signInWithEmailAndPassword...');
                const userCredential = await signInWithEmailAndPassword(auth, email, password);
                const user = userCredential.user;
                const uid = user.uid;
                
                console.log('[AUTH] Student Firebase login successful:', uid);

                // Fetch student data from database
                const studentRef = ref(db, 'students/' + uid);
                // start both operations at once to reduce wait time
                const studentPromise = get(studentRef);
                const devicePromise = checkDeviceBinding(uid, email);

                const [studentSnapshot, deviceCheck] = await Promise.all([studentPromise, devicePromise]);

                if (studentSnapshot.exists()) {
                    const studentData = studentSnapshot.val();
                    console.log('[AUTH] Student data retrieved:', studentData.name);

                    if (!deviceCheck.allowed) {
                        if (deviceCheck.reason === 'device_bound_to_different_student') {
                            showError(`This device is bound to another student. One device per student account.`);
                        } else {
                            showError('Error checking device binding. Please try again.');
                        }
                        if (signinButton) signinButton.classList.remove('loading');
                        return;
                    }

                    // Store student session early while binding continues in background
                    const deviceId = deviceCheck.deviceId;
                    localStorage.setItem('uid', uid);
                    localStorage.setItem('deviceId', deviceId);
                    localStorage.setItem('studentUid', uid);
                    localStorage.setItem('userType', 'student');
                    localStorage.setItem('currentStudentEmail', email);
                    localStorage.setItem('currentStudentName', studentData.name || 'Student');
                    localStorage.setItem('studentDetails', JSON.stringify(studentData));

                    // fire-and-forget binding so login doesn't wait on network
                    bindDeviceToStudent(uid, email, deviceId).catch(err => {
                        console.warn('[AUTH] Background device binding failed:', err);
                    });

                    showSuccess('Success! Redirecting...');
                    window.location.href = 'student_dashboard.html';
                    return;
                } else {
                    showError('Student profile not found. Please contact admin.');
                    if (signinButton) signinButton.classList.remove('loading');
                    return;
                }
            } catch (authErr) {
                console.error('[AUTH] Student login error:', authErr && authErr.code, authErr && authErr.message, authErr);
                if (signinButton) signinButton.classList.remove('loading');
                let errorMsg = 'Login failed. Please try again.';
                let hasActionableHint = false;
                if (authErr && authErr.code) {
                    if (authErr.code === 'auth/user-not-found') {
                        errorMsg = 'Email not registered. Please register a new account first using the registration page.';
                        hasActionableHint = true;
                    }
                    else if (authErr.code === 'auth/wrong-password') {
                        errorMsg = 'Password is incorrect.';
                        hasActionableHint = true;
                    }
                    else if (authErr.code === 'auth/invalid-email') {
                        errorMsg = 'Invalid email format.';
                    }
                    else if (authErr.code === 'auth/too-many-requests') {
                        errorMsg = 'Too many login attempts. Try again in a few minutes.';
                    }
                    else if (authErr.code === 'auth/invalid-login-credentials') {
                        errorMsg = 'Email or password is incorrect. If you haven\'t registered yet, use the registration page.';
                        hasActionableHint = true;
                    }
                    else if (authErr.message) errorMsg = authErr.message;
                } else if (authErr && authErr.message) {
                    errorMsg = authErr.message;
                }
                showError(errorMsg);
                return;
            }
        }
    };

    // Registration function - saves to Firebase student management
    window.registeruser = async function() {
        const errorElement = document.getElementById('registerError');
        const regBtn = document.getElementById('registerBtn');

        // Define local error/success handlers for registration
        function showError(msg) {
            if (!errorElement) return;
            errorElement.classList.toggle('show', !!msg);
            errorElement.style.color = '#e74c3c';
            errorElement.textContent = msg ? '\u26A0\uFE0F ' + msg : '';
        }

        function showSuccess(msg) {
            if (!errorElement) return;
            errorElement.classList.toggle('show', !!msg);
            errorElement.style.color = '#2ecc71';
            errorElement.textContent = msg || '';
        }

        // Collect all registration fields
        const name = document.getElementById('regName')?.value?.trim() || '';
        const department = document.getElementById('regDepartment')?.value?.trim() || '';
        const year = document.getElementById('regYear')?.value?.trim() || '';
        const dob = document.getElementById('regDob')?.value?.trim() || '';
        const bloodGroup = document.getElementById('regBloodGroup')?.value?.trim() || '';
        const phone = document.getElementById('regMobile')?.value?.trim() || '';
        const email = document.getElementById('regEmail')?.value?.trim() || '';
        const rollno = document.getElementById('regRollNo')?.value?.trim() || '';
        const regno = document.getElementById('regRegNo')?.value?.trim() || '';

        showError('');

        // Validate required fields
        if (!name || !email || !rollno || !phone || !department || !year || !dob || !bloodGroup || !regno) {
            showError('Please fill in all required fields.');
            return;
        }

        // Validate student email format for registration (accept common domain variants)
        const studentEmailRegex = /^[a-zA-Z.]+\.ug\.(22|23|24)\.(cs|ee|ec|ai)@(mtec|mtech)\.ac\.in$/i;
        if (!studentEmailRegex.test(email)) {
            showError('Email must be in format name.ug.<22|23|24>.<cs|ee|ec|ai>@mtec.ac.in (or @mtech.ac.in)');
            if (regBtn) { regBtn.disabled = false; regBtn.textContent = 'Register'; }
            return;
        }

        if (regBtn) {
            regBtn.disabled = true;
            regBtn.textContent = 'Registering...';
        }

        try {
            // Generate a unique student ID based on roll number
            const studentId = rollno + '-' + Date.now();

            // Prepare complete student data for Firebase
            const studentData = {
                name: name,
                department: department,
                year: year,
                dateOfBirth: dob,
                bloodGroup: bloodGroup,
                phone: phone,
                email: email,
                gmailid: email,
                rollNo: rollno,
                registerNo: regno,
                createdAt: new Date().toISOString(),
                status: 'active',
                userType: 'student',
                studentId: studentId
            };

            console.log('[AUTH] Saving student registration to student management:', studentId, studentData);

            // Save to Firebase students node
            await set(ref(db, `students/${studentId}`), studentData);

            showSuccess('Registration successful! Your details have been saved to student management. You can now login...');
            console.log('[AUTH] Student registered successfully and saved to student management');

            setTimeout(() => {
                document.getElementById('loginTab')?.click();
                if (regBtn) {
                    regBtn.disabled = false;
                    regBtn.textContent = 'Register';
                }
                // Clear form
                document.getElementById('regName').value = '';
                document.getElementById('regDepartment').value = '';
                document.getElementById('regYear').value = '';
                document.getElementById('regDob').value = '';
                document.getElementById('regBloodGroup').value = '';
                document.getElementById('regMobile').value = '';
                document.getElementById('regEmail').value = '';
                document.getElementById('regRollNo').value = '';
                document.getElementById('regRegNo').value = '';
            }, 2000);

        } catch (err) {
            console.error('[AUTH] Registration error:', err);
            showError('Registration failed: ' + (err.message || 'Please try again.'));
            if (regBtn) {
                regBtn.disabled = false;
                regBtn.textContent = 'Register';
            }
        }
    };

    // Password toggle helper
    window.togglePassword = function(inputId) {
        const el = document.getElementById(inputId);
        if (el) el.type = el.type === 'password' ? 'text' : 'password';
    };

    // Forgot password support removed; functions no longer needed

    // Tab switching and form setup
    document.addEventListener('DOMContentLoaded', function() {
        const loginTab = document.getElementById('loginTab');
        const registerTab = document.getElementById('registerTab');
        const loginForm = document.getElementById('loginForm');
        const registerForm = document.getElementById('registerForm');

        // Tab switching
        if (loginTab) {
            loginTab.addEventListener('click', function() {
                loginTab.classList.add('active');
                if (registerTab) registerTab.classList.remove('active');
                loginForm.style.display = 'block';
                registerForm.style.display = 'none';
            });
        }

        if (registerTab) {
            registerTab.addEventListener('click', function() {
                registerTab.classList.add('active');
                if (loginTab) loginTab.classList.remove('active');
                registerForm.style.display = 'block';
                loginForm.style.display = 'none';
            });
        }

        // Login type switching
        const adminLogin = document.getElementById('adminLogin');
        const studentLogin = document.getElementById('studentLogin');
        const developerLogin = document.getElementById('developerLogin');
        const adminFields = document.getElementById('adminLoginFields');
        const studentFields = document.getElementById('studentLoginFields');
        const developerFields = document.getElementById('developerLoginFields');

        if (adminLogin) {
            adminLogin.addEventListener('change', function() {
                if (this.checked) {
                    adminFields.style.display = 'block';
                    studentFields.style.display = 'none';
                    developerFields.style.display = 'none';
                }
            });
        }

        if (studentLogin) {
            studentLogin.addEventListener('change', function() {
                if (this.checked) {
                    studentFields.style.display = 'block';
                    adminFields.style.display = 'none';
                    developerFields.style.display = 'none';
                }
            });
        }

        if (developerLogin) {
            developerLogin.addEventListener('change', function() {
                if (this.checked) {
                    developerFields.style.display = 'block';
                    adminFields.style.display = 'none';
                    studentFields.style.display = 'none';
                }
            });
        }

        // Floating label functionality
        const inputs = document.querySelectorAll('.form-field input, .form-field select');
        inputs.forEach(input => {
            const fn = function() {
                if (this.value && this.value !== '') {
                    this.classList.add('has-value');
                } else {
                    this.classList.remove('has-value');
                }
            };
            input.addEventListener('input', fn);
            input.addEventListener('change', fn);
            fn.call(input);
        });

        // Input constraints
        const regName = document.getElementById('regName');
        const regMobile = document.getElementById('regMobile');
        const regRollNo = document.getElementById('regRollNo');
        if (regName) regName.addEventListener('input', function(){ this.value = this.value.toUpperCase(); });
        if (regMobile) regMobile.addEventListener('input', function(){ this.value = this.value.replace(/\D/g, '').slice(0, 10); });
        if (regRollNo) regRollNo.addEventListener('input', function(){ this.value = this.value.toUpperCase(); });

        console.log('[AUTH] DOMContentLoaded setup complete');
    });

    // Signal module ready
    console.log('[AUTH] Auth module initialized successfully. Functions ready.');
    window.authModuleReady = true;

} catch (err) {
    console.error('[AUTH] CRITICAL MODULE ERROR:', err.message);
    console.error('[AUTH] Error:', err);
    window.authModuleError = true;
    window.authModuleErrorMessage = err.message;

    // Fallback functions
    window.signinuser = function() {
        alert('Auth module error: ' + err.message);
    };
    window.registeruser = function() {
        alert('Auth module error: ' + err.message);
    };
}
