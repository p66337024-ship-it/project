````markdown
# Sign-In Debugging Guide

## Quick Test Steps

### Step 1: Open Developer Console
1. Open `auth.html` in your browser
2. Press **F12** to open Developer Tools
3. Click on the **Console** tab

### Step 2: Check for Module Loading
In the console, you should see these messages:
```
[AUTH MODULE] Loading auth.js module...
[AUTH MODULE] Module loaded successfully. Functions exposed: {signinuser: "function", registeruser: "function", ...}
[AUTH INIT] Initializing auth page...
[AUTH INIT] Elements found: {signinBtn: true, registerBtn: true, ...}
[AUTH INIT] Click handler added to sign in button
[AUTH INIT] Initialization complete
```

If you see **ERROR** messages, note them down. They'll help diagnose the issue.

### Step 3: Test Sign-In
1. Make sure **"Admin Login"** is selected
2. Enter test credentials:
   - Email: [REDACTED - use configured admin account]
   - Password: `admin123`
3. Click **Sign In** button

### Step 4: Watch Console Output
The console should show:
```
[AUTH CLICK] Sign in button clicked
[AUTH CLICK] Calling signinuser function
[AUTH] Sign in attempt for type: admin
[AUTH] Admin signin - email: [REDACTED]
[AUTH] Admin signin successful (no hardcoded test credentials)
[AUTH] Redirecting to admin_tag.html
```

Then you should be redirected to the admin dashboard.

## Troubleshooting

### Issue: Button doesn't respond to clicks
**Check Console For:**
- Is `[AUTH CLICK] Sign in button clicked` showing?
- If YES: The click is working, move to next issue
- If NO: The click handler isn't attached. Check:
  - Open auth.html in browser
  - Press F12 → Console tab
  - Type: `document.getElementById('signinBtn')` 
  - Should show the button element
  - Type: `typeof window.signinuser`
  - Should show: "function"

### Issue: Functions not found
**Check Console:**
- Type: `window.signinuser`
- Type: `window.registeruser`
- If undefined, the module hasn't loaded. In console, type: `window.authLoaded`
- If this doesn't exist, the module is still loading or failed to load

### Issue: Module not loading
**Possible Causes:**
1. **Firebase Connection**: Check if you can load Firebase CDN
   - In Console: `window.firebase` should exist
2. **File Path**: Make sure `auth.js` is in the same directory as `auth.html`
3. **CORS Issues**: If using from file://, some features won't work. Use a local server instead:
   ```bash
   python -m http.server 8000
   # Then open: http://localhost:8000/auth.html
   ```

### Issue: Firebase Auth Errors
If you see Firebase errors in the console:
- Check Firebase config in `auth.js` is correct
- Verify Firebase project settings match the config

### Issue: After signin, page doesn't redirect
**Check:**
1. Console should still show `[AUTH] Redirecting to admin_tag.html`
2. Make sure `admin_tag.html` exists in the same directory
3. If redirect fails silently, check:
   - Open console → Application tab
   - Check localStorage has entries for: `uid`, `userType`, `currentAdminEmail`

## Manual Test in Console

If the button doesn't work, you can manually test in the console:

```javascript
// 1. Check if signinuser exists
console.log(typeof window.signinuser); // Should be "function"

// 2. Manually set form values
// Use a configured admin account; set values manually if needed:
// document.getElementById('adminEmail').value = '[REDACTED_admin_email]';
// document.getElementById('adminPassword').value = '[REDACTED_password]';

// 3. Call signin manually
window.signinuser();

// 4. Check localStorage
console.log(localStorage.getItem('uid'));
console.log(localStorage.getItem('userType'));
console.log(localStorage.getItem('currentAdminEmail'));
```

## Expected Behavior

### Test Credentials
Use a configured admin account in Firebase Authentication; do not rely on hardcoded credentials.

### After Sign-In
1. LocalStorage is populated with:
   - `uid` = "test-admin-uid-" + timestamp
   - `userType` = "admin"
   - `currentAdminEmail` = "[REDACTED - configured admin]"
   - `idToken` = "test-token"

2. Page redirects to `admin_tag.html`

3. Admin dashboard loads and functions correctly

## still getting errors?

If you're still seeing issues, check:

1. **Browser Console (F12)**
   - Are there any error messages?
   - What do the `[AUTH]` logs show?

2. **Network Tab**
   - Did `auth.js` load successfully? 
   - Is it in the list of loaded resources?
   - Any red X icons indicating failed loads?

3. **Application Tab → LocalStorage**
   - After sign-in, should have:
     - uid
     - userType
     - currentAdminEmail

## Report Information

When reporting an issue, include:
1. Browser and version
2. Complete console output (copy all `[AUTH]` logs)
3. The exact error message you see
4. Steps to reproduce
5. Whether using `file://` or local server

## Location Update

- **Old coord:** 8.737056,78.015462
- **Updated (100 m toward 8.7368647,78.0160158):** 8.7367356,78.0163256
- **Map:** https://www.google.com/maps/search/?api=1&query=8.7367356,78.0163256

````