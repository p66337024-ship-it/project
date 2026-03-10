# Device Binding Unbind Options - Implementation Guide

## Step 1: Update HTML (developer_dashboard.html)

Find this section in developer_dashboard.html (around line 197):

```html
                            <button type="submit" class="btn btn-primary"><i class="fas fa-link"></i>Bind Device</button>
                        </form>
                    </div>

                    <div class="device-binding-section">
                        <h3>All Device Bindings</h3>
```

Replace it with:

```html
                            <button type="submit" class="btn btn-primary"><i class="fas fa-link"></i>Bind Device</button>
                        </form>
                    </div>

                    <div class="device-binding-section">
                        <h3>Unbind Device</h3>
                        <div class="unbind-options">
                            <div class="option-tab">
                                <h4>By Device ID</h4>
                                <form id="unbindDeviceForm">
                                    <div class="form-group">
                                        <label for="unbindDeviceId">Device ID:</label>
                                        <input type="text" id="unbindDeviceId" placeholder="Enter device ID to unbind" required>
                                    </div>
                                    <button type="submit" class="btn btn-danger"><i class="fas fa-unlink"></i>Unbind Device</button>
                                </form>
                            </div>
                            <div class="option-tab">
                                <h4>By Student Email</h4>
                                <form id="unbindStudentForm">
                                    <div class="form-group">
                                        <label for="unbindStudentEmail">Student Email:</label>
                                        <input type="email" id="unbindStudentEmail" placeholder="student@mtec.ac.in" required>
                                    </div>
                                    <button type="submit" class="btn btn-danger"><i class="fas fa-trash"></i>Unbind All Devices</button>
                                </form>
                            </div>
                        </div>
                    </div>

                    <div class="device-binding-section">
                        <h3>All Device Bindings</h3>
```

## Step 2: Update JavaScript Setup (developer_dashboard.js)

Find this line in setupEventListeners() function (around line 169):

```javascript
    // Device Binding form
    const bindDeviceForm = document.getElementById('bindDeviceForm');
    if (bindDeviceForm) bindDeviceForm.addEventListener('submit', handleBindDevice);
    const searchStudentBtn = document.getElementById('searchStudentBtn');
    if (searchStudentBtn) searchStudentBtn.addEventListener('click', searchStudent);
```

Add these lines after it:

```javascript
    // Device Unbind forms
    const unbindDeviceForm = document.getElementById('unbindDeviceForm');
    if (unbindDeviceForm) unbindDeviceForm.addEventListener('submit', unbindDeviceById);
    const unbindStudentForm = document.getElementById('unbindStudentForm');
    if (unbindStudentForm) unbindStudentForm.addEventListener('submit', unbindAllDevicesByStudent);
```

## Step 3: Add JavaScript Functions (developer_dashboard.js)

Copy the content from `unbind_functions_to_add.js` file and paste it in developer_dashboard.js 
**right before the "Logout Function"** section.

Or manually add these functions:

### Function 1: Unbind by Device ID
```javascript
async function unbindDeviceById(e) {
    e.preventDefault();
    const deviceId = document.getElementById('unbindDeviceId').value.trim();

    if (!deviceId) {
        showNotification('Please enter a device ID', 'warning');
        return;
    }

    if (!confirm(`Unbind device ${deviceId}?`)) return;

    try {
        const deviceBindingRef = ref(database, `deviceBinding/${deviceId}`);
        const snapshot = await get(deviceBindingRef);
        
        if (!snapshot.exists()) {
            showNotification(`Device ${deviceId} not found in bindings`, 'warning');
            return;
        }

        const bindingData = snapshot.val();
        await remove(deviceBindingRef);
        showNotification(`Device ${deviceId} unbound successfully`, 'success');
        document.getElementById('unbindDeviceForm').reset();
        loadAllDeviceBindings();
        logActivity('Device Unbound by ID', `Unbound device ${deviceId} from ${bindingData.studentEmail}`);
    } catch (err) {
        console.error('unbindDeviceById error:', err);
        showNotification('Error unbinding device: ' + err.message, 'error');
    }
}
```

### Function 2: Unbind All Devices for a Student
```javascript
async function unbindAllDevicesByStudent(e) {
    e.preventDefault();
    const studentEmail = document.getElementById('unbindStudentEmail').value.trim();

    if (!studentEmail) {
        showNotification('Please enter a student email', 'warning');
        return;
    }

    if (!confirm(`Unbind ALL devices for ${studentEmail}? This cannot be undone.`)) return;

    try {
        const deviceBindingRef = ref(database, 'deviceBinding');
        const snapshot = await get(deviceBindingRef);
        let unboundCount = 0;

        if (snapshot.exists()) {
            const promises = [];
            snapshot.forEach(child => {
                const binding = child.val();
                if (binding.studentEmail === studentEmail) {
                    promises.push(remove(ref(database, `deviceBinding/${child.key}`)));
                    unboundCount++;
                }
            });

            await Promise.all(promises);
        }

        if (unboundCount === 0) {
            showNotification(`No devices found for ${studentEmail}`, 'info');
        } else {
            showNotification(`Successfully unbound ${unboundCount} device(s) for ${studentEmail}`, 'success');
            document.getElementById('unbindStudentForm').reset();
            loadAllDeviceBindings();
            logActivity('Devices Unbound by Student', `Unbound ${unboundCount} device(s) from ${studentEmail}`);
        }
    } catch (err) {
        console.error('unbindAllDevicesByStudent error:', err);
        showNotification('Error unbinding devices: ' + err.message, 'error');
    }
}
```

## Step 4: Expose Functions (developer_dashboard.js)

Find this section at the end of developer_dashboard.js:

```javascript
window.searchStudent = searchStudent;
window.handleBindDevice = handleBindDevice;
window.loadAllDeviceBindings = loadAllDeviceBindings;
window.unbindDevice = unbindDevice;
```

Add these lines:

```javascript
window.unbindDeviceById = unbindDeviceById;
window.unbindAllDevicesByStudent = unbindAllDevicesByStudent;
```

## Step 5: Update CSS (developer_dashboard.css)

Add this CSS at the end of the file (in the Device Binding Styles section):

```css
.unbind-options {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 20px;
    margin-top: 15px;
}

.option-tab {
    padding: 15px;
    background: #F9FAFB;
    border: 1px solid #E5E7EB;
    border-radius: 6px;
}

.option-tab h4 {
    margin-bottom: 12px;
    color: #1F2937;
    font-size: 0.95rem;
}

.option-tab form {
    display: flex;
    flex-direction: column;
    gap: 10px;
}

@media (max-width: 768px) {
    .unbind-options {
        grid-template-columns: 1fr;
    }
}
```

## Summary of Unbind Options

✅ **Option 1: From Device List**
- Click "Unbind Device" button next to any binding
- Direct removal from the list

✅ **Option 2: By Device ID**
- Enter specific device ID
- Quick lookup and removal
- Shows confirmation dialog

✅ **Option 3: By Student Email**
- Enter student email
- Unbinds ALL devices for that student at once
- Strong confirmation required
- Shows count of devices unbound

All operations are logged in the activity log!
