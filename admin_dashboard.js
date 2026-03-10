// Firebase imports
import { initializeApp } from 'https://www.gstatic.com/firebasejs/9.22.0/firebase-app.js';
import { getAuth, createUserWithEmailAndPassword, signOut } from 'https://www.gstatic.com/firebasejs/9.22.0/firebase-auth.js';
import { getDatabase, ref, set, get, push, update, remove, onValue, query, orderByChild, limitToLast } from 'https://www.gstatic.com/firebasejs/9.22.0/firebase-database.js';

// Firebase Configuration
const firebaseConfig = {
    apiKey: "AIzaSyA7CjJb3SpL6Lcf0KKil6vMcdDIrUvuZ60",
    authDomain: "the-final-8602e.firebaseapp.com",
    projectId: "the-final-8602e",
    storageBucket: "the-final-8602e.firebasestorage.app",
    messagingSenderId: "219785573543",
    appId: "1:219785573543:web:30d21a7fbdfe6eec025782"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const database = getDatabase(app);

// Global variables
let currentOTP = null;
let otpTimer = null;
let currentUser = null;
let studentsData = [];
let attendanceData = [];
let charts = {};
let studentsListener = null; // For real-time sync
let adminSettingsListener = null; // For real-time admin settings sync

// Utility function for consistent date formatting
function getLocalDateString(date = new Date()) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

// Cleanup function for real-time listeners
function cleanupRealtimeListeners() {
    if (studentsListener) {
        studentsListener(); // This is the unsubscribe function from onValue
        studentsListener = null;
        console.log('[SYNC CLEANUP] Students listener stopped');
    }
    if (adminSettingsListener) {
        adminSettingsListener();
        adminSettingsListener = null;
        console.log('[SYNC CLEANUP] Admin settings listener stopped');
    }
}

// Helpers for normalization
function normalizeDept(d) {
    return (d || '').toString().trim().toUpperCase().replace(/\s+/g, ' ');
}

function normalizeYear(y) {
    return (y || '').toString().trim().toUpperCase().replace(/\s+/g, ' ');
}

// No backend API calls: interact directly with Firebase Realtime Database.

// DOM Content Loaded
document.addEventListener('DOMContentLoaded', function() {
    initializeAdminDashboard();
    setupEventListeners();
    loadDashboardData();
    checkAdminAuth();
});

// --- welcome message helper ------------------------------------------------
function maybeShowWelcome() {
    const key = 'seenWelcome_' + (localStorage.getItem('userType') || '');
    if (!localStorage.getItem(key)) {
        const modal = document.getElementById('welcomeModal');
        if (modal) modal.style.display = 'block';
    }
}

// Initialize Admin Dashboard
function initializeAdminDashboard() {
    // Get the actual logged-in admin email from localStorage
    let adminEmail = localStorage.getItem('currentAdminEmail');

    if (!adminEmail) {
        // No hardcoded test admin; if not authenticated, leave and instruct user to sign in.
        console.warn('[INIT] No admin email found in localStorage; please sign in via auth.html');
        return;
    }

    console.log('[INIT] Initializing dashboard for admin:', adminEmail);

    currentUser = { email: adminEmail, uid: localStorage.getItem('uid') || '' };
    localStorage.setItem('currentAdminEmail', adminEmail);

    loadAdminProfile();
    // Ensure localStorage.userType reflects the DB role for this admin (avoid stale/developer flag)
    getCurrentAdminInfo().then(info => {
        try {
            if (info && info.role === 'developer') {
                localStorage.setItem('userType', 'developer');
            } else {
                // ensure normal admin users are not accidentally treated as developer
                if (localStorage.getItem('userType') !== 'developer') {
                    localStorage.setItem('userType', 'admin');
                }
            }
            console.log('[INIT] Resolved userType from DB:', localStorage.getItem('userType'));
        } catch(e) {
            console.warn('[INIT] Could not normalize userType from admin info', e);
        }
    }).catch(err => console.warn('[INIT] getCurrentAdminInfo failed:', err));
    initializeCharts();
    loadDashboardData();
    // load students early so department/year filters (including cleanup ones) populate
    loadStudentsData();

    // Hide Add Admin button for non-superadmins
    isSuperAdmin().then(isSuper => {
        const btn = document.getElementById('addAdminTypeBtn');
        if (btn) {
            btn.style.display = isSuper ? 'inline-block' : 'none';
        }
    });

    // Set default date to today
    const today = new Date();
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const attendanceDateEl = document.getElementById('attendanceDate');
    if (attendanceDateEl) {
        attendanceDateEl.value = todayStr;
        
        // Set initial active button to "Working Day" by default
        const markWorkingDayBtn = document.getElementById('markWorkingDayBtn');
        if (markWorkingDayBtn) markWorkingDayBtn.classList.add('active');
        
        updateHolidayUI();
    }
}

// Permission helpers
function isSuperAdmin() {
    // Check if current user is a developer (developers have superadmin permissions)
    const userType = localStorage.getItem('userType');
    if (userType === 'developer') {
        return Promise.resolve(true);
    }

    // Check if admin has superadmin role in database
    const adminEmail = currentUser && currentUser.email;
    if (!adminEmail) return Promise.resolve(false);
    const adminRef = ref(database, 'admins/' + adminEmail.replace(/\./g, '_'));
    return get(adminRef).then((snapshot) => {
        if (!snapshot.exists()) return false;
        const data = snapshot.val();
        // treat both 'superadmin' and 'developer' roles as super
        return data.role === 'superadmin' || data.role === 'developer';
    }).catch(() => false);
}

// Get current admin's information including department and year
function getCurrentAdminInfo() {
    const adminEmail = currentUser && currentUser.email;
    if (!adminEmail) return Promise.resolve(null);
    const adminRef = ref(database, 'admins/' + adminEmail.replace(/\./g, '_'));
    return get(adminRef).then((snapshot) => {
        if (!snapshot.exists()) return null;
        return snapshot.val();
    }).catch(() => null);
}

// Setup Event Listeners
function setupEventListeners() {
    // Sidebar navigation
    document.querySelectorAll('.menu-item').forEach(item => {
        item.addEventListener('click', () => switchPage(item.dataset.page));
    });

    // Sidebar toggle
    document.getElementById('sidebarToggle').addEventListener('click', toggleSidebar);

    // Header buttons
    const generateOtpBtn = document.getElementById('generateOtpBtn');
    if (generateOtpBtn) generateOtpBtn.addEventListener('click', generateOTP);
    
    const addUserBtn = document.getElementById('addUserBtn');
    if (addUserBtn) addUserBtn.addEventListener('click', openAddUserModal);
    
    const profileBtn = document.getElementById('profileBtn');
    if (profileBtn) profileBtn.addEventListener('click', openProfileModal);

    // OD Sidebar toggle
    const toggleODSidebarBtn = document.getElementById('toggleODSidebarBtn');
    if (toggleODSidebarBtn) toggleODSidebarBtn.addEventListener('click', toggleODSidebar);

    // OD Sidebar controls
    const closeODSidebarBtn = document.getElementById('closeODSidebarBtn');
    if (closeODSidebarBtn) closeODSidebarBtn.addEventListener('click', closeODSidebar);

    const odSidebarDate = document.getElementById('odSidebarDate');
    if (odSidebarDate) odSidebarDate.addEventListener('change', loadODSidebarData);

    const refreshODSidebarBtn = document.getElementById('refreshODSidebarBtn');
    if (refreshODSidebarBtn) refreshODSidebarBtn.addEventListener('click', loadODSidebarData);

    // Modal close buttons
    document.querySelectorAll('.close').forEach(closeBtn => {
        closeBtn.addEventListener('click', (e) => {
            // if user is closing the welcome modal using the X, mark it seen
            if (closeBtn.closest('#welcomeModal')) {
                const key = 'seenWelcome_' + (localStorage.getItem('userType') || '');
                localStorage.setItem(key, '1');
            }
            closeModal();
        });
    });

    // Welcome modal "Got it" button
    const welcomeCloseBtn = document.getElementById('welcomeModalCloseBtn');
    if (welcomeCloseBtn) {
        welcomeCloseBtn.addEventListener('click', () => {
            const key = 'seenWelcome_' + (localStorage.getItem('userType') || '');
            localStorage.setItem(key, '1');
            closeModal();
        });
    }

    // show welcome if required
    maybeShowWelcome();

    // User type selection
    const addStudentTypeBtn = document.getElementById('addStudentTypeBtn');
    if (addStudentTypeBtn) addStudentTypeBtn.addEventListener('click', () => openAddStudentModal());
    
    const addAdminTypeBtn = document.getElementById('addAdminTypeBtn');
    if (addAdminTypeBtn) addAdminTypeBtn.addEventListener('click', () => openAddAdminModal());

    // Form submissions
    const addStudentForm = document.getElementById('addStudentForm');
    if (addStudentForm) addStudentForm.addEventListener('submit', addStudent);
    
    const addAdminForm = document.getElementById('addAdminForm');
    if (addAdminForm) addAdminForm.addEventListener('submit', addAdmin);
    
    const profileForm = document.getElementById('profileForm');
    if (profileForm) profileForm.addEventListener('submit', updateProfile);
    
    const editStudentForm = document.getElementById('editStudentForm');
    if (editStudentForm) editStudentForm.addEventListener('submit', saveEditStudent);
    
    // OTP Settings form submission
    const otpSettingsForm = document.getElementById('otpSettingsForm');
    if (otpSettingsForm) {
        otpSettingsForm.addEventListener('submit', (e) => {
            e.preventDefault();
            saveOTPSettings();
        });
    }

    // Bind Device modal opener
    const openBindBtn = document.getElementById('openBindDeviceBtn');
    if (openBindBtn) openBindBtn.addEventListener('click', () => {
        openBindDeviceModal();
    });

    // Bind Device form
    const bindDeviceForm = document.getElementById('bindDeviceForm');
    if (bindDeviceForm) bindDeviceForm.addEventListener('submit', saveBindDevice);

    // Auto-uppercase and sanitization for student fields (improves UX)
    const uc = (el) => {
        if(!el) return;
        el.addEventListener('input', (e) => {
            const pos = e.target.selectionStart;
            e.target.value = e.target.value.toUpperCase();
            try { e.target.setSelectionRange(pos, pos); } catch(_){}
        });
    };
    const digitsOnly = (el, maxLen) => {
        if(!el) return;
        el.addEventListener('input', (e) => {
            const pos = e.target.selectionStart;
            const cleaned = e.target.value.replace(/\D+/g, '');
            e.target.value = typeof maxLen === 'number' ? cleaned.slice(0, maxLen) : cleaned;
            try { e.target.setSelectionRange(pos, pos); } catch(_){}
        });
    };

    uc(document.getElementById('studentName'));
    uc(document.getElementById('studentDepartment'));
    uc(document.getElementById('studentRollNo'));
    uc(document.getElementById('editStudentName'));
    uc(document.getElementById('editStudentDepartment'));
    uc(document.getElementById('editStudentRollNo'));
    // Phone should be digits only and limited to 10
    digitsOnly(document.getElementById('studentPhone'), 10);
    digitsOnly(document.getElementById('editStudentPhone'), 10);

    // Search and filters
    const searchStudentsEl = document.getElementById('searchStudents');
    if (searchStudentsEl) searchStudentsEl.addEventListener('input', filterStudents);
    
    const departmentFilterEl = document.getElementById('departmentFilter');
    if (departmentFilterEl) {
        departmentFilterEl.addEventListener('change', function() {
            filterStudents();
            updateAttendanceAnalytics();
        });
    }
    // Year filter
    const yearFilterEl = document.getElementById('yearFilter');
    if (yearFilterEl) {
        yearFilterEl.addEventListener('change', function() {
            filterStudents();
            updateAttendanceAnalytics();
        });
    }

    // Attendance date element and default value
    const attendanceDateEl = document.getElementById('attendanceDate');
    if (attendanceDateEl) {
        // default to today so user doesn't forget
        const today = new Date();
        const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
        attendanceDateEl.value = todayStr;

        attendanceDateEl.addEventListener('change', () => {
            loadAttendanceData();
            updateHolidayUI();
        });

        // call initially so UI reflects today's state
        updateHolidayUI();
    }
    
    // Holiday/Working Day selection buttons (also attached inline onclick as backup)
    const markHolidayBtn = document.getElementById('markHolidayBtn');
    if (markHolidayBtn) markHolidayBtn.addEventListener('click', () => markAsHoliday());
    
    const markWorkingDayBtn = document.getElementById('markWorkingDayBtn');
    if (markWorkingDayBtn) markWorkingDayBtn.addEventListener('click', () => markAsWorkingDay());

    // Settings Holiday/Working Day selection buttons
    const settingsMarkHolidayBtn = document.getElementById('settingsMarkHolidayBtn');
    if (settingsMarkHolidayBtn) settingsMarkHolidayBtn.addEventListener('click', () => settingsMarkAsHoliday());
    
    const settingsMarkWorkingDayBtn = document.getElementById('settingsMarkWorkingDayBtn');
    if (settingsMarkWorkingDayBtn) settingsMarkWorkingDayBtn.addEventListener('click', () => settingsMarkAsWorkingDay());

    // Settings holiday date change
    const settingsHolidayDate = document.getElementById('settingsHolidayDate');
    if (settingsHolidayDate) {
        // Set default to today
        const today = new Date();
        const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
        settingsHolidayDate.value = todayStr;
        updateSettingsHolidayUI();
        
        settingsHolidayDate.addEventListener('change', () => {
            updateSettingsHolidayUI();
        });
    }


    // Export buttons
    const exportStudentsBtn = document.getElementById('exportStudentsBtn');
    if (exportStudentsBtn) exportStudentsBtn.addEventListener('click', exportStudents);
    
    const exportAttendanceBtn = document.getElementById('exportAttendanceBtn');
    if (exportAttendanceBtn) exportAttendanceBtn.addEventListener('click', exportAttendance);

    // Bulk year update
    const bulkYearBtn = document.getElementById('bulkYearUpdateBtn');
    if (bulkYearBtn) bulkYearBtn.addEventListener('click', bulkUpdateStudentYears);

    // Reset attendance statistics
    const resetAttendanceBtn = document.getElementById('resetAttendanceBtn');
    if (resetAttendanceBtn) resetAttendanceBtn.addEventListener('click', confirmResetAttendance);

    // Regenerate OTP
    const regenerateOtpBtn = document.getElementById('regenerateOtpBtn');
    if (regenerateOtpBtn) regenerateOtpBtn.addEventListener('click', generateOTP);

    // Edit Attendance Form
    const editAttendanceForm = document.getElementById('editAttendanceForm');
    if (editAttendanceForm) {
        editAttendanceForm.addEventListener('submit', saveAttendanceEdit);
    }

    // Close notification
    const closeNotificationEl = document.getElementById('closeNotification');
    if (closeNotificationEl) closeNotificationEl.addEventListener('click', closeNotification);

    // Initialize analytics
    initializeAnalytics();

    // Click outside modal to close
    window.addEventListener('click', (e) => {
        if (e.target.classList.contains('modal')) {
            closeModal();
        }
    });

    // Close OD sidebar on Escape key
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            closeODSidebar();
        }
    });

    // trigger scheduled purge check once dashboard is ready
    maybeRunScheduledPurge();
    // also refresh filters after students load (async)
    loadStudentsData();
    setupAdminSettingsSync();
}

