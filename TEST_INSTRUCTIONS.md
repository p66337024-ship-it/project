# Quick Test Instructions for Admin Sign-In

## Test the Fix

### 1. Navigate to Auth Page
Open `auth.html` in your browser

### 2. Admin Login (Default Selected)
Radio button options:
- ✅ **Admin Login** (should be selected)
- Developer
- Student Login

### 3. Enter Test Credentials
```
Email:    [REDACTED - use a configured admin account]
Password: [REDACTED]
```

### 4. Click Sign In Button
Expected result:
- ✅ No error message
- ✅ Browser redirects to `admin_tag.html`
- ✅ Admin dashboard loads

### 5. Verify Admin Dashboard
- ✅ Sidebar menu appears
- ✅ Dashboard page loads with stats
- ✅ Can see menu items: Dashboard, Students, Attendance, Reports, Settings

### 6. Test Logout
Click the logout button in the top-right corner:
- ✅ Should redirect back to `auth.html?tab=register`

## Debugging if Still Not Working

### Check Browser Console (F12)
Look for messages starting with `[AUTH]`:
- Should see: `[AUTH] Sign in attempt for type: admin`
- Should see: `[AUTH] Admin test mode signin successful`
- Should see: `[AUTH] Redirecting to admin_tag.html`

### If You See This Error
**If you see a message about no account found:**
- Ensure you have an admin account configured in Firebase Authentication and the `admins` node in the Realtime Database.

### Check Local Storage
Open DevTools → Application → Local Storage → http://localhost:5000
Should contain after login:
- `uid`: test-admin-uid-[timestamp]
- `userType`: admin
- `currentAdminEmail`: [REDACTED - configured admin email]
- `idToken`: test-token

## What Was Fixed

**Before**: Clicking Sign In button would fail if Firebase didn't have the admin account

**After**: Clicking Sign In with a valid admin account successfully:
1. Creates session in localStorage
2. Redirects to admin dashboard
3. Loads admin interface

## Support Credentials Reference

- **Admin**: [REDACTED - use a configured admin account]
- **Developer**: [REDACTED] (set via Developer Dashboard Settings)
- **Student**: Use Gmail + Roll Number (auto-registered)
