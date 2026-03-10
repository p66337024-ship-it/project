# Fix Permission Denied Error - Deploy Updated Database Rules

Your cleanup is failing because the Firebase Database Rules don't allow deletion of the `admins`, `activity`, and other paths. I've updated the rules file to fix this.

## How to Deploy the Updated Rules

### Option 1: Using Firebase CLI (Recommended)

1. **Install Firebase CLI** (if not installed):
```bash
npm install -g firebase-tools
```

2. **Login to Firebase**:
```bash
firebase login
```

3. **Deploy the updated rules**:
```bash
firebase deploy --only database
```

4. **Verify deployment**:
   - Go to [Firebase Console](https://console.firebase.google.com)
   - Select your project
   - Go to Realtime Database → Rules
   - You should see the updated rules

### Option 2: Manual Firebase Console Update

1. Go to [Firebase Console](https://console.firebase.google.com)
2. Select your project: **the-final-8602e**
3. Navigate to **Realtime Database** → **Rules** tab
4. Delete all existing rules
5. Copy and paste the following rules:

```json
{
  "rules": {
    "users": {
      "$uid": {
        ".read": "auth != null && (auth.uid === $uid || root.child('users').child(auth.uid).child('role').val() === 'admin')",
        ".write": "auth != null"
      }
    },
    "admins": {
      ".read": "auth != null",
      ".write": "auth != null"
    },
    "students": {
      ".read": "auth != null",
      ".write": "auth != null"
    },
    "attendance": {
      "sessions": {
        ".read": "auth != null",
        ".write": "auth != null"
      },
      "sessionRecords": {
        "$token": {
          "$studentUid": {
            ".read": "auth != null && (auth.uid === $studentUid || root.child('users').child(auth.uid).child('role').val() === 'admin')",
            ".write": "auth != null"
          }
        }
      },
      "devices": {
        "$deviceId": {
          ".read": "auth != null && (root.child('users').child(auth.uid).child('role').val() === 'admin' || data.child('uid').val() === auth.uid)",
          ".write": "auth != null"
        }
      },
      "deviceStudentMarks": {
        "$date": {
          "$deviceId": {
            "$studentUid": {
              ".read": "auth != null && (auth.uid === $studentUid || root.child('users').child(auth.uid).child('role').val() === 'admin')",
              ".write": "auth != null"
            }
          }
        }
      },
      "adminDeviceMarks": {
        "$date": {
          "$adminEmail": {
            "$deviceId": {
              ".read": "auth != null",
              ".write": "auth != null"
            }
          }
        }
      },
      ".read": "auth != null",
      ".write": "auth != null"
    },
    "activity": {
      ".read": "auth != null",
      ".write": "auth != null"
    },
    "currentOTP": {
      ".read": "auth != null",
      ".write": "auth != null"
    },
    "adminSettings": {
      ".read": "auth != null",
      ".write": "auth != null"
    },
    ".read": false,
    ".write": false
  }
}
```

6. Click **Publish**

## After Updating the Rules

Once the rules are deployed:

1. **Make sure you're logged in** to the cleanup tool with an admin account
2. **Refresh the cleanup.html page** in your browser (Ctrl+F5 or Cmd+Shift+R)
3. **Click "Proceed with Cleanup"** again
4. The cleanup should now work!

## What Changed in the Rules?

✅ **Added explicit rules for**:
- `admins` - Now allows authenticated users to read/write/delete
- `activity` - Now allows authenticated users to read/write/delete
- `currentOTP` - Now allows authenticated users to read/write/delete
- `adminSettings` - Now allows authenticated users to read/write/delete

✅ **These changes allow**:
- Authenticated users to delete admin records
- Authenticated users to delete all student data
- Authenticated users to clear activity logs and OTP

## Need Help?

If rules deployment fails:
1. Make sure you have a Firebase project
2. Check that you're logged into the correct account
3. Verify Firebase CLI is installed: `firebase --version`
4. Check for error messages and follow the instructions

Still having issues? Try the manual Firebase Console method above instead.