function setupAdminSettingsSync() {
    // Set up real-time listener for admin settings
    if (adminSettingsListener) return; // Already set up

    console.log('[ADMIN SETTINGS SYNC] Setting up real-time listener for admin settings');

    const settingsRef = ref(database, 'adminSettings');
    adminSettingsListener = onValue(settingsRef, (snapshot) => {
        try {
            if (snapshot.exists()) {
                const settings = snapshot.val();
                localStorage.setItem('adminSettings', JSON.stringify(settings));
                localStorage.setItem('otpLength', settings.otpLength?.toString() || '6');
                localStorage.setItem('otpValidity', settings.otpValidity?.toString() || '3');
                console.log('[ADMIN SETTINGS SYNC] Updated localStorage with new settings:', settings);
            } else {
                // Clear if no settings
                localStorage.removeItem('adminSettings');
                localStorage.setItem('otpLength', '6');
                localStorage.setItem('otpValidity', '3');
                console.log('[ADMIN SETTINGS SYNC] Cleared admin settings');
            }
        } catch (error) {
            console.error('[ADMIN SETTINGS SYNC] Error in listener:', error);
        }
    }, (error) => {
        console.error('[ADMIN SETTINGS SYNC] Listener error:', error);
    });
}

// Check Admin Authentication
function checkAdminAuth() {
    // TEMPORARY: Disabled for testing
    // const userType = localStorage.getItem('userType');
    // const uid = localStorage.getItem('uid');

    // if (userType !== 'admin' || !uid) {
    //     window.location.href = 'auth.html';
    //     return;
    // }

    // // Get admin email from Firebase Auth
    // firebase.auth().onAuthStateChanged((user) => {
    //     if (user) {
    //         currentUser = { email: user.email, uid: user.uid };
    //         localStorage.setItem('currentAdminEmail', user.email);
    //     } else {
    //         logout();
    //     }
    // });
}

// Navigation Functions
function switchPage(pageName) {
    // Update active menu item
    document.querySelectorAll('.menu-item').forEach(item => {
        item.classList.remove('active');
    });
    document.querySelector(`[data-page="${pageName}"]`).classList.add('active');

    // Update page title
    const pageTitles = {
        dashboard: 'Dashboard',
        students: 'Student Management',
        attendance: 'Attendance Management',
        odStudents: 'OD Students Management',
        reports: 'Reports & Analytics',
        settings: 'System Settings',
        deviceBindings: 'Device Bindings'
    };
    document.getElementById('pageTitle').textContent = pageTitles[pageName];

    // Show/hide pages
    document.querySelectorAll('.page').forEach(page => {
        page.classList.remove('active');
    });
    document.getElementById(pageName + 'Page').classList.add('active');

    // Load page-specific data
    switch(pageName) {
        case 'students':
            loadStudentsData();
            break;
        case 'attendance':
            loadAttendanceData();
            break;
        case 'odStudents':
            loadODStudentsData();
            break;
        case 'deviceBindings':
            loadDeviceBindings();
            break;
        case 'dashboard':
            loadDashboardData();
            break;
    }
}

function toggleSidebar() {
    const sidebar = document.getElementById('sidebar');
    const mainContent = document.querySelector('.main-content');

    sidebar.classList.toggle('collapsed');
    mainContent.classList.toggle('expanded');
}

// OTP Functions
async function generateOTP() {
    // Require authenticated admin
    const fbUser = auth.currentUser;
    if (!fbUser) {
        showNotification('Please sign in to generate an OTP', 'error');
        return;
    }

    // Ensure currentUser reflects the authenticated Firebase user
    currentUser = { email: fbUser.email, uid: fbUser.uid };
    localStorage.setItem('currentAdminEmail', fbUser.email);
    localStorage.setItem('uid', fbUser.uid);

    // Verify admin role in DB
    const adminInfo = await getCurrentAdminInfo();
    if (!adminInfo || (adminInfo.role !== 'admin' && adminInfo.role !== 'superadmin' && adminInfo.role !== 'developer')) {
        showNotification('Insufficient permissions to generate OTP', 'error');
        return;
    }

    // Load latest settings from Firebase first
    try {
        const settingsRef = ref(database, 'adminSettings');
        const settingsSnap = await get(settingsRef);
        if (settingsSnap.exists()) {
            const settings = settingsSnap.val();
            localStorage.setItem('adminSettings', JSON.stringify(settings));
            localStorage.setItem('otpLength', settings.otpLength?.toString() || '6');
            localStorage.setItem('otpValidity', settings.otpValidity?.toString() || '3');
        }
    } catch (err) {
        console.warn('[ADMIN] Error loading OTP settings from Firebase:', err);
    }

    // Get OTP settings (now from updated localStorage)
    const otpLength = parseInt(localStorage.getItem('otpLength') || '6');
    const validityMinutes = parseInt(localStorage.getItem('otpValidity') || '3');

    // Validate settings
    if (otpLength < 4 || otpLength > 8) {
        showNotification('Invalid OTP length. Must be 4-8 digits.', 'error');
        return;
    }
    if (validityMinutes < 1 || validityMinutes > 60) {
        showNotification('Invalid OTP validity. Must be 1-60 minutes.', 'error');
        return;
    }

    // Generate random OTP
    let otp = '';
    for (let i = 0; i < otpLength; i++) {
        otp += Math.floor(Math.random() * 10);
    }

    currentOTP = otp;

    // Store OTP in localStorage for student validation
    localStorage.setItem('currentOTP', otp);
    localStorage.setItem('otpTimestamp', Date.now().toString());
    localStorage.setItem('otpAttempts', '0');

    // Store in Firebase for persistence
    const otpRef = ref(database, 'currentOTP');
    set(otpRef, {
        code: otp,
        timestamp: Date.now(),
        validityMinutes: validityMinutes,
        otpLength: otpLength,
        generatedBy: currentUser.email
    });

    // Update UI
    document.getElementById('generatedOtp').textContent = otp;
    document.getElementById('otpModal').style.display = 'block';

    // Start countdown timer
    startOTPTimer(validityMinutes);

    // Log activity
    logActivity('OTP Generated', `New ${otpLength}-digit OTP generated for attendance`);

    showNotification('OTP generated successfully!', 'success');
}

function startOTPTimer(minutes) {
    let timeLeft = minutes * 60; // Convert to seconds

    if (otpTimer) clearInterval(otpTimer);

    otpTimer = setInterval(() => {
        const minutesLeft = Math.floor(timeLeft / 60);
        const secondsLeft = timeLeft % 60;

        document.getElementById('otpTimer').textContent =
            `${minutesLeft}:${secondsLeft.toString().padStart(2, '0')}`;

        timeLeft--;

        if (timeLeft < 0) {
            clearInterval(otpTimer);
            document.getElementById('otpTimer').textContent = 'Expired';
            currentOTP = null;
            localStorage.removeItem('currentOTP');
            localStorage.removeItem('otpTimestamp');
            showNotification('OTP has expired', 'warning');
        }
    }, 1000);
}

// Modal Functions
function openAddUserModal() {
    document.getElementById('addUserModal').style.display = 'block';
}

// Make functions globally available
window.openAddUserModal = openAddUserModal;
window.openAddStudentModal = openAddStudentModal;
window.openAddAdminModal = openAddAdminModal;
window.openProfileModal = openProfileModal;
window.openEditStudentModal = openEditStudentModal;
window.closeModal = closeModal;
window.closeAddStudentModal = closeAddStudentModal;
window.closeAddAdminModal = closeAddAdminModal;
window.closeEditStudentModal = closeEditStudentModal;
window.editStudent = editStudent;
window.logout = logout;
window.generateStudentReport = generateStudentReport;
window.generateAttendanceReport = generateAttendanceReport;
window.generateAnalyticsReport = generateAnalyticsReport;
window.saveOTPSettings = saveOTPSettings;
window.backupData = backupData;
window.clearOldData = clearOldData;
// Expose reset function to global scope so settings button can call it
window.resetAttendanceCounts = resetAttendanceCounts;

function openAddStudentModal() {
    document.getElementById('addUserModal').style.display = 'none';
    document.getElementById('addStudentModal').style.display = 'block';
}

function openAddAdminModal() {
    // Only allow superadmins to open the Add Admin modal
    isSuperAdmin().then(isSuper => {
        if (!isSuper) {
            showNotification('You do not have permission to add admins', 'error');
            return;
        }
        document.getElementById('addUserModal').style.display = 'none';
        document.getElementById('addAdminModal').style.display = 'block';
    });
}

function openProfileModal() {
    loadAdminProfile();
    document.getElementById('profileModal').style.display = 'block';
}

function closeModal() {
    document.querySelectorAll('.modal').forEach(modal => {
        modal.style.display = 'none';
    });
}

function closeAddStudentModal() {
    document.getElementById('addStudentModal').style.display = 'none';
    document.getElementById('addStudentForm').reset();
}

function closeAddAdminModal() {
    document.getElementById('addAdminModal').style.display = 'none';
    document.getElementById('addAdminForm').reset();
}

function openEditStudentModal(studentId) {
    // Find the student in the data
    const student = studentsData.find(s => s.id === studentId);
    if (!student) {
        showNotification('Student not found', 'error');
        return;
    }

    // Populate form with student data
    document.getElementById('editStudentId').value = student.id;
    document.getElementById('editStudentName').value = student.name || '';
    document.getElementById('editStudentRollNo').value = student.rollNo || '';
    document.getElementById('editStudentRegNo').value = student.registerNo || student.regNo || '';
    document.getElementById('editStudentEmail').value = student.email || '';
    document.getElementById('editStudentDepartment').value = student.department || '';
    document.getElementById('editStudentYear').value = student.year || '';
    document.getElementById('editStudentPhone').value = student.phone || '';
    document.getElementById('editStudentDob').value = student.dateOfBirth || student.dob || '';
    document.getElementById('editStudentBloodGroup').value = student.bloodGroup || '';

    // Show modal
    document.getElementById('editStudentModal').style.display = 'block';
}

function closeEditStudentModal() {
    document.getElementById('editStudentModal').style.display = 'none';
    document.getElementById('editStudentForm').reset();
}

// Student Management Functions
async function addStudent(e) {
    e.preventDefault();

    const studentData = {
        name: document.getElementById('studentName').value.trim(),
        rollNo: document.getElementById('studentRollNo').value.trim(),
        registerNo: document.getElementById('studentRegNo').value.trim(),
        email: document.getElementById('studentEmail').value.trim(),
        department: document.getElementById('studentDepartment').value.trim(),
        year: document.getElementById('studentYear').value.trim(),
        phone: document.getElementById('studentPhone').value.trim(),
        dateOfBirth: document.getElementById('studentDob').value,
        bloodGroup: document.getElementById('studentBloodGroup').value.trim(),
        createdBy: currentUser.email
    };

    // Normalize certain fields
    studentData.name = (studentData.name || '').toUpperCase();
    studentData.department = (studentData.department || '').toUpperCase();
    studentData.rollNo = (studentData.rollNo || '').toUpperCase();
    // Keep only digits in phone
    studentData.phone = (studentData.phone || '').replace(/\D+/g, '');

    // Validate required fields
    if (!studentData.name || !studentData.rollNo || !studentData.registerNo ||
        !studentData.email || !studentData.department || !studentData.year) {
        showNotification('Please fill in all required fields', 'error');
        return;
    }

    // Validate roll number length (should be exactly 9 characters)
    if (studentData.rollNo.length !== 9) {
        showNotification('Roll number must be exactly 9 characters', 'error');
        return;
    }

    // Validate phone length if provided
    if (studentData.phone && studentData.phone.length !== 10) {
        showNotification('Mobile number must be 10 digits', 'error');
        return;
    }

    // Check if regular admin is trying to add student outside their department/year
    const userType = localStorage.getItem('userType');
    if (userType !== 'developer') {
        const adminInfo = await getCurrentAdminInfo();
        if (adminInfo && adminInfo.department && adminInfo.year) {
            if (studentData.department !== adminInfo.department || studentData.year !== adminInfo.year) {
                showNotification(`You can only add students for your assigned department (${adminInfo.department}) and year (${adminInfo.year})`, 'error');
                return;
            }
        }
    }

    // Disable submit button to prevent duplicate submissions
    const submitBtn = document.querySelector('#addStudentForm button[type="submit"]');
    const originalText = submitBtn?.textContent;
    if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Adding...';
    }

    // Write student record to Firebase Realtime Database
    try {
        const studentsRef = ref(database, 'students');
        // use push to generate unique key
        const newRef = push(studentsRef);
        const id = newRef.key;
        const studentRecord = { id, ...studentData, status: 'active', createdAt: new Date().toISOString() };
        await set(newRef, studentRecord);
        showNotification('Student added successfully!', 'success');
        closeAddStudentModal();
        loadStudentsData();
        logActivity('Student Added', `Added student: ${studentData.name} (${studentData.rollNo})`);
    } catch (error) {
        console.error('Error adding student:', error);
        showNotification('Error adding student: ' + (error.message || 'Failed to add'), 'error');
    } finally {
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = originalText;
        }
    }
}

async function addAdmin(e) {
    e.preventDefault();

    // Permission check: only superadmins can add admins
    const allowed = await isSuperAdmin();
    if (!allowed) {
        showNotification('You do not have permission to add admins', 'error');
        return;
    }

    const adminData = {
        email: document.getElementById('adminEmail').value.trim(),
        password: document.getElementById('adminPassword').value,
        department: document.getElementById('adminDepartment').value.trim().toUpperCase(),
        year: document.getElementById('adminYear').value.trim(),
        adminCode: document.getElementById('adminCode').value.trim(),
        createdAt: new Date().toISOString(),
        createdBy: currentUser.email
    };

    // Validate required fields
    if (!adminData.email || !adminData.password || !adminData.department || !adminData.year) {
        showNotification('Please fill in all required fields', 'error');
        return;
    }

    // Validate admin code (should be 321)
    if (adminData.adminCode !== '321') {
        showNotification('Invalid admin code', 'error');
        return;
    }

    // Check if admin already exists
    const adminRef = ref(database, 'admins/' + adminData.email.replace(/\./g, '_'));
    get(adminRef).then((snapshot) => {
        if (snapshot.exists()) {
            showNotification('Admin with this email already exists', 'error');
            return;
        }

        // Create Firebase Auth user
        createUserWithEmailAndPassword(auth, adminData.email, adminData.password)
            .then((userCredential) => {
                // Add admin to database
                set(adminRef, {
                    email: adminData.email,
                    uid: userCredential.user.uid,
                    department: adminData.department,
                    year: adminData.year,
                    createdAt: adminData.createdAt,
                    createdBy: adminData.createdBy
                })
                .then(() => {
                    showNotification('Admin added successfully!', 'success');
                    closeAddAdminModal();
                    logActivity('Admin Added', `Added admin: ${adminData.email} (${adminData.department} - ${adminData.year})`);
                })
                .catch((error) => {
                    showNotification('Error adding admin: ' + error.message, 'error');
                });
            })
            .catch((error) => {
                showNotification('Error creating admin account: ' + error.message, 'error');
            });
    });
}

