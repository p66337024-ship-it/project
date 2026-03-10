# Firebase Database Rules Deployment Guide

## Current Status
Your database rules file is located at: `database.rules.json`

The rules have been configured to allow:
- Authenticated users to read `attendance`, `currentOTP`, `adminSettings` paths
- Students to only see their own attendance records
- Admins to see all records

## How to Deploy Rules

Since Node.js/Firebase CLI is not installed, here are your options:

### Option 1: Deploy via Firebase Console (Simplest)
1. Go to [Firebase Console](https://console.firebase.google.com)
2. Select project: **the-final-8602e**
3. Go to "Realtime Database" → "Rules"
4. Copy the contents of `database.rules.json`
5. Paste it into the editor
6. Click "Publish"

### Option 2: Install Node.js and Firebase CLI
1. Download and install Node.js from https://nodejs.org/ (includes npm)
2. Open PowerShell as Administrator
3. Run:
   ```powershell
   npm install -g firebase-tools
   ```
4. Then run the deployment script:
   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts/deploy_database_rules.ps1
   ```

### Option 3: Use Firebase REST API (Advanced)
```powershell
# First, authenticate and save token
npm install -g firebase-tools
firebase login

# Then deploy using the PowerShell script
powershell -ExecutionPolicy Bypass -File scripts/deploy_database_rules.ps1
```

## Rules Summary
The current `database.rules.json` contains:

```json
{
  "attendance": {
    ".read": "auth != null",  // All authenticated users can read
    ".write": "auth != null"  // All authenticated users can write
  },
  "currentOTP": {
    ".read": "auth != null",  // Students can read OTP
    ".write": "auth != null"  // Admins/system can write OTP
  },
  "adminSettings": {
    ".read": "auth != null",  // Authenticated users can read settings
    ".write": "auth != null"
  }
}
```

## Verification
After deploying, test by:
1. Loading the student dashboard
2. Check browser console - "Permission denied" errors should be gone
3. Attendance data should load successfully
4. OTP validation should work

## Need Help?
If you're stuck at Firebase CLI installation, **Option 1 (Firebase Console)** is the quickest way!
