Responsive QA Checklist — Attendance Management System

Purpose
- Manual checklist for responsive verification of `auth.html` (login/register) and related modals.

How to use
1. Open `auth.html` locally in Chrome/Edge/Firefox.
2. Press `F12` → Toggle device toolbar (`Ctrl+Shift+M`).
3. Use presets or enter custom sizes below.
4. For each size, run the checks and capture a screenshot if passing/failing.

Sizes to test
- 320x568 (narrow mobile)
- 375x812 (iPhone X/11/12 mini)
- 412x915 (Android common)
- 768x1024 (tablet portrait)
- 1024x1366 (large tablet / small laptop)
- 1366x768 (common laptop)
- 1920x1080 (desktop)

Checklist (per-size)
- Header visibility: page title and header controls fully visible on page load.
- No horizontal scrollbar: no unexpected horizontal scrolling.
- Form fit: inputs, labels, and buttons fully visible without overflow.
- Interactive controls: tabs, radio buttons, toggles work and show expected panels.
- Focus order: Tab through fields; visible focus ring and logical order.
- Touch targets: buttons/links ≥ 40px recommended.
- Text legibility: no truncated labels; line-height comfortable.
- Contrast quick-check: text readable against background.
- LocalStorage behavior: toggle Compact mode and reload — state persists.

Screenshot naming convention
- auth_mobile-375x812_before.png
- auth_mobile-375x812_after.png
- auth_tablet-768x1024.png
- auth_desktop-1366x768.png

Reporting
- For each failure, include: size, failing item (e.g., header clipped), repro steps, and attached screenshot.

Notes
- Compact mode can be toggled via the "Compact" button in the header (demo) and is persisted to `localStorage` key `ams_compact`.
- This checklist is for manual QA; consider adding automated visual regression tests if desired.