async function loadStudentsData() {
    // If listener already exists, don't set up another one
    if (studentsListener) {
        console.log('[STUDENTS SYNC] Listener already active, skipping setup');
        return;
    }

    console.log('[STUDENTS SYNC] Setting up real-time listener for students data');

    // Read students from Firebase Realtime Database with real-time sync
    const studentsRef = ref(database, 'students');

    studentsListener = onValue(studentsRef, async (snap) => {
        try {
            const data = snap.val() || {};
            // Ensure each student object has an `id` property. Some imported/legacy
            // records may not include an `id`, so fall back to the database key.
            let students = Object.entries(data || {}).map(([key, val]) => ({ id: val.id || key, ...val }));
            console.log('[STUDENTS SYNC] Real-time update received:', students.length, 'students');

            // Filter students by admin's department and year (unless admin is developer/superadmin)
            const adminInfo = await getCurrentAdminInfo();
            const userType = localStorage.getItem('userType');

            console.log('[STUDENT FILTER] User type:', userType);
            console.log('[STUDENT FILTER] Admin info:', adminInfo);
            console.log('[STUDENT FILTER] Students before filter:', students.length);

            if (userType !== 'developer') {
                // Regular admin - if adminInfo has department & year, filter accordingly.
                // If adminInfo missing department/year, do NOT show all students — show none.
                if (adminInfo && adminInfo.department && adminInfo.year) {
                    const aDept = normalizeDept(adminInfo.department);
                    const aYear = normalizeYear(adminInfo.year);
                    students = students.filter(s =>
                        normalizeDept(s.department) === aDept && normalizeYear(s.year) === aYear
                    );
                    console.log('[STUDENT FILTER] Students after filter:', students.length);
                    console.log('[STUDENT FILTER] Filtered students:', students);
                } else {
                    // Admin has no assigned department/year — treat as no-access to students
                    console.warn('[STUDENT FILTER] Admin has no department/year assigned; returning 0 students');
                    students = [];
                }
            }

            studentsData = students;

            if (!studentsData || studentsData.length === 0) {
                const tableBody = document.getElementById('studentsTableBody');
                if (tableBody) {
                    tableBody.innerHTML = '<tr><td colspan="7" class="no-data">No students found</td></tr>';
                }
                updateStudentFilters([]);
                return;
            }

            renderStudentsTable(studentsData);
            updateStudentFilters(studentsData);
            updateDashboardStats();
        } catch (error) {
            console.error('[STUDENTS SYNC] Error in real-time listener:', error);
            const tableBody = document.getElementById('studentsTableBody');
            if (tableBody) {
                tableBody.innerHTML = '<tr><td colspan="7" class="error-message">Error loading students: ' + (error.message || 'Failed to load') + '</td></tr>';
            }
        }
    }, (error) => {
        console.error('[STUDENTS SYNC] Listener error:', error);
    });
}

function renderStudentsTable(students) {
    const tableBody = document.getElementById('studentsTableBody');

    if (students.length === 0) {
        tableBody.innerHTML = '<tr><td colspan="8" class="no-data">No students found</td></tr>';
        return;
    }

    tableBody.innerHTML = students.map(student => `
        <tr data-student-id="${student.id}">
            <td data-label="Name">${student.name}</td>
            <td data-label="Roll No">${student.rollNo}</td>
            <td data-label="Department">${student.department}</td>
            <td data-label="Year">${student.year}</td>
            <td data-label="Email">${student.email}</td>
            <td data-label="Blood Group">${student.bloodGroup || '-'}</td>
            <td data-label="Status"><span class="status-${student.status}">${student.status}</span></td>
            <td data-label="Actions">
                <button class="btn-view" title="View Details" onclick="viewStudentDetails('${student.id}')">
                    <i class="fas fa-eye"></i>
                </button>
                <button class="btn-edit" title="Edit Student" aria-label="Edit ${student.name}" onclick="editStudent('${student.id}')">
                    <i class="fas fa-edit"></i>
                </button>
                <button class="btn-delete" title="Delete Student" aria-label="Delete ${student.name}" onclick="deleteStudent('${student.id}', '${student.name}')">
                    <i class="fas fa-trash"></i>
                </button>
            </td>
        </tr>
    `).join('');
}

function updateStudentFilters(students) {
    const userType = localStorage.getItem('userType');
    const deptFilter = document.getElementById('departmentFilter');
    const yearFilter = document.getElementById('yearFilter');

    // Hide filters for regular admins (they only see their own students)
    if (userType !== 'developer' && deptFilter && yearFilter) {
        deptFilter.style.display = 'none';
        yearFilter.style.display = 'none';
        // still populate cleanup filters below using filtered student list
    } else {
        // Show filters for developers
        if (deptFilter) deptFilter.style.display = 'block';
        if (yearFilter) yearFilter.style.display = 'block';
    }

    const departments = [...new Set(students.map(s => s.department))].filter(Boolean);
    const years = [...new Set(students.map(s => s.year))].filter(Boolean);

    if (deptFilter) {
        deptFilter.innerHTML = '<option value="">All Departments</option>' +
            departments.map(dept => `<option value="${dept}">${dept}</option>`).join('');
    }

    if (yearFilter) {
        yearFilter.innerHTML = '<option value="">All Years</option>' +
            years.map(year => `<option value="${year}">${year}</option>`).join('');
    }

    // also populate cleanup filters if they exist
    const cleanupDept = document.getElementById('cleanupDeptFilter');
    const cleanupYear = document.getElementById('cleanupYearFilter');
    if (cleanupDept) {
        cleanupDept.innerHTML = '<option value="">All Departments</option>' +
            departments.map(dept => `<option value="${dept}">${dept}</option>`).join('');
    }
    if (cleanupYear) {
        cleanupYear.innerHTML = '<option value="">All Years</option>' +
            years.map(year => `<option value="${year}">${year}</option>`).join('');
    }
}

function filterStudents() {
    const searchTerm = document.getElementById('searchStudents').value.toLowerCase();
    const deptFilter = document.getElementById('departmentFilter').value;
    const yearFilter = document.getElementById('yearFilter').value;

    const filtered = studentsData.filter(student => {
        const matchesSearch = !searchTerm ||
            student.name.toLowerCase().includes(searchTerm) ||
            student.rollNo.toLowerCase().includes(searchTerm) ||
            student.email.toLowerCase().includes(searchTerm);

        const matchesDept = !deptFilter || student.department === deptFilter;
        const matchesYear = !yearFilter || student.year === yearFilter;

        return matchesSearch && matchesDept && matchesYear;
    });

    renderStudentsTable(filtered);
}

function editStudent(studentId) {
    openEditStudentModal(studentId);
}

function deleteStudent(studentId, studentName) {
    if (confirm(`Are you sure you want to delete ${studentName}?`)) {
        const studentRef = ref(database, `students/${studentId}`);
        get(studentRef).then(snapshot => {
            if (!snapshot.exists()) throw new Error('Student not found');
            return remove(studentRef);
        }).then(() => {
            showNotification('Student deleted successfully!', 'success');
            logActivity('Student Deleted', `Deleted student: ${studentName}`);
            document.querySelector(`tr[data-student-id="${studentId}"]`)?.remove();
            loadStudentsData();
        }).catch(err => {
            showNotification('Error deleting student: ' + (err.message || 'Delete failed'), 'error');
        });
    }
}

// Expose functions to global scope for inline handlers (module scripts are scoped)
window.deleteStudent = deleteStudent;
window.editStudent = editStudent;
window.viewStudentDetails = viewStudentDetails;
window.editStudentFromView = editStudentFromView;

function viewStudentDetails(studentId) {
    // Find the student in the data
    const student = studentsData.find(s => s.id === studentId);
    if (!student) {
        showNotification('Student not found', 'error');
        return;
    }

    // Populate details view
    document.getElementById('viewStudentName').textContent = student.name || '-';
    document.getElementById('viewStudentRollNo').textContent = student.rollNo || '-';
    document.getElementById('viewStudentRegNo').textContent = student.registerNo || student.regNo || '-';
    document.getElementById('viewStudentEmail').textContent = student.email || '-';
    document.getElementById('viewStudentDepartment').textContent = student.department || '-';
    document.getElementById('viewStudentYear').textContent = student.year || '-';
    document.getElementById('viewStudentPhone').textContent = student.phone || '-';

    // Format date if present
    if (student.dateOfBirth || student.dob) {
        const dob = new Date(student.dateOfBirth || student.dob);
        const formattedDob = dob.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
        document.getElementById('viewStudentDob').textContent = formattedDob;
    } else {
        document.getElementById('viewStudentDob').textContent = '-';
    }

    document.getElementById('viewStudentBloodGroup').textContent = student.bloodGroup || '-';
    document.getElementById('viewStudentStatus').textContent = (student.status || 'active').toUpperCase();

    // Format created date if present
    if (student.createdAt) {
        const createdDate = new Date(student.createdAt);
        const formattedDate = createdDate.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });
        document.getElementById('viewStudentCreatedAt').textContent = formattedDate;
    } else {
        document.getElementById('viewStudentCreatedAt').textContent = '-';
    }

    // Store studentId for edit action
    document.getElementById('viewStudentModal').dataset.studentId = studentId;

    // Show modal
    document.getElementById('viewStudentModal').style.display = 'block';
}

function closeViewStudentModal() {
    document.getElementById('viewStudentModal').style.display = 'none';
}

function editStudentFromView() {
    const studentId = document.getElementById('viewStudentModal').dataset.studentId;
    closeViewStudentModal();
    editStudent(studentId);
}


function saveEditStudent(e) {
    e.preventDefault();

    const studentId = document.getElementById('editStudentId').value;
    const studentData = {
        name: document.getElementById('editStudentName').value.trim(),
        rollNo: document.getElementById('editStudentRollNo').value.trim(),
        registerNo: document.getElementById('editStudentRegNo').value.trim(),
        email: document.getElementById('editStudentEmail').value.trim(),
        department: document.getElementById('editStudentDepartment').value.trim(),
        year: document.getElementById('editStudentYear').value.trim(),
        phone: document.getElementById('editStudentPhone').value.trim(),
        dateOfBirth: document.getElementById('editStudentDob').value.trim(),
        bloodGroup: document.getElementById('editStudentBloodGroup').value.trim(),
        status: 'active'
    };

    if (!studentId) {
        showNotification('Error: Student ID not found', 'error');
        return;
    }

    // Normalize and validate edited fields
    studentData.name = (studentData.name || '').toUpperCase();
    studentData.department = (studentData.department || '').toUpperCase();
    studentData.rollNo = (studentData.rollNo || '').toUpperCase();
    studentData.phone = (studentData.phone || '').replace(/\D+/g, '');

    if (!studentData.name || !studentData.rollNo || !studentData.registerNo || !studentData.email || !studentData.department || !studentData.year) {
        showNotification('Please fill in all required fields', 'error');
        return;
    }

    if (studentData.rollNo.length !== 9) {
        showNotification('Roll number must be exactly 9 characters', 'error');
        return;
    }

    if (studentData.phone && studentData.phone.length !== 10) {
        showNotification('Mobile number must be 10 digits', 'error');
        return;
    }

    // Check if regular admin is trying to modify student outside their department/year
    const userType = localStorage.getItem('userType');
    if (userType !== 'developer') {
        getCurrentAdminInfo().then(adminInfo => {
            if (adminInfo && adminInfo.department && adminInfo.year) {
                if (studentData.department !== adminInfo.department || studentData.year !== adminInfo.year) {
                    showNotification(`You can only edit students in your assigned department (${adminInfo.department}) and year (${adminInfo.year})`, 'error');
                    return;
                }
                performStudentUpdate();
            } else {
                performStudentUpdate();
            }
        });
    } else {
        performStudentUpdate();
    }

    function performStudentUpdate() {
        const studentRef = ref(database, 'students/' + studentId);
        update(studentRef, studentData)
            .then(() => {
                showNotification('Student updated successfully!', 'success');
                logActivity('Student Updated', `Updated student: ${studentData.name}`);
                closeEditStudentModal();
                loadStudentsData();
            })
            .catch((error) => {
                showNotification('Error updating student: ' + error.message, 'error');
            });
    }
}

/**
 * Bulk update all students from one year to another year
 */
function bulkUpdateStudentYears() {
    console.log('[BULK UPDATE] invoked');
    // make sure students data is available
    if (!studentsData || studentsData.length === 0) {
        showNotification('Student list not loaded yet. Please wait a few seconds and try again.', 'warning');
        return;
    }
    const fromYear = document.getElementById('bulkYearFromSelect')?.value;
    const toYear = document.getElementById('bulkYearToSelect')?.value;

    if (!fromYear || !toYear) {
        showNotification('Please select both "From Year" and "To Year"', 'warning');
        return;
    }

    if (fromYear === toYear) {
        showNotification('The years must be different', 'warning');
        return;
    }

    const confirmMsg = `Are you sure you want to update all students from "${fromYear}" to "${toYear}"? This cannot be undone.`;
    if (!confirm(confirmMsg)) return;

    // Show loading state
    showNotification('Updating students...', 'info');

    // Find all students with fromYear
    const studentsToUpdate = studentsData.filter(s => s.year === fromYear);
    
    if (studentsToUpdate.length === 0) {
        showNotification(`No students found in ${fromYear}`, 'warning');
        return;
    }

    // Update each student
    let succeeded = 0;
    let failed = 0;

    const updatePromises = studentsToUpdate.map(student => {
        const studentRef = ref(database, `students/${student.id}`);
        return update(studentRef, { year: toYear })
            .then(() => {
                succeeded++;
                return true;
            })
            .catch(err => {
                console.error(`Failed to update ${student.name}:`, err);
                failed++;
                return false;
            });
    });

    Promise.all(updatePromises).then(() => {
        const msg = `Updated ${succeeded} student(s) from ${fromYear} to ${toYear}${failed > 0 ? `. ${failed} failed.` : ''}`;
        showNotification(msg, succeeded > 0 ? 'success' : 'error');
        logActivity('Bulk Year Update', msg);
        loadStudentsData();
        // Reset selects
        const fromSel = document.getElementById('bulkYearFromSelect');
        const toSel = document.getElementById('bulkYearToSelect');
        if (fromSel) fromSel.value = '';
        if (toSel) toSel.value = '';
    }).catch(err => {
        showNotification('Error during bulk update: ' + err.message, 'error');
    });
}

// Load attendance for selected date (called from various places)
function loadAttendanceData() {
    const selectedDate = document.getElementById('attendanceDate').value;
    if (!selectedDate) return;

    const tableBody = document.getElementById('attendanceTableBody');
    const userType = localStorage.getItem('userType');

    // First load attendance records for the selected date
    const attendanceRef = ref(database, 'attendance/' + selectedDate);

    onValue(attendanceRef, async (snapshot) => {
        attendanceData = [];
        const presentStudentIds = new Set();
        const presentRecords = [];

        if (snapshot.exists()) {
            snapshot.forEach((childSnapshot) => {
                const record = { id: childSnapshot.key, ...childSnapshot.val() };
                attendanceData.push(record);
                presentStudentIds.add(record.id);
                presentRecords.push(record);
            });
        }

        // Get all students for comparison (to show absent students)
        if (!studentsData || studentsData.length === 0) {
            await loadStudentsData();
        }

        // Filter by admin's department and year (unless developer)
        let scopedStudents = studentsData || [];
        if (userType !== 'developer') {
            const adminInfo = await getCurrentAdminInfo();
            if (adminInfo && adminInfo.department && adminInfo.year) {
                const aDept = normalizeDept(adminInfo.department);
                const aYear = normalizeYear(adminInfo.year);
                scopedStudents = scopedStudents.filter(s => 
                    normalizeDept(s.department) === aDept && 
                    normalizeYear(s.year) === aYear
                );
            }
        }

        // Filter present records by scoped students
        const presentFiltered = presentRecords.filter(p => 
            scopedStudents.some(s => s.id === p.id || s.rollNo === p.rollNo)
        );

        // Find absent students
        const absentStudents = scopedStudents.filter(s => 
            !presentStudentIds.has(s.id) && 
            !presentFiltered.some(p => p.rollNo === s.rollNo)
        );

        // Create combined attendance list with both present and absent
        const allAttendanceRecords = [
            ...presentFiltered,
            ...absentStudents.map(s => ({
                id: s.id,
                name: s.name,
                rollNo: s.rollNo,
                department: s.department,
                year: s.year,
                status: 'absent',
                timestamp: null
            }))
        ];

        renderAttendanceTable(allAttendanceRecords);
        updateAttendanceSummary(presentFiltered.length, absentStudents.length, scopedStudents.length);
        updateAttendanceAnalytics();
    });
}

