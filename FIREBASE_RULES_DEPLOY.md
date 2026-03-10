Overview

This file explains how to test and deploy the Realtime Database rules added in `database.rules.json`.

Prerequisites
- Install Firebase CLI: `npm install -g firebase-tools`
- Sign in: `firebase login`
- Select or set your project: `firebase use --add`

Test locally with emulator
1. Initialize emulators (first time):
   ```bash
   firebase init emulators
   ```
   Enable the Realtime Database emulator.

2. Start emulator:
   ```bash
   firebase emulators:start --only database
   ```

3. Use the Rules Simulator in the emulator UI or the CLI to test reads/writes under various `auth` states.

Deploy to a staging project
1. Create a separate Firebase project for staging.
2. Run:
   ```bash
   firebase use <staging-project-id>
   firebase deploy --only database
   ```
3. Verify the app flows (student read, admin write) against staging DB.

Safe production deploy
1. During low-traffic window, switch to production project:
   ```bash
   firebase use <production-project-id>
   firebase deploy --only database
   ```
2. Monitor console logs and app errors for `Permission denied` messages.
3. If an issue occurs, rollback to the previous rules file by re-deploying the saved previous rules JSON.

Notes & customization
- These rules assume you maintain a `users/{uid}/role` field with value `admin` for admin users. If you use custom claims, use `auth.token.<claim>` checks instead (e.g. `auth.token.admin === true`).
- If your admin account keys (e.g. emails) are stored differently, adapt the `admin` checks accordingly.

Example quick checks with the Rules Simulator
- Simulate an authenticated student with `auth.uid = '-Ol1tdhwr56zGbJX2g6v'` and try reading `attendance/sessionRecords/<token>/<that-uid>` — should be allowed.
- Simulate `auth.uid = '<some-admin-uid>'` and ensure admin flows are allowed.

If you want, I can:
- Create a `firebase` directory and add a Git-tracked copy of the previous rules for quick rollback.
- Generate a `CI/CD` snippet for automatic rule deployment with approvals.
