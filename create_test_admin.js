// Test script to create an admin user for testing
// Run this in the browser console on the auth.html page

// Firebase imports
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

async function createAdminInteractive() {
    // Interactive admin creation: prompts for email/password to avoid embedding test IDs in source.
    const email = prompt('Admin email to create (will not be stored in source):');
    if (!email) { console.warn('Cancelled: no email provided'); return; }
    const password = prompt('Password for new admin:');
    if (!password) { console.warn('Cancelled: no password provided'); return; }

    try {
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        const key = email.replace(/\./g, '_');
        const adminRef = ref(database, 'admins/' + key);
        await set(adminRef, {
            email: email,
            uid: userCredential.user.uid,
            name: 'New Admin',
            department: '',
            phone: '',
            createdAt: new Date().toISOString(),
            createdBy: 'interactive-script'
        });
        console.log('Admin created:', email);
    } catch (error) {
        console.error('Error creating admin:', error);
    }
}

// Expose function for interactive use from console
window.createAdminInteractive = createAdminInteractive;
