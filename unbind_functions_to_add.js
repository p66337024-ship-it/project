// Add these functions to developer_dashboard.js after the unbindDevice function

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
        
        // Remove from deviceBinding (primary binding)
        await remove(deviceBindingRef);
        
        // IMPORTANT: Also remove from attendance/devices to completely clear the binding
        // This ensures the device can be freshly bound by the same or different student
        const attendanceDeviceRef = ref(database, `attendance/devices/${deviceId}`);
        await remove(attendanceDeviceRef);
        
        showNotification(`Device ${deviceId} unbound successfully`, 'success');
        document.getElementById('unbindDeviceForm').reset();
        loadAllDeviceBindings();
        logActivity('Device Unbound by ID', `Unbound device ${deviceId} from ${bindingData.studentEmail}`);
    } catch (err) {
        console.error('unbindDeviceById error:', err);
        showNotification('Error unbinding device: ' + err.message, 'error');
    }
}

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
                    const deviceId = child.key;
                    // Remove from deviceBinding (primary binding)
                    promises.push(remove(ref(database, `deviceBinding/${deviceId}`)));
                    // IMPORTANT: Also remove from attendance/devices to completely clear the binding
                    // This ensures the device can be freshly bound by the same or different student
                    promises.push(remove(ref(database, `attendance/devices/${deviceId}`)));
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