// ---------------------------------------------------------------------------
// RESET ATTENDANCE SUPPORT
// ---------------------------------------------------------------------------

/**
 * Prompt the admin and clear the entire attendance node in database.
 * This effectively resets the calculated totals shown on student dashboards.
 */
function confirmResetAttendance() {
    // only super admins may perform this destructive action
    isSuperAdmin().then(isSuper => {
        if (!isSuper) {
            showNotification('Only super administrators may reset attendance.', 'error');
            return;
        }

        if (!confirm('This will permanently delete **all** attendance records and reset the total\n' +
                     'days, present days and absent days counters for every student. \n' +
                     'Are you sure you want to continue?')) {
            return;
        }
        const attendanceRoot = ref(database, 'attendance');
        const devicesRoot = ref(database, 'attendance/devices');
        // remove both attendance records and device bindings if present
        Promise.all([
            remove(attendanceRoot),
            remove(devicesRoot).catch(() => {}) // ignore if doesn't exist
        ])
        .then(() => {
            showNotification('All attendance data has been cleared.', 'success');
            // force a refresh of whatever date is selected so table updates
            loadAttendanceData();
            updateAttendanceAnalytics();
        })
        .catch(err => {
            console.error('Error resetting attendance:', err);
            showNotification('Error resetting attendance: ' + (err.message || err), 'error');
        });
    }).catch(err => {
        console.warn('Could not verify superadmin status', err);
    });
}

