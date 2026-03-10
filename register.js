import { initializeApp } from 'https://www.gstatic.com/firebasejs/9.22.0/firebase-app.js';
import { getAuth, createUserWithEmailAndPassword } from 'https://www.gstatic.com/firebasejs/9.22.0/firebase-auth.js';
import { getDatabase, ref, set } from 'https://www.gstatic.com/firebasejs/9.22.0/firebase-database.js';

const firebaseConfig = {
    apiKey: "AIzaSyA7CjJb3SpL6Lcf0KKil6vMcdDIrUvuZ60",
    authDomain: "the-final-8602e.firebaseapp.com",
    projectId: "the-final-8602e",
    storageBucket: "the-final-8602e.firebasestorage.app",
    messagingSenderId: "219785573543",
    appId: "1:219785573543:web:30d21a7fbdfe6eec025782"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const database = getDatabase(app);

window.registeruser = function() {
    const name = document.getElementById('name').value.trim();
    const department = document.getElementById('department').value.trim();
    const year = document.getElementById('year').value.trim();
    const dob = document.getElementById('dob').value;
    const bloodGroup = document.getElementById('bloodGroup').value;
    let mobile = document.getElementById('mobile').value.trim();
    const email = document.getElementById('email').value.trim();
    let rollNo = document.getElementById('rollNo').value.trim();
    const regNo = document.getElementById('regNo').value.trim();
    const password = document.getElementById('password').value;
    const btn = document.querySelector('button[onclick="registeruser()"]');

    // Basic validations
    if (!name) return showError('Please enter student name');
    if (!department) return showError('Please enter department');
    if (!year) return showError('Please enter year');
    if (!dob) return showError('Please enter date of birth');
    if (!bloodGroup) return showError('Please select blood group');

    // normalize mobile to digits only
    mobile = mobile.replace(/\D/g, '');
    if (mobile.length !== 10) return showError('Mobile number must be 10 digits');

    if (!email.includes('@') || !email.includes('.')) return showError('Please enter a valid email address');
    if (!(email.endsWith('@mtec.ac.in') || email.endsWith('@mtech.ac.in'))) return showError('Email must be an institutional email (format: name@mtec.ac.in or name@mtech.ac.in)');

    if (!password) return showError('Please enter a password');
    if (password.length < 6) return showError('Password must be at least 6 characters');

    // uppercase name, department and rollNo
    const nameUpper = name.toUpperCase();
    const departmentUpper = department.toUpperCase();
    rollNo = (rollNo || '').toUpperCase();
    if (rollNo.length !== 9) return showError('Roll number must be exactly 9 characters');

    // Disable register button to avoid double submissions
    if (btn) { 
        btn.disabled = true; 
        btn.textContent = 'Registering...'; 
    }

    // prepare a pending details object so downstream pages can use it
    // Use EXACT field names that student_dashboard.js expects when displaying
    const pending = { 
        name: nameUpper, 
        department: departmentUpper, 
        year, 
        dateOfBirth: dob,  // Dashboard expects 'dateOfBirth' not 'dob'
        bloodGroup, 
        mobile, 
        email, 
        rollNo,  // rollNo stays as is (dashboard has fallback)
        registerNo: regNo   // Dashboard expects 'registerNo' not 'regNo'
    };

    // Use setTimeout to prevent UI blocking during Firebase operations
    setTimeout(() => {
        createUserWithEmailAndPassword(auth, email, password).then((userCredential) => {
            const user = userCredential.user;
            const uid = user.uid;
            // create student record in Realtime Database under students/<uid>
            const studentRecord = { id: uid, ...pending, status: 'active', createdAt: new Date().toISOString() };
            return set(ref(database, 'students/' + uid), studentRecord)
                .then(() => {
                    // Registration successful! Redirect to login page
                    localStorage.setItem('registrationSuccess', 'true');
                    localStorage.setItem('registeredEmail', email);
                    window.location.replace('auth.html?mode=student-login&registered=true');
                });
        }).catch((error) => {
            let errorMessage = '';
            switch (error.code) {
                case 'auth/email-already-in-use':
                    errorMessage = 'This email is already registered.';
                    break;
                case 'auth/invalid-email':
                    errorMessage = 'Please enter a valid email address.';
                    break;
                case 'auth/weak-password':
                    errorMessage = 'Password should be at least 6 characters.';
                    break;
                default:
                    errorMessage = 'Registration failed. Please try again.';
            }
            showError(errorMessage);
            if (btn) { 
                btn.disabled = false; 
                btn.textContent = 'Register'; 
            }
        });
    }, 0);
};

window.showError = function(msg){
    document.getElementById('error').textContent = msg;
};

window.togglePassword = function() {
    var passwordInput = document.getElementById("password");
    if (passwordInput.type === "password") {
        passwordInput.type = "text";
        document.querySelector('.password-toggle i').classList.remove('fa-eye');
        document.querySelector('.password-toggle i').classList.add('fa-eye-slash');
    } else {
        passwordInput.type = "password";
        document.querySelector('.password-toggle i').classList.remove('fa-eye-slash');
        document.querySelector('.password-toggle i').classList.add('fa-eye');
    }
};

// Optimized event handling with debouncing
document.addEventListener('DOMContentLoaded', function() {
    // Use event delegation for floating labels - single listener instead of multiple
    const formContainer = document.querySelector('.register-form');
    if (formContainer) {
        formContainer.addEventListener('input', function(e) {
            const field = e.target.closest('.form-field');
            if (field) {
                const input = field.querySelector('input, select');
                if (input && input.value.trim()) {
                    field.classList.add('filled');
                } else {
                    field.classList.remove('filled');
                }
            }
        }, true);
    }

    // Optimized auto-transform with debouncing to prevent lag
    let transformTimeout;
    const transformInputs = {
        'name': (v) => v.toUpperCase(),
        'rollNo': (v) => v.toUpperCase().slice(0, 20),
        'mobile': (v) => v.replace(/\D/g, '').slice(0, 10)
    };

    for (const [id, transform] of Object.entries(transformInputs)) {
        const input = document.getElementById(id);
        if (input) {
            input.addEventListener('input', function(e) {
                clearTimeout(transformTimeout);
                // Allow natural typing - update after typing stops
                transformTimeout = setTimeout(() => {
                    const oldVal = this.value;
                    const newVal = transform(oldVal);
                    if (oldVal !== newVal) {
                        this.value = newVal;
                    }
                }, 50);
            }, { passive: true });
        }
    }
});
