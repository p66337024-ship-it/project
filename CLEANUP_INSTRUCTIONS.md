# Database Cleanup - Remove All Data Except Developer Account

This tool removes all admin and student data from your Firebase database, keeping only the **leavboys5@gmail.com** developer account.

## What Gets Deleted

✅ **Will Delete:**
- All admin accounts (except leavboys5@gmail.com)
- All student records
- All attendance data
- All activity logs
- All OTP records
- All admin settings

✅ **Will Keep:**
- Developer account: leavboys5@gmail.com

## How to Use

### Option 1: Using the Web Interface (Recommended)

1. Open `cleanup.html` in your web browser
2. Review the warning message carefully
3. Click the **"Proceed with Cleanup"** button
4. Wait for the cleanup to complete
5. You'll see a confirmation message when done

### Option 2: Using the Console

1. Open your browser's Developer Console (F12 or Right-click → Inspect → Console)
2. Copy and paste this code:

```javascript
import { initializeApp } from 'https://www.gstatic.com/firebasejs/9.22.0/firebase-app.js';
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

const developerEmail = 'leavboys5@gmail.com';
const developerEmailId = developerEmail.replace(/\./g, '_');

async function cleanupDatabase() {
    console.log('🗑️ Starting database cleanup...');
    
    try {
        // Remove all admins except developer
        const adminsRef = ref(database, 'admins');
        const adminsSnapshot = await get(adminsRef);
        if (adminsSnapshot.exists()) {
            const admins = adminsSnapshot.val();
            for (const adminKey in admins) {
                if (adminKey !== developerEmailId) {
                    console.log(`Removing admin: ${adminKey}`);
                    await remove(child(adminsRef, adminKey));
                }
            }
        }
        
        // Remove all students
        const studentsRef = ref(database, 'students');
        const studentsSnapshot = await get(studentsRef);
        if (studentsSnapshot.exists()) {
            const students = studentsSnapshot.val();
            for (const studentKey of Object.keys(students)) {
                await remove(child(studentsRef, studentKey));
            }
        }
        
        // Remove attendance
        await remove(ref(database, 'attendance'));
        
        // Remove activity log
        await remove(ref(database, 'activity'));
        
        // Clear OTP
        await remove(ref(database, 'currentOTP'));
        
        // Clear settings
        await remove(ref(database, 'adminSettings'));
        
        console.log('✅ DATABASE CLEANUP COMPLETE!');
        console.log(`✅ Developer account (${developerEmail}) preserved`);
        
    } catch (error) {
        console.error('❌ Error:', error);
    }
}

cleanupDatabase();
```

3. Press Enter and wait for completion
4. You'll see a success message in the console

## Files Created

- **cleanup.html** - Web interface for database cleanup (recommended method)
- **cleanup_database.js** - JavaScript module for cleanup (can be imported)
- **CLEANUP_INSTRUCTIONS.md** - This file

## Important

⚠️ **This action cannot be undone!** Make sure you:
1. Have a backup of your database if needed
2. Are absolutely sure you want to delete this data
3. Are logged in as an authorized user

## Need Help?

If the cleanup fails:
1. Check your internet connection
2. Make sure you're logged in to Firebase
3. Check browser console for error messages
4. Ensure you have proper permissions in Firebase

## After Cleanup

Once cleanup is complete:
- All student data is gone
- All admin accounts except developer are gone
- You'll need to manually add new admins/students as needed
- The developer account (leavboys5@gmail.com) remains active