function renderAttendanceTable(attendance) {
    const tableBody = document.getElementById('attendanceTableBody');

    if (attendance.length === 0) {
        tableBody.innerHTML = '<tr><td colspan="6" class="empty-state">No attendance records</td></tr>';
        return;
    }

    tableBody.innerHTML = attendance.map(record => {
        const status = record.status || 'present';
        let statusClass, statusText;
        if (status === 'present') {
            statusClass = 'status-present';
            statusText = 'Present';
        } else if (status === 'od') {
            statusClass = 'status-od';
            statusText = 'On Duty (OD)';
        } else {
            statusClass = 'status-absent';
            statusText = 'Absent';
        }
        const timeText = record.timestamp 
            ? new Date(record.timestamp).toLocaleTimeString() 
            : '-';

        // Prefer studentName from attendance record, then name, then lookup from studentsData by rollNo
        let candidateName = (record.studentName || record.name || '').toString().trim();
        if (!candidateName && record.rollNo && Array.isArray(studentsData)) {
            const found = studentsData.find(s => s.rollNo === record.rollNo || s.id === record.id);
            if (found && found.name) candidateName = found.name;
        }
        const displayName = candidateName || '-';

        // Escape single quotes for inline onclick handlers
        const escName = (displayName + '').replace(/'/g, "\\'");

        return `
            <tr>
                <td data-label="Student Name">${displayName}</td>
                <td data-label="Roll No">${record.rollNo || '-'}</td>
                <td data-label="Time">${timeText}</td>
                <td data-label="Status"><span class="${statusClass}">${statusText}</span></td>
                <td data-label="Actions">
                    <button class="btn-small" onclick="editAttendance('${record.id || record.rollNo}', '${record.rollNo}', '${escName}')">Edit</button>
                    <button class="btn-small btn-od" onclick="quickMarkOD('${record.id || record.rollNo}', '${record.rollNo}', '${escName}')" title="Quick mark as On Duty">OD</button>
                    <button class="btn-small" onclick="viewStudentDetails('${record.id}')">View</button>
                </td>
            </tr>
        `;
    }).join('');
}

function updateAttendanceSummary(presentCount, absentCount, totalCount) {
    const totalStudents = totalCount || studentsData.length;
    const present = presentCount !== undefined ? presentCount : attendanceData.length;
    const absent = absentCount !== undefined ? absentCount : (totalStudents - present);
    const percentage = totalStudents > 0 ? Math.round((present / totalStudents) * 100) : 0;

    console.log('[UPDATE ATTENDANCE SUMMARY] Called with:', {
        presentCount,
        absentCount, 
        totalCount,
        calculated: { totalStudents, present, absent, percentage }
    });

    const totalEl = document.getElementById('attendanceTotalStudents');
    const presentEl = document.getElementById('attendancePresent');
    const absentEl = document.getElementById('attendanceAbsent');
    const percentageEl = document.getElementById('attendancePercentage');

    console.log('[UPDATE ATTENDANCE SUMMARY] Elements found:', {
        totalEl: !!totalEl,
        presentEl: !!presentEl,
        absentEl: !!absentEl,
        percentageEl: !!percentageEl
    });

    if (totalEl) totalEl.textContent = totalStudents;
    if (presentEl) presentEl.textContent = present;
    if (absentEl) absentEl.textContent = absent;
    if (percentageEl) percentageEl.textContent = percentage + '%';

    console.log('[UPDATE ATTENDANCE SUMMARY] Updated display with:', {
        totalStudents,
        present,
        absent,
        percentage: percentage + '%'
    });
}

// Edit Attendance - Open modal to edit a student's attendance
function editAttendance(recordId, rollNo, studentName) {
    console.log('[EDIT ATTENDANCE] Opening edit modal for:', { recordId, rollNo, studentName });
    
    const selectedDate = document.getElementById('attendanceDate').value;
    if (!selectedDate) {
        showNotification('Please select a date first', 'warning');
        return;
    }

    // Find the student record
    const student = studentsData.find(s => s.rollNo === rollNo);
    const attendanceRecord = attendanceData.find(a => a.rollNo === rollNo);

    // Populate modal
    document.getElementById('editAttendanceId').value = recordId || '';
    document.getElementById('editAttendanceDate').value = selectedDate;
    document.getElementById('editAttendanceRollNo').value = rollNo;
    // Prefer any name present in the attendance record itself (attendance may contain studentName written earlier)
    document.getElementById('editAttendanceStudentName').value = attendanceRecord?.studentName || student?.name || studentName || '';
    document.getElementById('editAttendanceRoll').value = rollNo;
    
    // Set status
    const statusSelect = document.getElementById('editAttendanceStatus');
    statusSelect.value = attendanceRecord?.status || 'absent';
    
    // Set time if present
    const timeInput = document.getElementById('editAttendanceTime');
    if (attendanceRecord?.timestamp) {
        const date = new Date(attendanceRecord.timestamp);
        const hours = String(date.getHours()).padStart(2, '0');
        const minutes = String(date.getMinutes()).padStart(2, '0');
        timeInput.value = `${hours}:${minutes}`;
        timeInput.style.display = statusSelect.value === 'present' ? 'block' : 'none';
    } else {
        timeInput.value = '';
        timeInput.style.display = statusSelect.value === 'present' ? 'block' : 'none';
    }

    // Show/hide time input based on status
    statusSelect.addEventListener('change', function() {
        timeInput.style.display = (this.value === 'present' || this.value === 'od') ? 'block' : 'none';
    });

    // Open modal
    document.getElementById('editAttendanceModal').style.display = 'block';
}

// Save Attendance Edit
function saveAttendanceEdit(e) {
    e.preventDefault();
    
    const selectedDate = document.getElementById('editAttendanceDate').value;
    const rollNo = document.getElementById('editAttendanceRollNo').value;
    const status = document.getElementById('editAttendanceStatus').value;
    const timeInput = document.getElementById('editAttendanceTime').value;

    if (!rollNo || !status) {
        showNotification('Please fill in all required fields', 'error');
        return;
    }

    console.log('[SAVE ATTENDANCE] Saving attendance edit:', { selectedDate, rollNo, status, timeInput });

    // Create timestamp
    let timestamp = null;
    if (status === 'present' || status === 'od') {
        if (!timeInput) {
            showNotification('Please enter time for present/OD status', 'error');
            return;
        }
        const [hours, minutes] = timeInput.split(':');
        const attendanceDate = new Date(selectedDate);
        attendanceDate.setHours(parseInt(hours), parseInt(minutes), 0, 0);
        timestamp = attendanceDate.toISOString();
    }

    // Find student record
    const student = studentsData.find(s => s.rollNo === rollNo);
    if (!student) {
        showNotification('Student not found', 'error');
        return;
    }

    // Update in Firebase
    const attendanceRef = ref(database, `attendance/${selectedDate}/${student.id}`);
    
    if (status === 'present' || status === 'od') {
        // Use the student name from the modal input if present (admin may have edited it), otherwise fall back to canonical student.name
        const modalName = document.getElementById('editAttendanceStudentName')?.value?.trim() || '';
        set(attendanceRef, {
            id: student.id,
            rollNo: rollNo,
            studentName: modalName || student.name,
            timestamp: timestamp,
            status: status,
            editedBy: localStorage.getItem('userEmail'),
            editedAt: new Date().toISOString()
        })
        .then(() => {
            const statusText = status === 'od' ? 'On Duty (OD)' : 'Present';
            showNotification(`Attendance marked as ${statusText}!`, 'success');
            closeModal('editAttendanceModal');
            loadAttendanceData(); // Refresh table
        })
        .catch(err => {
            console.error('Error updating attendance:', err);
            showNotification('Error updating attendance: ' + err.message, 'error');
        });
    } else {
        // For absent, we need to delete the record from Firebase
        remove(attendanceRef)
            .then(() => {
                showNotification('Attendance marked as Absent!', 'success');
                closeModal('editAttendanceModal');
                loadAttendanceData(); // Refresh table
            })
            .catch(err => {
                console.error('Error removing attendance:', err);
                showNotification('Error updating attendance: ' + err.message, 'error');
            });
    }
}

// Load today's attendance and build present/absent student lists (updates live)
function loadTodayAttendanceDetails() {
    const today = new Date();
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const attendanceRef = ref(database, 'attendance/' + todayStr);
    const presentListEl = document.getElementById('presentTodayList');
    const absentListEl = document.getElementById('absentTodayList');
    const presentCountEl = document.getElementById('presentTodayCountDisplay');
    const absentCountEl = document.getElementById('absentTodayCountDisplay');

    // Listen for changes for today's attendance
    onValue(attendanceRef, async (snapshot) => {
        // Build set of present roll numbers
        const presentRolls = new Set();
        const presentRecords = [];
        if (snapshot.exists()) {
            snapshot.forEach(child => {
                const rec = child.val();
                if (rec && rec.rollNo) {
                    presentRolls.add(rec.rollNo);
                    presentRecords.push(rec);
                }
            });
        }

        // Ensure we have students data
        if (!studentsData || studentsData.length === 0) {
            try {
                const studentsRef = ref(database, 'students');
                const sSnap = await get(studentsRef);
                const sData = sSnap.val() || {};
                studentsData = Object.entries(sData).map(([key, val]) => ({ id: val.id || key, ...val }));
            } catch (err) {
                console.error('Error loading students for today attendance details:', err);
            }
        }

        // Apply admin scoping
        const adminInfo = await getCurrentAdminInfo();
        const userType = localStorage.getItem('userType');
        let scopedStudents = studentsData || [];
        if (userType !== 'developer') {
            if (adminInfo && adminInfo.department && adminInfo.year) {
                const aDept = normalizeDept(adminInfo.department);
                const aYear = normalizeYear(adminInfo.year);
                scopedStudents = scopedStudents.filter(s => normalizeDept(s.department) === aDept && normalizeYear(s.year) === aYear);
            } else {
                // If admin has no department/year assignment, show zero students to avoid exposing all data
                console.warn('[TODAY ATTENDANCE] Admin missing department/year - no students will be shown');
                scopedStudents = [];
            }
        }

        // Build present and absent student arrays
        const presentStudents = scopedStudents.filter(s => presentRolls.has(s.rollNo));
        const absentStudents = scopedStudents.filter(s => !presentRolls.has(s.rollNo));

        // Update the global attendanceData to scoped present records so other UI pieces stay consistent
        attendanceData = presentRecords.filter(r => scopedStudents.some(s => s.rollNo === r.rollNo));

        console.log('[TODAY ATTENDANCE] Data loaded:', {
            totalStudents: scopedStudents.length,
            presentStudents: presentStudents.length,
            absentStudents: absentStudents.length,
            attendanceData: attendanceData.length,
            presentRecords: presentRecords.length,
            scopedStudents: scopedStudents.length
        });

        // Update UI lists
        if (presentListEl) {
            if (presentStudents.length === 0) {
                presentListEl.innerHTML = '<li class="no-data">No students present yet</li>';
            } else {
                presentListEl.innerHTML = presentStudents.map(s => `<li>${s.name} <span class="muted">(${s.rollNo})</span></li>`).join('');
            }
        }

        if (absentListEl) {
            if (absentStudents.length === 0) {
                absentListEl.innerHTML = '<li class="no-data">No absent students</li>';
            } else {
                absentListEl.innerHTML = absentStudents.map(s => `<li>${s.name} <span class="muted">(${s.rollNo})</span></li>`).join('');
            }
        }

        // Update counts
        if (presentCountEl) presentCountEl.textContent = presentStudents.length;
        if (absentCountEl) absentCountEl.textContent = absentStudents.length;

        // Also update the dashboard stat cards to reflect today's counts
        const presentStat = document.getElementById('presentToday');
        const absentStat = document.getElementById('absentToday');
        if (presentStat) presentStat.textContent = presentStudents.length;
        if (absentStat) absentStat.textContent = absentStudents.length;

        // Refresh charts and summaries
        updateDashboardStats();
        // Note: DO NOT call updateAttendanceSummary() from here - it's for the Attendance page only
    });
}

// Dashboard Functions
function loadDashboardData() {
    // Load students data first (with proper dept/year filtering)
    loadStudentsData().then(() => {
        // Only after students are loaded, load today's attendance
        const today = new Date();
        const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
        document.getElementById('attendanceDate').value = todayStr;
        loadTodayAttendanceDetails(); // This will call updateDashboardStats when data is ready
    }).catch(err => {
        console.error('Error loading students for dashboard:', err);
    });

    loadRecentActivity();
}

// Device Bindings: list and unbind
function loadDeviceBindings() {
    const tbody = document.getElementById('deviceBindingsTableBody');
    if (!tbody) return;
    tbody.innerHTML = '<tr><td colspan="6">Loading device bindings...</td></tr>';

    try {
        const bindingsRef = ref(database, 'deviceBinding');
        // Use onValue to reflect live changes
        onValue(bindingsRef, (snapshot) => {
            const rows = [];
            if (!snapshot.exists()) {
                tbody.innerHTML = '<tr><td colspan="6" class="empty-state">No device bindings found</td></tr>';
                return;
            }
            snapshot.forEach(child => {
                const deviceId = child.key;
                const data = child.val() || {};
                rows.push({ deviceId, ...data });
            });
            renderDeviceBindingsTable(rows);
        }, (err) => {
            console.error('Error loading device bindings:', err);
            tbody.innerHTML = `<tr><td colspan="6">Error loading device bindings: ${err.message || err}</td></tr>`;
        });
    } catch (err) {
        console.error('loadDeviceBindings error', err);
        tbody.innerHTML = `<tr><td colspan="6">Error: ${err.message}</td></tr>`;
    }
}

function renderDeviceBindingsTable(bindings) {
    const tbody = document.getElementById('deviceBindingsTableBody');
    if (!tbody) return;
    if (!bindings || bindings.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="empty-state">No device bindings found</td></tr>';
        return;
    }
    tbody.innerHTML = bindings.map(b => {
        const boundAt = b.boundAt ? new Date(b.boundAt).toLocaleString() : '-';
        const email = b.studentEmail || '-';
        const sid = b.studentId || '-';
        const ua = b.deviceUa ? (b.deviceUa.length > 60 ? b.deviceUa.slice(0, 57) + '...' : b.deviceUa) : '-';
        const escDeviceId = (b.deviceId + '').replace(/'/g, "\\'");
        return `
            <tr>
                <td data-label="Device ID">${b.deviceId}</td>
                <td data-label="Student Email">${email}</td>
                <td data-label="Student ID">${sid}</td>
                <td data-label="Bound At">${boundAt}</td>
                <td data-label="Device UA">${ua}</td>
                <td data-label="Actions">
                    <button class="btn-small btn-danger" onclick="unbindDevice('${escDeviceId}')">Unbind</button>
                </td>
            </tr>
        `;
    }).join('');
}

function unbindDevice(deviceId) {
    if (!deviceId) return;
    const confirmed = confirm(`Unbind device ${deviceId}? This will allow another student to bind this device.`);
    if (!confirmed) return;
    try {
        const deviceRef = ref(database, 'deviceBinding/' + deviceId);
        remove(deviceRef).then(() => {
            showNotification('Device unbound: ' + deviceId, 'success');
            console.log('Device unbound:', deviceId);
        }).catch(err => {
            console.error('Error unbinding device:', err);
            showNotification('Error unbinding device: ' + (err.message || err), 'error');
        });
    } catch (err) {
        console.error('unbindDevice error', err);
        showNotification('Error: ' + err.message, 'error');
    }
}

// Expose for inline handlers
window.unbindDevice = unbindDevice;

// Wire refresh button
const refreshBtn = document.getElementById('refreshDeviceBindingsBtn');
if (refreshBtn) refreshBtn.addEventListener('click', () => loadDeviceBindings());

// OD Students Functions
function loadODStudentsData() {
    const today = new Date();
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const selectedDate = document.getElementById('odDate').value || todayStr;
    document.getElementById('odDate').value = selectedDate;

    const attendanceRef = ref(database, 'attendance/' + selectedDate);
    onValue(attendanceRef, async (snapshot) => {
        const odRecords = [];
        let totalODCount = 0;

        if (snapshot.exists()) {
            snapshot.forEach((childSnapshot) => {
                const record = { id: childSnapshot.key, ...childSnapshot.val() };
                if (record.status === 'od') {
                    odRecords.push(record);
                    totalODCount++;
                }
            });
        }

        // Update today's OD count
        document.getElementById('odCountToday').textContent = totalODCount;

        // Get all OD records across all dates for total count
        const allAttendanceRef = ref(database, 'attendance');
        onValue(allAttendanceRef, (allSnapshot) => {
            let allTimeODCount = 0;
            if (allSnapshot.exists()) {
                allSnapshot.forEach((dateSnap) => {
                    dateSnap.forEach((recordSnap) => {
                        const record = recordSnap.val();
                        if (record && record.status === 'od') {
                            allTimeODCount++;
                        }
                    });
                });
            }
            document.getElementById('odTotalRecords').textContent = allTimeODCount;
        }, { onlyOnce: true });

        renderODStudentsTable(odRecords);
    });
}

function renderODStudentsTable(odRecords) {
    const tableBody = document.getElementById('odStudentsTableBody');

    if (odRecords.length === 0) {
        tableBody.innerHTML = '<tr><td colspan="7" class="empty-state">No OD records found for this date.</td></tr>';
        return;
    }

    tableBody.innerHTML = odRecords.map(record => {
        // Get student details
        const student = studentsData.find(s => s.id === record.id || s.rollNo === record.rollNo);
        const displayName = record.studentName || student?.name || '-';
        const rollNo = record.rollNo || student?.rollNo || '-';
        const department = student?.department || '-';
        const year = student?.year || '-';
        const date = document.getElementById('odDate').value;
        const time = record.timestamp ? new Date(record.timestamp).toLocaleTimeString() : '-';

        return `
            <tr>
                <td data-label="Student Name">${displayName}</td>
                <td data-label="Roll No">${rollNo}</td>
                <td data-label="Department">${department}</td>
                <td data-label="Year">${year}</td>
                <td data-label="Date">${date}</td>
                <td data-label="Time">${time}</td>
                <td data-label="Actions">
                    <button class="btn-small" onclick="viewStudentDetails('${record.id}')">View</button>
                    <button class="btn-small btn-danger" onclick="removeODStatus('${record.id}', '${date}')">Remove OD</button>
                </td>
            </tr>
        `;
    }).join('');
}

function setAttendanceStatus(status) {
    const statusSelect = document.getElementById('editAttendanceStatus');
    const timeInput = document.getElementById('editAttendanceTime');
    
    // Set the dropdown value
    statusSelect.value = status;
    
    // Show/hide time input based on status
    if (status === 'present' || status === 'od') {
        timeInput.style.display = 'block';
        // Focus on time input for immediate entry
        setTimeout(() => timeInput.focus(), 100);
    } else {
        timeInput.style.display = 'none';
        timeInput.value = '';
    }
    
    // Update button styles to show active status
    const buttons = document.querySelectorAll('.status-btn');
    buttons.forEach(btn => btn.classList.remove('active'));
    
    const activeBtn = document.querySelector(`.status-btn.${status}-btn`);
    if (activeBtn) activeBtn.classList.add('active');
}

function removeODStatus(studentId, date) {
    if (!confirm('Are you sure you want to remove OD status for this student?')) {
        return;
    }

    const attendanceRef = ref(database, `attendance/${date}/${studentId}`);
    remove(attendanceRef)
        .then(() => {
            showNotification('OD status removed successfully!', 'success');
            loadODStudentsData(); // Refresh the table
        })
        .catch(err => {
            console.error('Error removing OD status:', err);
            showNotification('Error removing OD status: ' + err.message, 'error');
        });
}

// Quick OD marking functions
function quickMarkOD(studentId, rollNo, studentName) {
    if (!confirm(`Mark ${studentName} (${rollNo}) as On Duty?`)) {
        return;
    }

    const selectedDate = document.getElementById('attendanceDate').value;
    if (!selectedDate) {
        showNotification('Please select a date first', 'warning');
        return;
    }

    // Get current time
    const now = new Date();
    const timeString = now.toTimeString().slice(0, 5); // HH:MM format

    // Find student details
    const student = studentsData.find(s => s.rollNo === rollNo);
    if (!student) {
        showNotification('Student not found', 'error');
        return;
    }

    // Create timestamp
    const attendanceDate = new Date(selectedDate);
    const [hours, minutes] = timeString.split(':');
    attendanceDate.setHours(parseInt(hours), parseInt(minutes), 0, 0);
    const timestamp = attendanceDate.toISOString();

    // Save to Firebase
    const attendanceRef = ref(database, `attendance/${selectedDate}/${student.id}`);
    set(attendanceRef, {
        id: student.id,
        rollNo: rollNo,
        studentName: student.name,
        timestamp: timestamp,
        status: 'od',
        editedBy: localStorage.getItem('userEmail') || 'admin',
        editedAt: new Date().toISOString()
    })
    .then(() => {
        showNotification(`${studentName} marked as On Duty!`, 'success');
        loadAttendanceData(); // Refresh the attendance table
    })
    .catch(err => {
        console.error('Error marking OD:', err);
        showNotification('Error marking as OD: ' + err.message, 'error');
    });
}

function markAllStudentsOD() {
    const selectedDate = document.getElementById('attendanceDate').value;
    if (!selectedDate) {
        showNotification('Please select a date first', 'warning');
        return;
    }

    if (!confirm(`Mark ALL students as On Duty for ${selectedDate}? This will overwrite any existing attendance records for this date.`)) {
        return;
    }

    // Get current time
    const now = new Date();
    const timeString = now.toTimeString().slice(0, 5); // HH:MM format

    // Create timestamp
    const attendanceDate = new Date(selectedDate);
    const [hours, minutes] = timeString.split(':');
    attendanceDate.setHours(parseInt(hours), parseInt(minutes), 0, 0);
    const timestamp = attendanceDate.toISOString();

    // Get all students for current admin's scope
    if (!studentsData || studentsData.length === 0) {
        showNotification('No students loaded. Please wait for data to load.', 'warning');
        return;
    }

    let successCount = 0;
    let failCount = 0;
    const totalStudents = studentsData.length;

    showNotification('Marking all students as OD...', 'info');

    // Process each student
    const promises = studentsData.map(student => {
        const attendanceRef = ref(database, `attendance/${selectedDate}/${student.id}`);
        return set(attendanceRef, {
            id: student.id,
            rollNo: student.rollNo,
            studentName: student.name,
            timestamp: timestamp,
            status: 'od',
            editedBy: localStorage.getItem('userEmail') || 'admin',
            editedAt: new Date().toISOString()
        })
        .then(() => {
            successCount++;
        })
        .catch(err => {
            console.error(`Failed to mark ${student.name} as OD:`, err);
            failCount++;
        });
    });

    // Wait for all operations to complete
    Promise.all(promises).then(() => {
        const message = `Marked ${successCount} students as OD${failCount > 0 ? ` (${failCount} failed)` : ''}`;
        showNotification(message, successCount > 0 ? 'success' : 'error');
        loadAttendanceData(); // Refresh the attendance table
    });
}

// OD Sidebar Functions
function toggleODSidebar() {
    console.log('[OD SIDEBAR] Toggle button clicked');
    const sidebar = document.getElementById('odSidebar');
    const isOpen = sidebar.classList.contains('open');
    
    console.log('[OD SIDEBAR] Sidebar currently open:', isOpen);
    
    if (isOpen) {
        closeODSidebar();
    } else {
        openODSidebar();
    }
}

function openODSidebar() {
    const sidebar = document.getElementById('odSidebar');
    sidebar.classList.add('open');

    // Set default date to today
    const today = new Date();
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    document.getElementById('odSidebarDate').value = todayStr;

    // Load OD data
    loadODSidebarData();
}

function closeODSidebar() {
    const sidebar = document.getElementById('odSidebar');
    sidebar.classList.remove('open');
}

function loadODSidebarData() {
    const selectedDate = document.getElementById('odSidebarDate').value;
    if (!selectedDate) return;

    const attendanceRef = ref(database, 'attendance/' + selectedDate);
    onValue(attendanceRef, async (snapshot) => {
        const odRecords = [];

        if (snapshot.exists()) {
            snapshot.forEach((childSnapshot) => {
                const record = { id: childSnapshot.key, ...childSnapshot.val() };
                if (record.status === 'od') {
                    odRecords.push(record);
                }
            });
        }

        // Update today's count
        document.getElementById('odSidebarTodayCount').textContent = odRecords.length;

        // Get all OD records across all dates for total count
        const allAttendanceRef = ref(database, 'attendance');
        onValue(allAttendanceRef, (allSnapshot) => {
            let allTimeODCount = 0;
            if (allSnapshot.exists()) {
                allSnapshot.forEach((dateSnap) => {
                    dateSnap.forEach((recordSnap) => {
                        const record = recordSnap.val();
                        if (record && record.status === 'od') {
                            allTimeODCount++;
                        }
                    });
                });
            }
            document.getElementById('odSidebarTotalCount').textContent = allTimeODCount;
        }, { onlyOnce: true });

        renderODSidebarList(odRecords, selectedDate);
    });
}

function renderODSidebarList(odRecords, selectedDate) {
    const listContainer = document.getElementById('odSidebarList');

    if (odRecords.length === 0) {
        listContainer.innerHTML = `
            <div class="od-empty-state">
                <i class="fas fa-briefcase"></i>
                <p>No OD students for ${selectedDate}</p>
            </div>
        `;
        return;
    }

    listContainer.innerHTML = odRecords.map(record => {
        // Get student details
        const student = studentsData.find(s => s.id === record.id || s.rollNo === record.rollNo);
        const displayName = record.studentName || student?.name || '-';
        const rollNo = record.rollNo || student?.rollNo || '-';
        const department = student?.department || '-';
        const time = record.timestamp ? new Date(record.timestamp).toLocaleTimeString() : '-';

        return `
            <div class="od-student-item">
                <div class="od-student-info">
                    <div class="od-student-name">${displayName}</div>
                    <div class="od-student-details">${rollNo} • ${department}</div>
                </div>
                <div class="od-student-time">${time}</div>
            </div>
        `;
    }).join('');
}

// Wire OD date change and refresh button
document.addEventListener('DOMContentLoaded', function() {
    const odDateEl = document.getElementById('odDate');
    if (odDateEl) {
        odDateEl.addEventListener('change', loadODStudentsData);
    }

    const refreshODBtn = document.getElementById('refreshODBtn');
    if (refreshODBtn) {
        refreshODBtn.addEventListener('click', loadODStudentsData);
    }
});

// Expose functions
window.removeODStatus = removeODStatus;
window.setAttendanceStatus = setAttendanceStatus;

// Open bind modal and populate student select
function openBindDeviceModal(prefillDeviceId) {
    const modalId = 'bindDeviceModal';
    // Populate students select
    const select = document.getElementById('bindStudentSelect');
    if (select) {
        select.innerHTML = '<option value="">-- choose student --</option>';
        (studentsData || []).forEach(s => {
            const opt = document.createElement('option');
            opt.value = s.id || s.rollNo || '';
            opt.textContent = `${s.name || s.rollNo} (${s.rollNo || ''})`;
            opt.dataset.email = s.email || s.gmailid || '';
            select.appendChild(opt);
        });

        select.addEventListener('change', function() {
            const emailInput = document.getElementById('bindStudentEmail');
            const sel = this.options[this.selectedIndex];
            if (emailInput) emailInput.value = sel ? (sel.dataset.email || '') : '';
        });
    }

    const deviceInput = document.getElementById('bindDeviceId');
    if (deviceInput && prefillDeviceId) deviceInput.value = prefillDeviceId;

    document.getElementById(modalId).style.display = 'block';
}

// Save bind: write deviceBinding/{deviceId} = { studentId, studentEmail, boundAt, deviceUa }
function saveBindDevice(e) {
    e.preventDefault();
    const deviceId = (document.getElementById('bindDeviceId')?.value || '').trim();
    const studentId = (document.getElementById('bindStudentSelect')?.value || '').trim();
    const studentEmail = (document.getElementById('bindStudentEmail')?.value || '').trim();
    if (!deviceId || !studentId) {
        showNotification('Please provide device id and select a student', 'error');
        return;
    }

    const deviceRef = ref(database, 'deviceBinding/' + deviceId);
    set(deviceRef, {
        studentId: studentId,
        studentEmail: studentEmail || '',
        boundAt: new Date().toISOString(),
        deviceUa: navigator.userAgent
    }).then(() => {
        showNotification('Device bound successfully', 'success');
        closeModal('bindDeviceModal');
    }).catch(err => {
        console.error('Error binding device:', err);
        showNotification('Error binding device: ' + (err.message || err), 'error');
    });
}

window.openBindDeviceModal = openBindDeviceModal;
window.saveBindDevice = saveBindDevice;
window.quickMarkOD = quickMarkOD;
window.markAllStudentsOD = markAllStudentsOD;
window.toggleODSidebar = toggleODSidebar;
window.closeODSidebar = closeODSidebar;
window.loadODSidebarData = loadODSidebarData;

function updateDashboardStats() {
    const totalStudents = studentsData.length;
    // attendanceData is already scoped to today's records by loadTodayAttendanceDetails()
    const todayAttendance = attendanceData ? attendanceData.length : 0;
    const absentToday = totalStudents > 0 ? totalStudents - todayAttendance : 0;
    const attendanceRate = totalStudents > 0 ? Math.round((todayAttendance / totalStudents) * 100) : 0;

    console.log('[UPDATE STATS] Dashboard stats:', {
        studentsData: studentsData.length,
        attendanceData: attendanceData.length,
        totalStudents,
        todayAttendance,
        absentToday,
        attendanceRate
    });

    const totalEl = document.getElementById('totalStudents');
    const presentEl = document.getElementById('presentToday');
    const absentEl = document.getElementById('absentToday');
    const rateEl = document.getElementById('attendanceRate');

    if (totalEl) totalEl.textContent = totalStudents;
    if (presentEl) presentEl.textContent = todayAttendance;
    if (absentEl) absentEl.textContent = absentToday;
    if (rateEl) rateEl.textContent = attendanceRate + '%';

    updateCharts();
}

function initializeCharts() {
    const attendanceCtx = document.getElementById('attendanceChart').getContext('2d');
    const weeklyCtx = document.getElementById('weeklyChart').getContext('2d');

    charts.attendance = new Chart(attendanceCtx, {
        type: 'doughnut',
        data: {
            labels: ['Present', 'Absent'],
            datasets: [{
                data: [0, 0],
                backgroundColor: ['#28a745', '#dc3545'],
                borderWidth: 0
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'bottom'
                }
            }
        }
    });

    charts.weekly = new Chart(weeklyCtx, {
        type: 'line',
        data: {
            labels: [],
            datasets: [{
                label: 'Attendance',
                data: [],
                borderColor: '#007bff',
                backgroundColor: 'rgba(0,123,255,0.1)',
                tension: 0.4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                y: {
                    beginAtZero: true
                }
            }
        }
    });
}

function updateCharts() {
    const todayAttendance = parseInt(document.getElementById('presentToday').textContent);
    const todayAbsent = parseInt(document.getElementById('absentToday').textContent);

    charts.attendance.data.datasets[0].data = [todayAttendance, todayAbsent];
    charts.attendance.update();

    // Generate weekly data (simplified)
    const weeklyLabels = [];
    const weeklyData = [];
    for (let i = 6; i >= 0; i--) {
        const date = new Date();
        date.setDate(date.getDate() - i);
        weeklyLabels.push(date.toLocaleDateString('en-US', { weekday: 'short' }));
        weeklyData.push(Math.floor(Math.random() * 50) + 20); // Mock data
    }

    charts.weekly.data.labels = weeklyLabels;
    charts.weekly.data.datasets[0].data = weeklyData;
    charts.weekly.update();
}

function loadRecentActivity() {
    const activityRef = query(ref(database, 'activity'), orderByChild('timestamp'), limitToLast(10));
    onValue(activityRef, (snapshot) => {
        const activityList = document.getElementById('activityList');

        if (!snapshot.exists()) {
            activityList.innerHTML = '<div class="activity-item"><i class="fas fa-info-circle"></i><div class="activity-content"><p>No recent activity</p><span class="activity-time">Now</span></div></div>';
            return;
        }

        const activities = [];
        snapshot.forEach((childSnapshot) => {
            activities.push(childSnapshot.val());
        });

        activities.reverse(); // Most recent first

        activityList.innerHTML = activities.map(activity => `
            <div class="activity-item">
                <i class="fas fa-${getActivityIcon(activity.type)}"></i>
                <div class="activity-content">
                    <p>${activity.message}</p>
                    <span class="activity-time">${formatTimeAgo(activity.timestamp)}</span>
                </div>
            </div>
        `).join('');
    });
}

function logActivity(type, message) {
    const activityRef = push(ref(database, 'activity'));
    set(activityRef, {
        type: type,
        message: message,
        timestamp: Date.now(),
        user: currentUser.email
    });
}

function getActivityIcon(type) {
    const icons = {
        'OTP Generated': 'key',
        'Student Added': 'user-plus',
        'Student Deleted': 'user-minus',
        'Admin Added': 'user-shield',
        'Attendance Marked': 'check-circle'
    };
    return icons[type] || 'info-circle';
}

function formatTimeAgo(timestamp) {
    const now = Date.now();
    const diff = now - timestamp;
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);

    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes}m ago`;
    if (hours < 24) return `${hours}h ago`;
    return `${days}d ago`;
}

// Profile Functions
function loadAdminProfile() {
    const adminEmail = currentUser.email;
    const adminRef = ref(database, 'admins/' + adminEmail.replace(/\./g, '_'));

    console.log('[ADMIN PROFILE] Loading profile for:', adminEmail);
    console.log('[ADMIN PROFILE] Looking up at path:', 'admins/' + adminEmail.replace(/\./g, '_'));

    get(adminRef).then((snapshot) => {
        if (snapshot.exists()) {
            const adminData = snapshot.val();
            console.log('[ADMIN PROFILE] Admin data found:', adminData);
            document.getElementById('profileName').value = adminData.name || '';
            document.getElementById('profileEmail').value = adminData.email || '';
            document.getElementById('profilePhone').value = adminData.phone || '';
            document.getElementById('profileDepartment').value = adminData.department || '';
            document.getElementById('profileYear').value = adminData.year || '';

            // Display admin info in sidebar
            const deptDisplay = document.getElementById('adminDeptDisplay');
            const yearDisplay = document.getElementById('adminYearDisplay');
            if (deptDisplay) {
                deptDisplay.textContent = adminData.department ? `Dept: ${adminData.department}` : '';
            }
            if (yearDisplay) {
                yearDisplay.textContent = adminData.year ? `Year: ${adminData.year}` : '';
            }
        } else {
            console.log('[ADMIN PROFILE] No admin data found at:', 'admins/' + adminEmail.replace(/\./g, '_'));
        }
    }).catch((error) => {
        console.error('[ADMIN PROFILE] Error loading profile:', error);
    });
}

function updateProfile(e) {
    e.preventDefault();

    const profileData = {
        name: document.getElementById('profileName').value.trim(),
        email: document.getElementById('profileEmail').value.trim(),
        phone: document.getElementById('profilePhone').value.trim(),
        department: document.getElementById('profileDepartment').value.trim().toUpperCase(),
        year: document.getElementById('profileYear').value.trim()
    };

    const adminRef = ref(database, 'admins/' + currentUser.email.replace(/\./g, '_'));
    update(adminRef, profileData)
        .then(() => {
            showNotification('Profile updated successfully!', 'success');
            closeModal();
        })
        .catch((error) => {
            showNotification('Error updating profile: ' + error.message, 'error');
        });
}

// Export Functions
function exportStudents() {
    // Get selected filters
    const selectedDept = document.getElementById('departmentFilter').value;
    const selectedYear = document.getElementById('yearFilter').value;

    // Filter students by department and year
    const filtered = studentsData.filter(student => {
        const matchesDept = !selectedDept || student.department === selectedDept;
        const matchesYear = !selectedYear || student.year === selectedYear;
        return matchesDept && matchesYear;
    });

    if (filtered.length === 0) {
        showNotification('No students match the selected filters', 'warning');
        return;
    }

    // Build filename with filter info
    let filename = 'students';
    if (selectedDept) filename += `_${selectedDept}`;
    if (selectedYear) filename += `_year${selectedYear}`;
    filename += '.csv';

    const csvContent = [
        ['Name', 'Roll No', 'Register No', 'Email', 'Department', 'Year', 'Phone', 'Status'],
        ...filtered.map(student => [
            student.name,
            student.rollNo,
            student.regNo,
            student.email,
            student.department,
            student.year,
            student.phone || '',
            student.status
        ])
    ].map(row => row.join(',')).join('\n');

    downloadCSV(csvContent, filename);
    showNotification(`Exported ${filtered.length} students successfully!`, 'success');
}

// Helper function to ensure XLSX library is loaded
function ensureXLSXLoaded() {
    return new Promise((resolve, reject) => {
        if (typeof window.XLSX !== 'undefined') {
            resolve();
            return;
        }
        
        // XLSX not loaded, try to load it dynamically
        const script = document.createElement('script');
        script.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
        script.onload = () => {
            if (typeof window.XLSX === 'undefined') {
                reject(new Error('XLSX library failed to load'));
            } else {
                resolve();
            }
        };
        script.onerror = () => reject(new Error('Failed to load XLSX library'));
        document.head.appendChild(script);
    });
}

async function exportAttendance() {
    const selectedDate = document.getElementById('attendanceDate').value;
    if (!selectedDate) {
        showNotification('Please select a date', 'warning');
        return;
    }

    try {
        // Ensure XLSX library is loaded
        await ensureXLSXLoaded();
        
        showNotification('Generating attendance report...', 'info');
        
        // Parse the month from the selected date
        const [year, month, day] = selectedDate.split('-');
        const monthNum = parseInt(month);
        const yearNum = parseInt(year);
        
        // Get current date for comparison
        const today = new Date();
        const currentDate = new Date(today.getFullYear(), today.getMonth(), today.getDate());
        
        // Get total days in the selected month
        const daysInMonth = new Date(yearNum, monthNum, 0).getDate();
        
        // Get the first day of month to determine day of week
        const firstDay = new Date(yearNum, monthNum - 1, 1);
        const startingDayOfWeek = firstDay.getDay(); // 0 = Sunday, 1 = Monday, etc.
        
        // Fetch attendance data for entire month
        const monthAttendance = {};
        const monthHolidays = {};
        
        for (let d = 1; d <= daysInMonth; d++) {
            const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
            const snapshot = await get(ref(database, `attendance/${dateStr}`));
            
            if (snapshot.exists()) {
                monthAttendance[dateStr] = snapshot.val();
            }
            
            // Check if this date is marked as a holiday
            const holRef = ref(database, `holidays/${dateStr}`);
            const holSnap = await get(holRef);
            if (holSnap.exists() && holSnap.val() === true) {
                monthHolidays[dateStr] = true;
            }
        }
        
        // Get the admin's scoped students
        const userType = localStorage.getItem('userType');
        let scopedStudents = studentsData || [];
        
        if (userType !== 'developer') {
            const adminInfo = await getCurrentAdminInfo();
            if (adminInfo && adminInfo.department && adminInfo.year) {
                const aDept = normalizeDept(adminInfo.department);
                const aYear = normalizeYear(adminInfo.year);
                scopedStudents = scopedStudents.filter(s => 
                    normalizeDept(s.department) === aDept && 
                    normalizeYear(s.year) === aYear
                );
            }
        }
        
        // Sort students by name
        scopedStudents = scopedStudents.sort((a, b) => a.name.localeCompare(b.name));
        
        // Create workbook and worksheet
        const wb = window.XLSX.utils.book_new();
        const ws = {};
        
        // Build header rows and data with Sunday columns and holidays
        const headerRow1 = ['Name'];
        const headerRow2 = [''];
        const sundays = new Set();
        const holidays = new Set();
        let colIndex = 1;
        
        // Calculate which columns are Sundays and holidays, then build headers
        let dayOfWeek = startingDayOfWeek;
        for (let d = 1; d <= daysInMonth; d++) {
            const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
            if (dayOfWeek === 0) { // Sunday
                sundays.add(colIndex);
                headerRow1.push('Sunday');
                headerRow2.push('');
            } else if (monthHolidays[dateStr]) { // Holiday
                holidays.add(colIndex);
                headerRow1.push('HOLIDAY');
                headerRow2.push('');
            } else {
                headerRow1.push(d.toString());
                headerRow2.push('');
            }
            colIndex++;
            dayOfWeek = (dayOfWeek + 1) % 7;
        }
        
        // Add summary columns
        headerRow1.push('Total\nPresent');
        headerRow1.push('Total\nAbsent');
        headerRow2.push('');
        headerRow2.push('');
        
        // Build complete worksheet data
        let worksheetData = [];
        worksheetData.push(headerRow1);
        worksheetData.push(headerRow2);
        
        // Data rows for each student (start from row 3)
        const totalPresentByDay = new Array(daysInMonth).fill(0);
        const totalAbsentByDay = new Array(daysInMonth).fill(0);
        
        scopedStudents.forEach((student, studentIdx) => {
            const row = [student.name];
            let studentPresent = 0;
            let studentAbsent = 0;
            
            dayOfWeek = startingDayOfWeek;
            
            for (let d = 1; d <= daysInMonth; d++) {
                if (dayOfWeek === 0) { // Sunday
                    row.push(''); // Empty cell for Sunday column
                } else {
                    const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
                    const columnDate = new Date(yearNum, monthNum - 1, d);
                    
                    // Check if this date is a holiday
                    if (monthHolidays[dateStr]) {
                        // Holiday - mark all students as "H"
                        row.push('H');
                    } else if (columnDate > currentDate) {
                        // Future date - leave empty
                        row.push('');
                    } else {
                        // Today or past - check attendance data
                        const dayAttendance = monthAttendance[dateStr];
                        let status = '';
                        
                        if (dayAttendance && (dayAttendance[student.id] !== undefined || dayAttendance[student.rollNo] !== undefined)) {
                            // Attendance data exists for this student
                            const recordVal = dayAttendance[student.id] || dayAttendance[student.rollNo];
                            
                            // Check if it's an object with status field (new format)
                            if (typeof recordVal === 'object' && recordVal !== null && recordVal.status) {
                                if (recordVal.status === 'od') {
                                    status = 'OD';
                                    // Include OD in present count
                                    studentPresent++;
                                    totalPresentByDay[d - 1]++;
                                } else {
                                    // Check for other object-based statuses
                                    status = 'P';
                                    studentPresent++;
                                    totalPresentByDay[d - 1]++;
                                }
                            } else {
                                // Old format - direct boolean/string values
                                if (recordVal === 'od' || recordVal === 'OD') {
                                    status = 'OD';
                                    studentPresent++;
                                    totalPresentByDay[d - 1]++;
                                } else if (recordVal) {
                                    // truthy value = present
                                    status = 'P';
                                    studentPresent++;
                                    totalPresentByDay[d - 1]++;
                                } else {
                                    // falsy value = absent
                                    status = 'A';
                                    studentAbsent++;
                                    totalAbsentByDay[d - 1]++;
                                }
                            }
                        } else {
                            // No attendance record — treat as absent for past dates
                            status = 'A';
                            studentAbsent++;
                            totalAbsentByDay[d - 1]++;
                        }
                        row.push(status);
                    }
                }
                dayOfWeek = (dayOfWeek + 1) % 7;
            }
            
            row.push(studentPresent);
            row.push(studentAbsent);
            worksheetData.push(row);
        });
        
        // Add total rows (rows 47 and 48)
        const totalsRow = ['Total Present'];
        const absentTotalsRow = ['Total Absent'];
        
        dayOfWeek = startingDayOfWeek;
        for (let d = 1; d <= daysInMonth; d++) {
            const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
            if (dayOfWeek === 0) { // Sunday
                totalsRow.push('');
                absentTotalsRow.push('');
            } else if (monthHolidays[dateStr]) { // Holiday
                totalsRow.push('');
                absentTotalsRow.push('');
            } else {
                totalsRow.push(totalPresentByDay[d - 1] || 0);
                absentTotalsRow.push(totalAbsentByDay[d - 1] || 0);
            }
            dayOfWeek = (dayOfWeek + 1) % 7;
        }
        
        totalsRow.push('');
        totalsRow.push('');
        absentTotalsRow.push('');
        absentTotalsRow.push('');
        
        worksheetData.push(totalsRow);
        worksheetData.push(absentTotalsRow);
        
        // Add data to sheet
        ws['A1'] = {v: 'Name', t: 's'};
        for (let r = 0; r < worksheetData.length; r++) {
            for (let c = 0; c < worksheetData[r].length; c++) {
                const cellAddr = window.XLSX.utils.encode_cell({r: r, c: c});
                const cellVal = worksheetData[r][c];
                if (cellVal !== '') {
                    ws[cellAddr] = {v: cellVal, t: typeof cellVal === 'number' ? 'n' : 's'};
                }
            }
        }
        
        // Set sheet range
        ws['!ref'] = window.XLSX.utils.encode_range({
            s: {r: 0, c: 0},
            e: {r: worksheetData.length - 1, c: headerRow1.length - 1}
        });
        
        // Set column widths
        const colWidths = [{wch: 25}]; // Name column
        for (let i = 1; i < headerRow1.length; i++) {
            if (sundays.has(i)) {
                colWidths.push({wch: 5}); // Sunday columns narrower
            } else if (holidays.has(i)) {
                colWidths.push({wch: 7}); // Holiday columns slightly wider for "HOLIDAY" text
            } else {
                colWidths.push({wch: 8});
            }
        }
        ws['!cols'] = colWidths;
        
        // Apply formatting and styling
        for (let r = 0; r < worksheetData.length; r++) {
            for (let c = 0; c < headerRow1.length; c++) {
                const cellAddr = window.XLSX.utils.encode_cell({r: r, c: c});
                const cell = ws[cellAddr];
                if (!cell) ws[cellAddr] = {v: '', t: 's'};
                
                const cellToStyle = ws[cellAddr];
                
                // Header rows (0 and 1)
                if (r <= 1) {
                    cellToStyle.fill = {type: 'solid', fgColor: {rgb: 'D3D3D3'}};
                    cellToStyle.font = {bold: true, color: {rgb: '000000'}};
                    cellToStyle.alignment = {horizontal: 'center', vertical: 'center', wrapText: true};
                    cellToStyle.border = {
                        left: {style: 'thin'},
                        right: {style: 'thin'},
                        top: {style: 'thin'},
                        bottom: {style: 'thin'}
                    };
                }
                // Sunday columns (light grey background)
                else if (sundays.has(c)) {
                    cellToStyle.fill = {type: 'solid', fgColor: {rgb: 'E8E8E8'}};
                    cellToStyle.alignment = {horizontal: 'center', vertical: 'center'};
                    cellToStyle.border = {
                        left: {style: 'thin'},
                        right: {style: 'thin'},
                        top: {style: 'thin'},
                        bottom: {style: 'thin'}
                    };
                }
                // Holiday header columns (light blue background for header only)
                else if (r <= 1 && holidays.has(c)) {
                    cellToStyle.fill = {type: 'solid', fgColor: {rgb: 'B7DEE8'}};
                    cellToStyle.alignment = {horizontal: 'center', vertical: 'center'};
                    cellToStyle.border = {
                        left: {style: 'thin'},
                        right: {style: 'thin'},
                        top: {style: 'thin'},
                        bottom: {style: 'thin'}
                    };
                }
                // Data cells with p/a formatting (rows 3 onwards, before total rows)
                else if (r >= 2 && r < worksheetData.length - 2 && c > 0 && c < headerRow1.length - 2) {
                    const cellValue = cellToStyle.v;
                    
                    if (cellValue === 'P') {
                        cellToStyle.fill = {type: 'solid', fgColor: {rgb: 'C6EFCE'}};
                        cellToStyle.font = {bold: true, color: {rgb: '006100'}};
                    } else if (cellValue === 'A') {
                        cellToStyle.fill = {type: 'solid', fgColor: {rgb: 'FFC7CE'}};
                        cellToStyle.font = {bold: true, color: {rgb: '9C0006'}};
                    } else if (cellValue === 'OD') {
                        cellToStyle.fill = {type: 'solid', fgColor: {rgb: 'FFEB9C'}};
                        cellToStyle.font = {bold: true, color: {rgb: '9C6500'}};
                    } else if (cellValue === 'H') {
                        cellToStyle.fill = {type: 'solid', fgColor: {rgb: 'DDD9C4'}};
                        cellToStyle.font = {bold: true, color: {rgb: '806000'}};
                    }
                    
                    cellToStyle.alignment = {horizontal: 'center', vertical: 'center'};
                    cellToStyle.border = {
                        left: {style: 'thin'},
                        right: {style: 'thin'},
                        top: {style: 'thin'},
                        bottom: {style: 'thin'}
                    };
                }
                // Total rows
                else if (r >= worksheetData.length - 2) {
                    cellToStyle.fill = {type: 'solid', fgColor: {rgb: 'D9E1F2'}};
                    cellToStyle.font = {bold: true};
                    cellToStyle.alignment = {horizontal: 'center', vertical: 'center'};
                    cellToStyle.border = {
                        left: {style: 'thin'},
                        right: {style: 'thin'},
                        top: {style: 'thin'},
                        bottom: {style: 'thin'}
                    };
                }
                // Name column
                else if (c === 0) {
                    cellToStyle.alignment = {horizontal: 'left', vertical: 'center'};
                    cellToStyle.font = {bold: true};
                    cellToStyle.border = {
                        left: {style: 'thin'},
                        right: {style: 'thin'},
                        top: {style: 'thin'},
                        bottom: {style: 'thin'}
                    };
                }
                // Summary columns
                else if (c >= headerRow1.length - 2) {
                    cellToStyle.alignment = {horizontal: 'center', vertical: 'center'};
                    cellToStyle.font = {bold: true};
                    cellToStyle.fill = {type: 'solid', fgColor: {rgb: 'E2EFDA'}};
                    cellToStyle.border = {
                        left: {style: 'thin'},
                        right: {style: 'thin'},
                        top: {style: 'thin'},
                        bottom: {style: 'thin'}
                    };
                }
                // Default cell styling
                else {
                    cellToStyle.border = {
                        left: {style: 'thin'},
                        right: {style: 'thin'},
                        top: {style: 'thin'},
                        bottom: {style: 'thin'}
                    };
                }
            }
        }
        
        // Freeze panes (freeze first column and first two rows)
        ws['!freeze'] = {xSplit: 1, ySplit: 2};
        
        window.XLSX.utils.book_append_sheet(wb, ws, "Attendance");
        
        // Generate filename with month and year
        const monthNames = ['January', 'February', 'March', 'April', 'May', 'June',
                          'July', 'August', 'September', 'October', 'November', 'December'];
        const filename = `Attendance_${monthNames[monthNum - 1]}_${yearNum}.xlsx`;
        
        // Write the file
        window.XLSX.writeFile(wb, filename);
        showNotification(`Attendance report exported successfully for ${monthNames[monthNum - 1]} ${yearNum}!`, 'success');
        
    } catch (error) {
        console.error('Export error:', error);
        showNotification('Error generating attendance report: ' + error.message, 'error');
    }
}

function downloadCSV(content, filename) {
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

// Analytics Functions
function initializeAnalytics() {
    const toggleBtn = document.getElementById('toggleAnalyticsBtn');
    if (toggleBtn) {
        toggleBtn.addEventListener('click', function() {
            const container = document.getElementById('analyticsContainer');
            const isVisible = container.style.display !== 'none';
            container.style.display = isVisible ? 'none' : 'block';
            toggleBtn.textContent = isVisible ?
                '👁️ Show Analytics' :
                '🙈 Hide Analytics';
            if (!isVisible) {
                updateAttendanceAnalytics();
            }
        });
    }
}

function updateAttendanceAnalytics() {
    // Get selected filters
    const selectedDept = document.getElementById('departmentFilter').value;
    const selectedYear = document.getElementById('yearFilter').value;

    // Filter attendance data by department and year if selected
    const filteredAttendance = attendanceData.filter(record => {
        const student = studentsData.find(s => s.rollNo === record.rollNo);
        if (!student) return false;
        const matchesDept = !selectedDept || student.department === selectedDept;
        const matchesYear = !selectedYear || student.year === selectedYear;
        return matchesDept && matchesYear;
    });

    const filteredStudents = studentsData.filter(student => {
        const matchesDept = !selectedDept || student.department === selectedDept;
        const matchesYear = !selectedYear || student.year === selectedYear;
        return matchesDept && matchesYear;
    });

    // Generate analytics data
    const deptStats = generateDepartmentStats(filteredAttendance, filteredStudents);
    const yearStats = generateYearStats(filteredAttendance, filteredStudents);

    // Update charts
    updateDepartmentChart(deptStats);
    updateYearChart(yearStats);
    updateDepartmentRateChart(deptStats);
    updateYearRateChart(yearStats);
}

function generateDepartmentStats(attendanceRecords, students) {
    const depts = {};

    // Initialize departments
    students.forEach(student => {
        if (!depts[student.department]) {
            depts[student.department] = { present: 0, absent: 0, total: 0 };
        }
        depts[student.department].total++;
    });

    // Count present students
    attendanceRecords.forEach(record => {
        const student = students.find(s => s.rollNo === record.rollNo);
        if (student && depts[student.department]) {
            depts[student.department].present++;
        }
    });

    // Calculate absent count
    Object.keys(depts).forEach(dept => {
        depts[dept].absent = depts[dept].total - depts[dept].present;
    });

    return depts;
}

function generateYearStats(attendanceRecords, students) {
    const years = {};

    // Initialize years
    students.forEach(student => {
        if (!years[student.year]) {
            years[student.year] = { present: 0, absent: 0, total: 0 };
        }
        years[student.year].total++;
    });

    // Count present students
    attendanceRecords.forEach(record => {
        const student = students.find(s => s.rollNo === record.rollNo);
        if (student && years[student.year]) {
            years[student.year].present++;
        }
    });

    // Calculate absent count
    Object.keys(years).forEach(year => {
        years[year].absent = years[year].total - years[year].present;
    });

    return years;
}

function updateDepartmentChart(deptStats) {
    const ctx = document.getElementById('deptChart');
    if (!ctx) return;

    const labels = Object.keys(deptStats).sort();
    const presentData = labels.map(dept => deptStats[dept].present);
    const absentData = labels.map(dept => deptStats[dept].absent);

    if (charts.deptChart) {
        charts.deptChart.destroy();
    }

    charts.deptChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [
                {
                    label: 'Present',
                    data: presentData,
                    backgroundColor: '#28a745',
                    borderColor: '#218838',
                    borderWidth: 1
                },
                {
                    label: 'Absent',
                    data: absentData,
                    backgroundColor: '#dc3545',
                    borderColor: '#c82333',
                    borderWidth: 1
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: { stepSize: 1 }
                }
            },
            plugins: {
                legend: {
                    position: 'top',
                    labels: {
                        padding: 15,
                        font: { size: 12 }
                    }
                }
            }
        }
    });
}

function updateYearChart(yearStats) {
    const ctx = document.getElementById('yearChart');
    if (!ctx) return;

    const labels = Object.keys(yearStats).sort();
    const presentData = labels.map(year => yearStats[year].present);
    const absentData = labels.map(year => yearStats[year].absent);

    if (charts.yearChart) {
        charts.yearChart.destroy();
    }

    charts.yearChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels.map(y => 'Year ' + y),
            datasets: [
                {
                    label: 'Present',
                    data: presentData,
                    backgroundColor: '#28a745',
                    borderColor: '#218838',
                    borderWidth: 1
                },
                {
                    label: 'Absent',
                    data: absentData,
                    backgroundColor: '#dc3545',
                    borderColor: '#c82333',
                    borderWidth: 1
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: { stepSize: 1 }
                }
            },
            plugins: {
                legend: {
                    position: 'top',
                    labels: {
                        padding: 15,
                        font: { size: 12 }
                    }
                }
            }
        }
    });
}

function updateDepartmentRateChart(deptStats) {
    const ctx = document.getElementById('deptRateChart');
    if (!ctx) return;

    const labels = Object.keys(deptStats).sort();
    const rateData = labels.map(dept => {
        const total = deptStats[dept].total;
        return total > 0 ? Math.round((deptStats[dept].present / total) * 100) : 0;
    });

    if (charts.deptRateChart) {
        charts.deptRateChart.destroy();
    }

    charts.deptRateChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: 'Attendance Rate (%)',
                data: rateData,
                borderColor: '#667eea',
                backgroundColor: 'rgba(102, 126, 234, 0.1)',
                borderWidth: 2,
                fill: true,
                tension: 0.4,
                pointRadius: 5,
                pointBackgroundColor: '#667eea',
                pointBorderColor: '#fff',
                pointBorderWidth: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                y: {
                    beginAtZero: true,
                    max: 100,
                    ticks: { callback: value => value + '%' }
                }
            },
            plugins: {
                legend: {
                    position: 'top',
                    labels: {
                        padding: 15,
                        font: { size: 12 }
                    }
                }
            }
        }
    });
}

function updateYearRateChart(yearStats) {
    const ctx = document.getElementById('yearRateChart');
    if (!ctx) return;

    const labels = Object.keys(yearStats).sort();
    const rateData = labels.map(year => {
        const total = yearStats[year].total;
        return total > 0 ? Math.round((yearStats[year].present / total) * 100) : 0;
    });

    if (charts.yearRateChart) {
        charts.yearRateChart.destroy();
    }

    charts.yearRateChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels.map(y => 'Year ' + y),
            datasets: [{
                label: 'Attendance Rate (%)',
                data: rateData,
                borderColor: '#764ba2',
                backgroundColor: 'rgba(118, 75, 162, 0.1)',
                borderWidth: 2,
                fill: true,
                tension: 0.4,
                pointRadius: 5,
                pointBackgroundColor: '#764ba2',
                pointBorderColor: '#fff',
                pointBorderWidth: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                y: {
                    beginAtZero: true,
                    max: 100,
                    ticks: { callback: value => value + '%' }
                }
            },
            plugins: {
                legend: {
                    position: 'top',
                    labels: {
                        padding: 15,
                        font: { size: 12 }
                    }
                }
            }
        }
    });
}

// Report Functions
function generateStudentReport() {
    exportStudents();
}

function generateAttendanceReport() {
    const selectedDate = document.getElementById('attendanceDate').value;
    if (!selectedDate) {
        showNotification('Please select a date for the attendance report', 'warning');
        return;
    }
    exportAttendance();
}

function generateAnalyticsReport() {
    // Generate comprehensive analytics report
    const report = {
        totalStudents: studentsData.length,
        todayAttendance: document.getElementById('presentToday').textContent,
        attendanceRate: document.getElementById('attendanceRate').textContent,
        generatedAt: new Date().toISOString()
    };

    const csvContent = [
        ['Metric', 'Value'],
        ['Total Students', report.totalStudents],
        ['Today\'s Attendance', report.todayAttendance],
        ['Attendance Rate', report.attendanceRate],
        ['Generated At', new Date(report.generatedAt).toLocaleString()]
    ].map(row => row.join(',')).join('\n');

    downloadCSV(csvContent, 'analytics_report.csv');
    showNotification('Analytics report generated successfully!', 'success');
}

// Settings Functions
function saveOTPSettings() {
    const otpLength = document.getElementById('otpLength').value;
    const otpValidity = document.getElementById('otpValidity').value;

    const settings = {
        otpLength: parseInt(otpLength),
        otpValidity: parseInt(otpValidity)
    };

    localStorage.setItem('adminSettings', JSON.stringify(settings));

    // Save to Firebase for persistence
    const settingsRef = ref(database, 'adminSettings');
    set(settingsRef, settings)
        .then(() => {
            showNotification('OTP settings saved successfully!', 'success');
            logActivity('Settings Updated', 'OTP settings modified');
        })
        .catch((error) => {
            showNotification('Error saving settings: ' + error.message, 'error');
        });
}

function backupData() {
    // Create a comprehensive backup of all data
    const backup = {
        students: studentsData,
        attendance: attendanceData,
        admins: [],
        settings: JSON.parse(localStorage.getItem('adminSettings') || '{}'),
        timestamp: new Date().toISOString()
    };

    // Get admins data
    const adminsRef = ref(database, 'admins');
    get(adminsRef).then((snapshot) => {
        if (snapshot.exists()) {
            snapshot.forEach((childSnapshot) => {
                backup.admins.push(childSnapshot.val());
            });
        }

        const jsonContent = JSON.stringify(backup, null, 2);
        const blob = new Blob([jsonContent], { type: 'application/json;charset=utf-8;' });
        const link = document.createElement('a');
        const url = URL.createObjectURL(blob);
        const today = new Date();
        const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
        link.setAttribute('href', url);
        link.setAttribute('download', `backup_${todayStr}.json`);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);

        showNotification('Data backup completed successfully!', 'success');
        logActivity('Data Backup', 'System data backup created');
    });
}

function clearOldData() {
    const confirmClear = confirm('This will delete attendance records older than 30 days.\n' +
        'If there are none, you can choose to wipe all data instead.\n' +
        'This action cannot be undone. Proceed?');
    if (!confirmClear) return;

    // Clear attendance records older than 30 days
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - 30);

    const attendanceRef = ref(database, 'attendance');
    get(attendanceRef).then((snapshot) => {
        if (snapshot.exists()) {
            const updates = {};
            snapshot.forEach((childSnapshot) => {
                const date = childSnapshot.key;
                if (new Date(date) < cutoffDate) {
                    updates[date] = null; // Mark for deletion
                }
            });

            if (Object.keys(updates).length > 0) {
                update(attendanceRef, updates)
                    .then(() => {
                        showNotification(`Cleared ${Object.keys(updates).length} old attendance records`, 'success');
                        logActivity('Data Cleanup', `Cleared ${Object.keys(updates).length} old records`);
                    })
                    .catch((error) => {
                        showNotification('Error clearing old data: ' + error.message, 'error');
                    });
            } else {
                // no old records, prompt for full wipe
                if (confirm('No records older than 30 days were found.\n' +
                            'Would you like to delete all attendance data instead?')) {
                    remove(attendanceRef)
                        .then(() => {
                            showNotification('All attendance data has been cleared.', 'success');
                            logActivity('Data Cleanup', 'Cleared all attendance records');
                        })
                        .catch((error) => {
                            showNotification('Error clearing all data: ' + error.message, 'error');
                        });
                } else {
                    showNotification('No old records to clear', 'info');
                }
            }
        }
    });
}

/**
 * Permanently remove all attendance records so all students' counts reset to zero.
 * This deletes the entire `attendance` tree from Firebase. Confirmation required.
 */
function resetAttendanceCounts() {
    const confirmReset = confirm('This will permanently DELETE all attendance records and reset all attendance counts to zero for every student. This cannot be undone. Proceed?');
    if (!confirmReset) return;

    const attendanceRef = ref(database, 'attendance');
    remove(attendanceRef)
        .then(() => {
            showNotification('All attendance records removed — counts reset to zero', 'success');
            logActivity('Reset Attendance', 'All attendance records deleted via Settings');
            // Refresh views
            try { loadAttendanceData(); } catch (e) {}
            try { updateAttendanceAnalytics(); } catch (e) {}
        })
        .catch((error) => {
            showNotification('Error resetting attendance: ' + (error.message || error), 'error');
            console.error('resetAttendanceCounts error', error);
        });
}


// ---------------------------------------------------------------------------
// FILTERED ATTENDANCE CLEANUP
// ---------------------------------------------------------------------------

/**
 * Remove attendance entries for students matching selected department/year.
 */
function clearAttendanceByDeptYear() {
    const dept = document.getElementById('cleanupDeptFilter').value;
    const year = document.getElementById('cleanupYearFilter').value;
    if (!dept && !year) {
        alert('Please select a department or year filter before clearing.');
        return;
    }
    if (!confirm(`Delete attendance for ${dept||'all departments'} ${year||'all years'}? This cannot be undone.`)) {
        return;
    }
    const attendanceRef = ref(database, 'attendance');
    get(attendanceRef).then(snapshot => {
        if (!snapshot.exists()) {
            showNotification('No attendance data found', 'info');
            return;
        }
        const updates = {};
        snapshot.forEach(dateSnap => {
            const date = dateSnap.key;
            dateSnap.forEach(recSnap => {
                const rec = recSnap.val();
                const studentId = rec.id || rec.rollNo;
                const stud = studentsData.find(s => s.id === studentId || s.rollNo === studentId);
                if (stud) {
                    const matchesDept = !dept || normalizeDept(stud.department) === normalizeDept(dept);
                    const matchesYear = !year || normalizeYear(stud.year) === normalizeYear(year);
                    if (matchesDept && matchesYear) {
                        updates[`${date}/${recSnap.key}`] = null;
                    }
                }
            });
        });
        const count = Object.keys(updates).length;
        if (count === 0) {
            showNotification('No matching attendance records found', 'info');
            return;
        }
        update(attendanceRef, updates)
            .then(() => {
                showNotification(`Cleared ${count} matching attendance records`, 'success');
                logActivity('Data Cleanup', `Cleared ${count} records for dept=${dept} year=${year}`);
                loadAttendanceData();
                updateAttendanceAnalytics();
            })
            .catch(err => {
                showNotification('Error clearing filtered attendance: ' + err.message, 'error');
            });
    });
}

// ---------------------------------------------------------------------------
// HOLIDAY FLAG SUPPORT
// ---------------------------------------------------------------------------

/**
 * Determine if given date is marked as holiday in the database.
 * Returns a promise resolving to boolean.
 */

/**
 * Determine whether the provided ISO date string falls on a Sunday.
 * @param {string} date - yyyy-mm-dd
 * @returns {boolean}
 */
function isSunday(date) {
    const d = new Date(date);
    if (isNaN(d)) return false;
    return d.getDay() === 0; // Sunday == 0
}

/**
 * Check if a date is marked in the holidays node.  Returns a promise
 * that resolves true for either an explicit holiday or a Sunday.
 */
function isNonWorkingDay(date) {
    if (isSunday(date)) {
        return Promise.resolve(true);
    }
    return checkHoliday(date);
}

function checkHoliday(date) {
    const holRef = ref(database, `holidays/${date}`);
    return get(holRef).then(snap => snap.exists() && snap.val() === true).catch(() => false);
}

/**
 * Update the holiday toggle button and attendance UI based on selected date.
 */
function updateHolidayUI() {
    const date = document.getElementById('attendanceDate').value;
    const markHolidayBtn = document.getElementById('markHolidayBtn');
    const markWorkingDayBtn = document.getElementById('markWorkingDayBtn');
    const statusEl = document.getElementById('attendanceStatusText');
    
    if (!date || !markHolidayBtn || !markWorkingDayBtn) return;
    
    // clear previous message
    if (statusEl) statusEl.textContent = '';
    
    const day = new Date(date).getDay();
    if (day === 0) {
        // sunday: treat as automatic holiday
        markHolidayBtn.classList.remove('active');
        markWorkingDayBtn.classList.remove('active');
        markHolidayBtn.disabled = true;
        markWorkingDayBtn.disabled = true;
        if (statusEl) statusEl.textContent = `📅 ${date} falls on a Sunday – non‑working day`;
        const tb = document.getElementById('attendanceTableBody');
        if (tb) tb.innerHTML = '<tr><td colspan="6" class="empty-state">Sunday - no attendance to display</td></tr>';
        return;
    }
    
    // enable buttons now that we know it's not a weekend
    markHolidayBtn.disabled = false;
    markWorkingDayBtn.disabled = false;
    
    checkHoliday(date).then(isHol => {
        // Update button states
        if (isHol) {
            markHolidayBtn.classList.add('active');
            markWorkingDayBtn.classList.remove('active');
            if (statusEl) statusEl.textContent = `📅 ${date} is marked as a HOLIDAY`;
            // Disable attendance table and show message
            const tb = document.getElementById('attendanceTableBody');
            if (tb) tb.innerHTML = '<tr><td colspan="6" class="empty-state">Holiday - no attendance to display</td></tr>';
        } else {
            markWorkingDayBtn.classList.add('active');
            markHolidayBtn.classList.remove('active');
            if (statusEl) statusEl.textContent = `📅 ${date} is a WORKING DAY`;
            loadAttendanceData(); // refresh normally
        }
    });
}

/**
 * Mark the selected date as a holiday
 */
function markAsHoliday() {
    console.log('[ATTENDANCE] markAsHoliday clicked');
    const date = document.getElementById('attendanceDate').value;
    if (!date) { 
        showNotification('Select a date first', 'warning'); 
        return; 
    }
    
    checkHoliday(date).then(isHol => {
        if (isHol) {
            showNotification(`${date} is already marked as a holiday`, 'info');
            return;
        }
        
        if (!confirm(`Mark ${date} as a holiday?`)) return;
        
        const holRef = ref(database, `holidays/${date}`);
        set(holRef, true).then(() => {
            showNotification(`${date} is now marked as a holiday.`, 'success');
            updateHolidayUI();
        }).catch(err => {
            showNotification('Error marking holiday: ' + err.message, 'error');
        });
    });
}

/**
 * Mark the selected date as a working day
 */
function markAsWorkingDay() {
    console.log('[ATTENDANCE] markAsWorkingDay clicked');
    const date = document.getElementById('attendanceDate').value;
    if (!date) { 
        showNotification('Select a date first', 'warning'); 
        return; 
    }
    
    checkHoliday(date).then(isHol => {
        if (!isHol) {
            showNotification(`${date} is already marked as a working day`, 'info');
            return;
        }
        
        if (!confirm(`Mark ${date} as a working day?`)) return;
        
        const holRef = ref(database, `holidays/${date}`);
        remove(holRef).then(() => {
            showNotification(`${date} is now marked as a working day.`, 'success');
            updateHolidayUI();
        }).catch(err => {
            showNotification('Error marking working day: ' + err.message, 'error');
        });
    });
}

/**
 * Update the settings holiday UI based on selected date.
 */
function updateSettingsHolidayUI() {
    const date = document.getElementById('settingsHolidayDate').value;
    const markHolidayBtn = document.getElementById('settingsMarkHolidayBtn');
    const markWorkingDayBtn = document.getElementById('settingsMarkWorkingDayBtn');
    const statusText = document.getElementById('holidayStatusText');
    
    if (!date || !markHolidayBtn || !markWorkingDayBtn || !statusText) return;
    
    // if sunday update immediately
    if (isSunday(date)) {
        markHolidayBtn.classList.remove('active');
        markWorkingDayBtn.classList.remove('active');
        statusText.textContent = `📅 ${date} is a Sunday (weekend)`;
        statusText.style.color = '#ffa94d';
        return;
    }
    
    checkHoliday(date).then(isHol => {
        // Update button states
        if (isHol) {
            markHolidayBtn.classList.add('active');
            markWorkingDayBtn.classList.remove('active');
            statusText.textContent = `📅 ${date} is marked as a HOLIDAY`;
            statusText.style.color = '#ff6b6b';
        } else {
            markWorkingDayBtn.classList.add('active');
            markHolidayBtn.classList.remove('active');
            statusText.textContent = `📅 ${date} is marked as a WORKING DAY`;
            statusText.style.color = '#51cf66';
        }
    });
}

/**
 * Mark the selected date as a holiday from settings
 */
function settingsMarkAsHoliday() {
    console.log('[SETTINGS] settingsMarkAsHoliday clicked');
    const date = document.getElementById('settingsHolidayDate').value;
    if (!date) { 
        showNotification('Select a date first', 'warning'); 
        return; 
    }
    
    checkHoliday(date).then(isHol => {
        if (isHol) {
            showNotification(`${date} is already marked as a holiday`, 'info');
            return;
        }
        
        if (!confirm(`Mark ${date} as a holiday?`)) return;
        
        const holRef = ref(database, `holidays/${date}`);
        set(holRef, true).then(() => {
            showNotification(`${date} is now marked as a holiday.`, 'success');
            updateSettingsHolidayUI();
        }).catch(err => {
            showNotification('Error marking holiday: ' + err.message, 'error');
        });
    });
}

/**
 * Mark the selected date as a working day from settings
 */
function settingsMarkAsWorkingDay() {
    console.log('[SETTINGS] settingsMarkAsWorkingDay clicked');
    const date = document.getElementById('settingsHolidayDate').value;
    if (!date) { 
        showNotification('Select a date first', 'warning'); 
        return; 
    }
    
    checkHoliday(date).then(isHol => {
        if (!isHol) {
            showNotification(`${date} is already marked as a working day`, 'info');
            return;
        }
        
        if (!confirm(`Mark ${date} as a working day?`)) return;
        
        const holRef = ref(database, `holidays/${date}`);
        remove(holRef).then(() => {
            showNotification(`${date} is now marked as a working day.`, 'success');
            updateSettingsHolidayUI();
        }).catch(err => {
            showNotification('Error marking working day: ' + err.message, 'error');
        });
    });
}

// ---------------------------------------------------------------------------

/**
 * Ensure one purge of old data runs at most once per day. Writes timestamp under
 * adminSettings/lastPurge so subsequent loads skip until 24h later.
 */
function maybeRunScheduledPurge() {
    const settingsRef = ref(database, 'adminSettings/lastPurge');
    get(settingsRef).then(snap => {
        const last = snap.exists() ? new Date(snap.val()) : null;
        const now = new Date();
        if (!last || (now - last) > 24 * 60 * 60 * 1000) {
            clearOldData();
            set(settingsRef, now.toISOString()).catch(() => {});
        }
    }).catch(err => {
        console.warn('Scheduled purge check failed', err);
    });
}

// Notification Functions
function showNotification(message, type = 'info') {
    const notification = document.getElementById('notification');
    const notificationIcon = document.getElementById('notificationIcon');
    const notificationMessage = document.getElementById('notificationMessage');

    // Set icon based on type
    const icons = {
        success: '<i class="fas fa-check-circle"></i>',
        error: '<i class="fas fa-exclamation-circle"></i>',
        warning: '<i class="fas fa-exclamation-triangle"></i>',
        info: '<i class="fas fa-info-circle"></i>'
    };

    notificationIcon.innerHTML = icons[type] || icons.info;
    notificationMessage.textContent = message;

    // Add type class for styling
    notification.className = `notification ${type}`;

    notification.style.display = 'block';

    // Auto-hide after 5 seconds
    setTimeout(() => {
        closeNotification();
    }, 5000);
}

function closeNotification() {
    document.getElementById('notification').style.display = 'none';
}

// Logout Function
function logout() {
    localStorage.removeItem('currentAdminEmail');
    localStorage.removeItem('uid');
    localStorage.removeItem('userType');
    localStorage.removeItem('currentOTP');
    localStorage.removeItem('otpTimestamp');
    localStorage.removeItem('otpAttempts');

    if (otpTimer) clearInterval(otpTimer);

    // Sign out from Firebase Auth
    signOut(auth).then(() => {
        window.location.href = 'auth.html';
    });
}

// Load admin settings on startup
function loadAdminSettings() {
    const settingsRef = ref(database, 'adminSettings');
    get(settingsRef).then((snapshot) => {
        if (snapshot.exists()) {
            const settings = snapshot.val();
            localStorage.setItem('adminSettings', JSON.stringify(settings));

            // Update form values
            document.getElementById('otpLength').value = settings.otpLength || 6;
            document.getElementById('otpValidity').value = settings.otpValidity || 3;
        }
    });
}

// Initialize settings on load
loadAdminSettings();

// Export functions to global scope for onclick handlers in HTML
window.editAttendance = editAttendance;
window.saveAttendanceEdit = saveAttendanceEdit;
window.viewStudentDetails = viewStudentDetails;
window.openAddStudentModal = openAddStudentModal;
window.openAddAdminModal = openAddAdminModal;
window.closeModal = closeModal;
window.closeAddStudentModal = closeAddStudentModal;
window.closeAddAdminModal = closeAddAdminModal;
window.loadStudentsData = loadStudentsData;
window.loadAttendanceData = loadAttendanceData;
window.showNotification = showNotification;
window.bulkUpdateStudentYears = bulkUpdateStudentYears;
// expose some helpers for inline handlers (modules aren't global)
window.markAsWorkingDay = markAsWorkingDay;
window.markAsHoliday = markAsHoliday;
window.settingsMarkAsWorkingDay = settingsMarkAsWorkingDay;
window.settingsMarkAsHoliday = settingsMarkAsHoliday;
