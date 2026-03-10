import { initializeApp } from 'https://www.gstatic.com/firebasejs/9.22.0/firebase-app.js';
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
const database = getDatabase(app);

document.addEventListener('DOMContentLoaded', function() {
    const studentRadio = document.getElementById('studentRadio');
    const adminRadio = document.getElementById('adminRadio');
    const studentDetails = document.getElementById('studentDetails');
    const form = document.getElementById('userForm');

    // Show/hide student details
    studentRadio.addEventListener('change', function() {
        if (this.checked) {
            studentDetails.style.display = 'block';
        }
    });

    adminRadio.addEventListener('change', function() {
        if (this.checked) {
            studentDetails.style.display = 'none';
        }
    });

    // Handle form submit
    form.addEventListener('submit', function(e) {
        e.preventDefault();
        const uid = localStorage.getItem('uid');
        const email = localStorage.getItem('email');
        if (!uid || !email) {
            document.getElementById('error').innerHTML = 'User not authenticated.';
            return;
        }

        const userType = document.querySelector('input[name="userType"]:checked').value;

        if (userType === 'admin') {
            // Allow registration for authenticated admins; no hardcoded test email check.
            const name = document.getElementById('name').value;
            // For admin, save name and user type
            set(ref(database, 'users/' + uid), {
                userType: 'admin',
                name: name
            }).then(() => {
                alert('Admin added successfully!');
                window.location.replace('admin_tag.html');
            }).catch((error) => {
                document.getElementById('error').innerHTML = 'Error saving data.';
            });
        } else if (userType === 'student') {
            document.getElementById('error').innerHTML = 'Students cannot register directly. Please contact admin to be added.';
            return;
        }
    });

    // Add floating label functionality
    const inputs = document.querySelectorAll('.input-group input');
    inputs.forEach(input => {
        input.addEventListener('input', function() {
            if (this.value) {
                this.classList.add('has-value');
            } else {
                this.classList.remove('has-value');
            }
        });
    });
});
