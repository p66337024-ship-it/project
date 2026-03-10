// Database Cleanup Script
// This script removes all admin and student data, keeping only leavboys5@gmail.com for developer
// Run this in the browser console on any authenticated page

import { initializeApp } from 'https://www.gstatic.com/firebasejs/9.22.0/firebase-app.js';
import { getAuth } from 'https://www.gstatic.com/firebasejs/9.22.0/firebase-auth.js';
import { getDatabase, ref, remove, get, child } from 'https://www.gstatic.com/firebasejs/9.22.0/firebase-database.js';

const firebaseConfig = {
    apiKey: "AIzaSyA7CjJb3SpL6Lcf0KKil6vMcdDIrUvuZ60",
    authDomain: "the-final-8602e.firebaseapp.com",
    projectId: "the-final-8602e",
    storageBucket: "the-final-8602e.firebasestorage.app",
    messagingSenderId: "219785573543",
    appId: "1:219785573543:web:30d21a7fbdfe6eec025782"
};

const app = initializeApp(firebaseConfig);
const database = getDatabase(app);

async function cleanupDatabase() {
    console.log('🗑️ Starting database cleanup...');
    const developerEmail = 'leavboys5@gmail.com';
    const developerEmailId = developerEmail.replace(/\./g, '_');

    try {
        // Step 1: Remove all admin accounts except developer
        console.log('📋 Removing admin accounts (except developer)...');
        const adminsRef = ref(database, 'admins');
        const adminsSnapshot = await get(adminsRef);

        if (adminsSnapshot.exists()) {
            const admins = adminsSnapshot.val();
            for (const adminKey in admins) {
                if (adminKey !== developerEmailId) {
                    console.log(`   Removing admin: ${adminKey}`);
                    await remove(child(adminsRef, adminKey));
                }
            }
            console.log('✅ All admins (except developer) removed');
        } else {
            console.log('ℹ️ No admin records found');
        }

        // Step 2: Remove all students
        console.log('👥 Removing all student records...');
        const studentsRef = ref(database, 'students');
        const studentsSnapshot = await get(studentsRef);

        if (studentsSnapshot.exists()) {
            const students = studentsSnapshot.val();
            const studentKeys = Object.keys(students);
            console.log(`   Found ${studentKeys.length} students. Removing...`);

            for (const studentKey of studentKeys) {
                await remove(child(studentsRef, studentKey));
            }
            console.log('✅ All students removed');
        } else {
            console.log('ℹ️ No student records found');
        }

        // Step 3: Remove all attendance data
        console.log('📊 Removing attendance data...');
        const attendanceRef = ref(database, 'attendance');
        const attendanceSnapshot = await get(attendanceRef);

        if (attendanceSnapshot.exists()) {
            console.log('   Removing all attendance records...');
            await remove(attendanceRef);
            console.log('✅ All attendance data removed');
        } else {
            console.log('ℹ️ No attendance records found');
        }

        // Step 4: Remove activity log
        console.log('📝 Removing activity log...');
        const activityRef = ref(database, 'activity');
        const activitySnapshot = await get(activityRef);

        if (activitySnapshot.exists()) {
            console.log('   Removing all activity records...');
            await remove(activityRef);
            console.log('✅ All activity records removed');
        } else {
            console.log('ℹ️ No activity records found');
        }

        // Step 5: Remove current OTP
        console.log('🔐 Clearing OTP...');
        const otpRef = ref(database, 'currentOTP');
        await remove(otpRef);
        console.log('✅ OTP cleared');

        // Step 6: Remove admin settings (except keep basic config if needed)
        console.log('⚙️ Clearing admin settings...');
        const settingsRef = ref(database, 'adminSettings');
        await remove(settingsRef);
        console.log('✅ Admin settings cleared');

        console.log('\n✅ DATABASE CLEANUP COMPLETE!');
        console.log(`✅ Developer account (${developerEmail}) has been preserved`);
        console.log('✅ All other admin and student data has been removed');
        console.log('✅ All attendance and activity records have been cleared');

    } catch (error) {
        console.error('❌ Error during cleanup:', error);
        throw error;
    }
}

// Execute cleanup
console.log('🔄 Initializing database cleanup...');
cleanupDatabase()
    .then(() => {
        console.log('\n🎉 Database cleanup completed successfully!');
    })
    .catch(error => {
        console.error('\n❌ Database cleanup failed:', error);
    });
