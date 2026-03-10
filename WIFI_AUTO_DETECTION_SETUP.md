# WiFi Auto Detection Setup Guide

## Overview

The attendance system now uses **fully automatic WiFi IP detection** with NO manual fallbacks. The system will:
- ✅ Automatically detect your device's local IP via RTCPeerConnection
- ❌ NOT ask for manual IP entry
- ❌ NOT accept public IPs (only private/local IPs)
- ❌ NOT allow attendance if IP is not in the allowed list

## How It Works

### 1. **Automatic IP Detection** (4-second timeout)
The system uses WebRTC to extract your device's local IP address automatically:
- Detects IPv4 addresses (e.g., 192.168.1.100)
- Detects IPv6 addresses (filters out link-local addresses)
- **Fails hard** if no valid private IP is detected

### 2. **IP Validation**
Detected IP is checked against:
- **ALLOWED_WIFI_IPS**: Exact IP addresses (e.g., `192.168.1.3`)
- **ALLOWED_WIFI_SUBNETS**: Subnet prefixes (e.g., `192.168.1.` matches entire subnet)

### 3. **Attendance Only If:**
✓ Device is on campus WiFi  
✓ Local IP detected successfully  
✓ IP is in allowed list  

---

## Configuration: Adding Your Campus WiFi IPs

You **MUST** configure your actual campus WiFi IP addresses before students can mark attendance.

### Step 1: Find Your Campus WiFi IP Range

Ask your IT department for:
- The IP range of your campus WiFi network
- Example: `192.168.1.0/24` or `10.0.0.0/24`

### Step 2: Update `attendance-client.js`

Edit the line ~248 in `attendance-client.js`:

```javascript
// BEFORE (placeholder)
const ALLOWED_WIFI_IPS = [
  '192.168.1.3',
  '192.168.1.4',
  '2401:4900:8825:542a:d455:84f8:2ce0:3826'
];

const ALLOWED_WIFI_SUBNETS = [
  '192.168.1.',     // Allow entire 192.168.1.x subnet
];
```

### Option A: If you want to allow **entire subnet** (RECOMMENDED)

```javascript
const ALLOWED_WIFI_IPS = [
  // Specific server IPs (optional)
];

const ALLOWED_WIFI_SUBNETS = [
  '10.0.0.',        // Your campus WiFi subnet
  '192.168.10.',    // Or if it's in this range
];
```

**This allows any device on campus WiFi to mark attendance.**

---

### Option B: If you want to restrict to **specific IPs only**

```javascript
const ALLOWED_WIFI_IPS = [
  '10.0.0.50',
  '10.0.0.51',
  '10.0.0.52',
];

const ALLOWED_WIFI_SUBNETS = [];  // Empty - only allow exact IPs
```

**This restricts attendance to specific devices only.**

---

## Testing the Auto-Detection

### Test 1: Without Campus WiFi
1. Student connects to a **different WiFi** (e.g., home WiFi)
2. Open attendance page
3. Should see: **❌ ERROR: IP not in allowed list**

### Test 2: With Campus WiFi
1. Student connects to **campus WiFi**
2. Open attendance page
3. Should see: **✓ Device IP: 10.0.0.xxx** → then **✓ WiFi verified**

### Test 3: On Mobile Data
1. Student uses **mobile data** (no WiFi)
2. Open attendance page
3. Should see: **❌ ERROR: Detected IP is public (not on local network)**

---

## Error Messages & What They Mean

| Error | Cause | Solution |
|-------|-------|----------|
| ❌ IP detection failed | Device not on WiFi, WebRTC blocked | Check WiFi, disable VPN, allow WebRTC in browser |
| ❌ Detected IP is public | Device on mobile data or VPN | Disconnect VPN, connect to campus WiFi |
| ❌ IP not in allowed list | Campus WiFi IP not configured | Update ALLOWED_WIFI_IPS with correct campus IPs |

---

## Console Debugging

If students have issues, check the browser console for detailed logs:

1. Open Developer Tools: Press `F12` or `Ctrl+Shift+I`
2. Go to **Console** tab
3. Look for messages starting with `[attendance-client]`

Example successful flow:
```
[attendance-client] === AUTOMATIC WiFi VALIDATION START ===
[attendance-client] Step 1: Detecting device IP via RTCPeerConnection...
[attendance-client] Step 2: Device IP detected: 10.0.0.15
[attendance-client] Step 3: Confirmed - IP is private/local
[attendance-client] Step 4: Checking if IP is in allowed list...
[attendance-client] ✓ SUCCESS: WiFi validation passed!
```

---

## Advanced: IPv6 Support

If your campus uses IPv6, add IPv6 addresses to `ALLOWED_WIFI_IPS`:

```javascript
const ALLOWED_WIFI_IPS = [
  '2001:db8::1',           // IPv6 exact match
  '2001:db8:85a3::8a2e',  // Another IPv6
];

const ALLOWED_WIFI_SUBNETS = [
  '2001:db8:85a3:', // IPv6 subnet prefix
];
```

---

## Key Changes from Previous Version

| Previous | Current |
|----------|---------|
| Multiple fallback methods | Single RTCPeerConnection method (most reliable) |
| Manual IP prompt dialog | ❌ Removed - fully automatic |
| 2.5 second timeout | 4 second timeout (better reliability) |
| Could skip with manual entry | ✓ Cannot bypass - must use campus WiFi |

---

## Summary

- ✅ **Automatic**: Students just connect to WiFi and mark attendance
- ✅ **No prompts**: No dialogs or manual entry needed
- ✅ **Secure**: Only allows campus WiFi IPs
- ✅ **Reliable**: 4-second RTCPeerConnection detection
- ❌ **No fallbacks**: Fails hard if WiFi validation fails

**Next Step**: Configure your actual campus WiFi IPs in `attendance-client.js` (lines ~248-255).
