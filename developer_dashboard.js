// Firebase imports
import { initializeApp } from 'https://www.gstatic.com/firebasejs/9.22.0/firebase-app.js';
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, signInAnonymously } from 'https://www.gstatic.com/firebasejs/9.22.0/firebase-auth.js';
import { getDatabase, ref, set, get, push, update, remove, onValue } from 'https://www.gstatic.com/firebasejs/9.22.0/firebase-database.js';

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
let currentUser = null;
let projectsData = [];
let tasksData = [];
let apisData = [];
let charts = {};
let activityLog = [];

// DOM Content Loaded
document.addEventListener('DOMContentLoaded', function() {
    initializeDeveloperDashboard();
    setupEventListeners();
    loadDashboardData();
    checkDeveloperAuth();
    // show welcome if not seen before
    maybeShowWelcome();
});

// show a simple welcome dialog once per browser
function maybeShowWelcome() {
    const key = 'seenWelcome_' + (localStorage.getItem('userType') || '');
    if (!localStorage.getItem(key)) {
        const modal = document.getElementById('welcomeModal');
        if (modal) modal.style.display = 'block';
    }
}

// Initialize Developer Dashboard
function initializeDeveloperDashboard() {
    console.log('[DEV DASH] Initializing...');
    // Attempt to use developer credentials from localStorage (devEmail/devPassword)
    ensureDeveloperAuth().then((ok) => {
        if (!ok) {
            console.warn('[DEV DASH] No stored developer credentials found, attempting anonymous sign-in');
            // Try anonymous sign-in so RTDB rules that require "auth != null" succeed.
            try {
                signInAnonymously(getAuth(app)).then((cred) => {
                    currentUser = { email: 'anonymous', uid: cred.user.uid, name: 'Anonymous' };
                    localStorage.setItem('currentDeveloperEmail', 'anonymous');
                    localStorage.setItem('userType', 'developer');
                    console.log('[DEV DASH] Signed in anonymously for read access, uid=', cred.user.uid);
                    // proceed to load data after anonymous auth
                    loadDeveloperProfile();
                    loadAttendanceSettings();
                    initAllowedWifiListener();
                    initializeCharts();
                    loadDashboardData();
                }).catch((anonErr) => {
                    console.warn('[DEV DASH] Anonymous sign-in failed, continuing in offline mode', anonErr);
                    // Fallback to a local developer stub for UI only (no DB reads)
                    // Fallback local stub (no real credentials). Use neutral placeholder email.
                    currentUser = { email: 'developer@example.com', uid: 'local-stub', name: 'Developer' };
                    localStorage.setItem('currentDeveloperEmail', 'developer@example.com');
                    localStorage.setItem('userType', 'developer');
                    loadDeveloperProfile();
                    loadAttendanceSettings();
                    initializeCharts();
                    loadDashboardData();
                });
                return;
            } catch (e) {
                console.warn('[DEV DASH] Anonymous sign-in exception', e);
            }
        }

        // If developer auth was successful (ok==true) continue normal initialization
        console.log('[DEV DASH] Developer auth successful');
        loadDeveloperProfile();
        loadAttendanceSettings();
        initAllowedWifiListener();
        initializeCharts();
        loadDashboardData();

        // Set up sidebar
        const sidebar = document.getElementById('sidebar');
        if (sidebar) {
            sidebar.style.display = 'block';
        }
    }).catch((err) => {
        console.error('Developer auth init error', err);
    });
}

// Try to create/sign-in developer account from localStorage credentials
async function ensureDeveloperAuth() {
    try {
        // First check if developer is already logged in from auth.html
        const currentDeveloperEmail = localStorage.getItem('currentDeveloperEmail');
        const currentDeveloperUid = localStorage.getItem('currentDeveloperUid');
        const userType = localStorage.getItem('userType');
        
        if (userType === 'developer' && currentDeveloperEmail && currentDeveloperUid) {
            // Developer already logged in via auth.html
            currentUser = { 
                email: currentDeveloperEmail, 
                uid: currentDeveloperUid, 
                name: currentDeveloperEmail 
            };
            console.log('[DEV DASH] Using existing developer session:', currentDeveloperEmail);
            return true;
        }
        
        // Fallback: Try to create/sign-in with devEmail/devPassword if they exist
        const email = localStorage.getItem('devEmail');
        const password = localStorage.getItem('devPassword');
        if (!email || !password) return false;
        
        const authInst = getAuth(app);
        try {
            await createUserWithEmailAndPassword(authInst, email, password);
        } catch (e) {
            // Ignore if user already exists; log other errors
            if (e.code !== 'auth/email-already-in-use') console.warn('createUser error', e);
        }
        try {
            const cred = await signInWithEmailAndPassword(authInst, email, password);
            currentUser = { email: cred.user.email, uid: cred.user.uid, name: cred.user.email };
            localStorage.setItem('currentDeveloperEmail', cred.user.email);
            localStorage.setItem('userType', 'developer');
            return true;
        } catch (signErr) {
            console.warn('signInWithEmailAndPassword failed', signErr);
            return false;
        }
    } catch (err) {
        console.error('ensureDeveloperAuth error', err);
        return false;
    }
}

// Check Developer Authentication
function checkDeveloperAuth() {
    // TEMPORARY: Disabled for testing
    const userType = localStorage.getItem('userType');
    if (userType !== 'developer') {
        // window.location.href = 'auth.html';
    }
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
    document.getElementById('newProjectBtn').addEventListener('click', openAddProjectModal);
    document.getElementById('profileBtn').addEventListener('click', openProfileModal);

    // Modal close buttons
    document.querySelectorAll('.close').forEach(closeBtn => {
        closeBtn.addEventListener('click', (e) => {
            if (closeBtn.closest('#welcomeModal')) {
                const key = 'seenWelcome_' + (localStorage.getItem('userType') || '');
                localStorage.setItem(key, '1');
            }
            closeModal();
        });
    });
    // welcome close button
    const welcomeClose = document.getElementById('welcomeModalCloseBtn');
    if (welcomeClose) {
        welcomeClose.addEventListener('click', () => {
            const key = 'seenWelcome_' + (localStorage.getItem('userType') || '');
            localStorage.setItem(key,'1');
            closeModal();
        });
    }

    // Form submissions
    document.getElementById('addProjectForm').addEventListener('submit', addProject);
    document.getElementById('addTaskForm').addEventListener('submit', addTask);
    document.getElementById('addAdminForm').addEventListener('submit', addAdmin);
    document.getElementById('editAdminForm').addEventListener('submit', editAdmin);
    document.getElementById('profileForm').addEventListener('submit', updateProfile);

    // Device Binding form
    const bindDeviceForm = document.getElementById('bindDeviceForm');
    if (bindDeviceForm) bindDeviceForm.addEventListener('submit', handleBindDevice);
    const searchStudentBtn = document.getElementById('searchStudentBtn');
    if (searchStudentBtn) searchStudentBtn.addEventListener('click', searchStudent);
    const unbindByStudentForm = document.getElementById('unbindByStudentForm');
    if (unbindByStudentForm) unbindByStudentForm.addEventListener('submit', handleUnbindByStudent);

    // Page buttons
    document.getElementById('addProjectBtn').addEventListener('click', openAddProjectModal);
    document.getElementById('addTaskBtn').addEventListener('click', openAddTaskModal);
    document.getElementById('addAdminBtn').addEventListener('click', openAddAdminModal);
    document.getElementById('addApiBtn').addEventListener('click', showNotification.bind(null, 'API feature coming soon', 'info'));
    document.getElementById('addDocBtn').addEventListener('click', showNotification.bind(null, 'Documentation feature coming soon', 'info'));

    // Attendance settings
    const saveBtn = document.getElementById('saveAttendanceSettings');
    if (saveBtn) saveBtn.addEventListener('click', saveAttendanceSettings);
    const clearBtn = document.getElementById('clearAttendanceSettings');
    if (clearBtn) clearBtn.addEventListener('click', clearAttendanceSettings);
    const setDevBtn = document.getElementById('setDevCredentials');
    if (setDevBtn) setDevBtn.addEventListener('click', setDevCredentials);
    const clearDevBtn = document.getElementById('clearDevCredentials');
    if (clearDevBtn) clearDevBtn.addEventListener('click', clearDevCredentials);
    const addAllowedIpBtn = document.getElementById('addAllowedIpBtn');
    if (addAllowedIpBtn) addAllowedIpBtn.addEventListener('click', addAllowedIp);
    const addAllowedSubnetBtn = document.getElementById('addAllowedSubnetBtn');
    if (addAllowedSubnetBtn) addAllowedSubnetBtn.addEventListener('click', addAllowedSubnet);

    // Filters
    document.getElementById('searchTasks').addEventListener('input', filterTasks);
    document.getElementById('statusFilter').addEventListener('change', filterTasks);
    document.getElementById('priorityFilter').addEventListener('change', filterTasks);

    // Close notification
    document.getElementById('closeNotification').addEventListener('click', closeNotification);

    // Click outside modal to close
    window.addEventListener('click', (e) => {
        if (e.target.classList.contains('modal')) {
            closeModal();
        }
    });
}

// Allowed WiFi management (stored under adminSettings/allowedWifiIPs)
function encodeIpKey(ip) {
    return ip.replace(/\./g, '_').replace(/:/g, '_').replace(/%/g, '_');
}

function renderAllowedIpList(mapObj) {
    const listEl = document.getElementById('allowedWifiList');
    if (!listEl) return;
    listEl.innerHTML = '';
    const ips = [];
    if (mapObj) {
        Object.keys(mapObj).forEach(k => {
            const val = mapObj[k];
            if (val) ips.push(val);
        });
    }
    if (ips.length === 0) {
        listEl.innerHTML = '<li><em>No allowed IPs configured</em></li>';
        return;
    }
    ips.forEach(ip => {
        const li = document.createElement('li');
        li.style.display = 'flex';
        li.style.justifyContent = 'space-between';
        li.style.alignItems = 'center';
        li.style.marginBottom = '6px';
        const span = document.createElement('span');
        span.textContent = ip;
        const btn = document.createElement('button');
        btn.className = 'btn btn-small btn-danger';
        btn.textContent = 'Remove';
        btn.addEventListener('click', () => removeAllowedIp(ip));
        li.appendChild(span);
        li.appendChild(btn);
        listEl.appendChild(li);
    });
}

function renderAllowedSubnetList(mapObj) {
    const listEl = document.getElementById('allowedSubnetList');
    if (!listEl) return;
    listEl.innerHTML = '';
    const subs = [];
    if (mapObj) {
        Object.keys(mapObj).forEach(k => {
            const val = mapObj[k];
            if (val) subs.push(val);
        });
    }
    if (subs.length === 0) {
        listEl.innerHTML = '<li><em>No allowed subnets configured</em></li>';
        return;
    }
    subs.forEach(s => {
        const li = document.createElement('li');
        li.style.display = 'flex';
        li.style.justifyContent = 'space-between';
        li.style.alignItems = 'center';
        li.style.marginBottom = '6px';
        const span = document.createElement('span');
        span.textContent = s;
        const btn = document.createElement('button');
        btn.className = 'btn btn-small btn-danger';
        btn.textContent = 'Remove';
        btn.addEventListener('click', () => removeAllowedSubnet(s));
        li.appendChild(span);
        li.appendChild(btn);
        listEl.appendChild(li);
    });
}

function addAllowedIp() {
    const input = document.getElementById('allowedWifiIpInput');
    if (!input) return;
    const ip = input.value.trim();
    if (!ip) { showNotification('Enter an IP to add', 'error'); return; }
    // Basic validation (allow ipv4 and ipv6-ish strings)
    if (!/^([0-9]{1,3}(\.[0-9]{1,3}){3}|[a-fA-F0-9:]+)$/.test(ip)) {
        showNotification('Invalid IP format', 'error');
        return;
    }

    const key = encodeIpKey(ip);
    const updates = {};
    updates['adminSettings/allowedWifiIPs/' + key] = ip;
    update(ref(database), updates).then(() => {
        input.value = '';
        showNotification('IP added to allowlist', 'success');
        logActivity('Allowed IP Added', `Added allowed IP ${ip}`);
    }).catch(err => {
        console.error('addAllowedIp error', err);
        showNotification('Failed to add IP: ' + err.message, 'error');
    });
}

function removeAllowedIp(ip) {
    if (!confirm('Remove IP from allowlist? ' + ip)) return;
    const key = encodeIpKey(ip);
    remove(ref(database, 'adminSettings/allowedWifiIPs/' + key)).then(() => {
        showNotification('IP removed from allowlist', 'info');
        logActivity('Allowed IP Removed', `Removed allowed IP ${ip}`);
    }).catch(err => {
        console.error('removeAllowedIp error', err);
        showNotification('Failed to remove IP: ' + err.message, 'error');
    });
}

function addAllowedSubnet() {
    const input = document.getElementById('allowedSubnetInput');
    if (!input) return;
    const s = input.value.trim();
    if (!s) { showNotification('Enter a subnet to add', 'error'); return; }
    // basic validation: must end with a dot for prefix
    if (!/^[0-9]{1,3}(\.[0-9]{1,3}){0,2}\.$/.test(s)) {
        showNotification('Invalid subnet format. Example: 192.168.1.', 'error');
        return;
    }
    const key = encodeIpKey(s);
    const updates = {};
    updates['adminSettings/allowedWifiSubnets/' + key] = s;
    update(ref(database), updates).then(() => {
        input.value = '';
        showNotification('Subnet added to allowlist', 'success');
        logActivity('Allowed Subnet Added', `Added allowed subnet ${s}`);
    }).catch(err => {
        console.error('addAllowedSubnet error', err);
        showNotification('Failed to add subnet: ' + err.message, 'error');
    });
}

function removeAllowedSubnet(s) {
    if (!confirm('Remove subnet from allowlist? ' + s)) return;
    const key = encodeIpKey(s);
    remove(ref(database, 'adminSettings/allowedWifiSubnets/' + key)).then(() => {
        showNotification('Subnet removed from allowlist', 'info');
        logActivity('Allowed Subnet Removed', `Removed allowed subnet ${s}`);
    }).catch(err => {
        console.error('removeAllowedSubnet error', err);
        showNotification('Failed to remove subnet: ' + err.message, 'error');
    });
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
        projects: 'Projects',
        tasks: 'Tasks',
        admins: 'Admin Management',
        deviceBinding: 'Device Binding Management',
        apis: 'APIs',
        documentation: 'Documentation',
        settings: 'Settings'
    };
    document.getElementById('pageTitle').textContent = pageTitles[pageName];

    // Show/hide pages
    document.querySelectorAll('.page').forEach(page => {
        page.classList.remove('active');
    });
    document.getElementById(pageName + 'Page').classList.add('active');

    // Load page-specific data
    switch(pageName) {
        case 'projects':
            loadProjectsData();
            break;
        case 'tasks':
            loadTasksData();
            break;
        case 'admins':
            loadAdminsData();
            break;
        case 'deviceBinding':
            loadAllDeviceBindings();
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

// Load Dashboard Data
function loadDashboardData() {
    // Load projects
    const projectsRef = ref(database, 'projects');
    get(projectsRef).then((snapshot) => {
        projectsData = [];
        if (snapshot.exists()) {
            snapshot.forEach((childSnapshot) => {
                projectsData.push({
                    id: childSnapshot.key,
                    ...childSnapshot.val()
                });
            });
        }
        document.getElementById('totalProjects').textContent = projectsData.length;
    }).catch((err) => {
        console.error('Error loading dashboard projects:', err);
        console.error('Error code:', err?.code);
        console.error('Error message:', err?.message);
        projectsData = [];
        try { showNotification('Projects data loaded (0 projects)', 'info'); } catch(e){}
    });

    // Load tasks
    const tasksRef = ref(database, 'tasks');
    get(tasksRef).then((snapshot) => {
        tasksData = [];
        let activeTasks = 0;
        let completedTasks = 0;

        if (snapshot.exists()) {
            snapshot.forEach((childSnapshot) => {
                const task = { id: childSnapshot.key, ...childSnapshot.val() };
                tasksData.push(task);

                if (task.status === 'inprogress') activeTasks++;
                if (task.status === 'completed') completedTasks++;
            });
        }

        document.getElementById('activeTasks').textContent = activeTasks;
        document.getElementById('completedTasks').textContent = completedTasks;
        updateCharts();
        loadActivityLog();
    }).catch((err) => {
        console.error('Error loading dashboard tasks:', err);
        console.error('Error code:', err?.code);
        console.error('Error message:', err?.message);
        tasksData = [];
        try { showNotification('Tasks data loaded (0 tasks)', 'info'); } catch(e){}
    });
}

// Load Projects Data
function loadProjectsData() {
    const projectsRef = ref(database, 'projects');
    get(projectsRef).then((snapshot) => {
        const projectsList = document.getElementById('projectsList');
        projectsList.innerHTML = '';

        if (snapshot.exists()) {
            const projects = [];
            snapshot.forEach((childSnapshot) => {
                const project = { id: childSnapshot.key, ...childSnapshot.val() };
                projects.push(project);
            });

            if (projects.length === 0) {
                projectsList.innerHTML = '<p class="empty-state">No projects yet. Create your first project!</p>';
                return;
            }

            projects.forEach(project => {
                const projectCard = document.createElement('div');
                projectCard.className = 'project-card';
                projectCard.innerHTML = `
                    <div class="project-header">
                        <h3>${project.name}</h3>
                        <span class="status-badge status-${project.status}">${project.status}</span>
                    </div>
                    <p class="project-description">${project.description}</p>
                    <div class="project-meta">
                        <span><i class="fas fa-code"></i> ${project.technology}</span>
                        <span><i class="fas fa-calendar"></i> ${new Date(project.createdAt).toLocaleDateString()}</span>
                    </div>
                    <div class="project-actions">
                        <button class="btn btn-small" onclick="editProject('${project.id}')">Edit</button>
                        <button class="btn btn-small btn-danger" onclick="deleteProject('${project.id}')">Delete</button>
                    </div>
                `;
                projectsList.appendChild(projectCard);
            });
        } else {
            projectsList.innerHTML = '<p class="empty-state">No projects yet. Create your first project!</p>';
        }
    }).catch((err) => {
        console.error('Error loading projects:', err);
        console.error('Error code:', err?.code);
        console.error('Error message:', err?.message);
        const el = document.getElementById('projectsList');
        if (el) el.innerHTML = '<p class="empty-state">Projects data will load once you have proper access permissions. Ensure you are logged in as a developer.</p>';
    });
}

// Load Tasks Data
function loadTasksData() {
    const tasksRef = ref(database, 'tasks');
    get(tasksRef).then((snapshot) => {
        const tasksList = document.getElementById('tasksList');
        tasksList.innerHTML = '';

        if (snapshot.exists()) {
            const tasks = [];
            snapshot.forEach((childSnapshot) => {
                const task = { id: childSnapshot.key, ...childSnapshot.val() };
                tasks.push(task);
            });

            if (tasks.length === 0) {
                tasksList.innerHTML = '<p class="empty-state">No tasks yet.</p>';
                return;
            }

            tasks.forEach(task => {
                const taskCard = document.createElement('div');
                taskCard.className = 'task-card';
                taskCard.innerHTML = `
                    <div class="task-header">
                        <h4>${task.title}</h4>
                        <div class="task-badges">
                            <span class="priority-badge priority-${task.priority}">${task.priority}</span>
                            <span class="status-badge status-${task.status}">${task.status}</span>
                        </div>
                    </div>
                    <p class="task-description">${task.description}</p>
                    <div class="task-actions">
                        <button class="btn btn-small" onclick="editTask('${task.id}')">Edit</button>
                        <button class="btn btn-small btn-danger" onclick="deleteTask('${task.id}')">Delete</button>
                    </div>
                `;
                tasksList.appendChild(taskCard);
            });
        } else {
            tasksList.innerHTML = '<p class="empty-state">No tasks yet.</p>';
        }
    }).catch((err) => {
        console.error('Error loading tasks:', err);
        console.error('Error code:', err?.code);
        console.error('Error message:', err?.message);
        const el = document.getElementById('tasksList');
        if (el) el.innerHTML = '<p class="empty-state">Tasks data will load once you have proper access permissions. Ensure you are logged in as a developer.</p>';
    });
}

// Filter Tasks
function filterTasks() {
    const searchTerm = document.getElementById('searchTasks').value.toLowerCase();
    const statusFilter = document.getElementById('statusFilter').value;
    const priorityFilter = document.getElementById('priorityFilter').value;

    const filtered = tasksData.filter(task => {
        const matchesSearch = task.title.toLowerCase().includes(searchTerm) ||
                             task.description.toLowerCase().includes(searchTerm);
        const matchesStatus = !statusFilter || task.status === statusFilter;
        const matchesPriority = !priorityFilter || task.priority === priorityFilter;

        return matchesSearch && matchesStatus && matchesPriority;
    });

    const tasksList = document.getElementById('tasksList');
    tasksList.innerHTML = '';

    if (filtered.length === 0) {
        tasksList.innerHTML = '<p class="empty-state">No tasks match your filters.</p>';
        return;
    }

    filtered.forEach(task => {
        const taskCard = document.createElement('div');
        taskCard.className = 'task-card';
        taskCard.innerHTML = `
            <div class="task-header">
                <h4>${task.title}</h4>
                <div class="task-badges">
                    <span class="priority-badge priority-${task.priority}">${task.priority}</span>
                    <span class="status-badge status-${task.status}">${task.status}</span>
                </div>
            </div>
            <p class="task-description">${task.description}</p>
            <div class="task-actions">
                <button class="btn btn-small" onclick="editTask('${task.id}')">Edit</button>
                <button class="btn btn-small btn-danger" onclick="deleteTask('${task.id}')">Delete</button>
            </div>
        `;
        tasksList.appendChild(taskCard);
    });
}

// Load Admins Data
function loadAdminsData() {
    const adminsList = ref(database, 'admins');
    get(adminsList).then((snapshot) => {
        const adminsContainer = document.getElementById('adminsList');
        adminsContainer.innerHTML = '';

        if (snapshot.exists()) {
            const admins = [];
            snapshot.forEach((childSnapshot) => {
                const admin = { id: childSnapshot.key, ...childSnapshot.val() };
                admins.push(admin);
            });

            if (admins.length === 0) {
                adminsContainer.innerHTML = '<p class="empty-state">No admins yet.</p>';
                return;
            }

            admins.forEach(admin => {
                const adminCard = document.createElement('div');
                adminCard.className = 'admin-card';
                adminCard.innerHTML = `
                    <div class="admin-header">
                        <div class="admin-info">
                            <h3>${admin.name}</h3>
                            <p class="admin-email">${admin.email}</p>
                            <span class="role-badge role-${admin.role}">${admin.role}</span>
                        </div>
                        <div class="admin-meta">
                            <p><strong>Department:</strong> ${admin.department || 'N/A'}</p>
                            <p><strong>Added:</strong> ${new Date(admin.createdAt).toLocaleDateString()}</p>
                        </div>
                    </div>
                    <div class="admin-actions">
                        <button class="btn btn-small" onclick="openEditAdminModal('${admin.id}')">Edit</button>
                        <button class="btn btn-small btn-danger" onclick="deleteAdmin('${admin.id}')">Remove</button>
                    </div>
                `;
                adminsContainer.appendChild(adminCard);
            });
        } else {
            adminsContainer.innerHTML = '<p class="empty-state">No admins yet.</p>';
        }
    }).catch((error) => {
        document.getElementById('adminsList').innerHTML = '<p class="error-state">Error loading admins</p>';
        console.error('Error loading admins:', error);
    });
}

// Attendance settings helpers
function loadAttendanceSettings() {
    const allowed = localStorage.getItem('allowedWifiIp') || '';
    const skip = localStorage.getItem('skipGeo') === 'true';
    const allowedEl = document.getElementById('allowedWifiIpInput');
    const skipEl = document.getElementById('skipGeoCheckbox');
    if (allowedEl) allowedEl.value = allowed;
    if (skipEl) skipEl.checked = skip;
}

function saveAttendanceSettings() {
    const allowedEl = document.getElementById('allowedWifiIpInput');
    const skipEl = document.getElementById('skipGeoCheckbox');
    if (allowedEl) localStorage.setItem('allowedWifiIp', allowedEl.value.trim());
    if (skipEl) localStorage.setItem('skipGeo', skipEl.checked ? 'true' : 'false');
    showNotification('Attendance settings saved', 'success');
}

function clearAttendanceSettings() {
    localStorage.removeItem('allowedWifiIp');
    localStorage.removeItem('skipGeo');
    loadAttendanceSettings();
    showNotification('Attendance settings cleared', 'info');
}

// Developer credential helpers (for local testing)
function setDevCredentials() {
    // Prompt for developer credentials instead of using hardcoded test credentials.
    const email = prompt('Enter developer email (will be stored in localStorage for testing):');
    if (!email) { showNotification('Cancelled: no email provided', 'info'); return; }
    const pw = prompt('Enter developer password (will be stored in localStorage for testing):');
    if (!pw) { showNotification('Cancelled: no password provided', 'info'); return; }
    localStorage.setItem('devEmail', email);
    localStorage.setItem('devPassword', pw);
    showNotification('Developer credentials saved to localStorage (change before production)', 'success');
}

function clearDevCredentials() {
    localStorage.removeItem('devEmail');
    localStorage.removeItem('devPassword');
    showNotification('Developer credentials cleared from localStorage', 'info');
}

// Add Project
function addProject(e) {
    e.preventDefault();

    const projectData = {
        name: document.getElementById('projectName').value.trim(),
        description: document.getElementById('projectDescription').value.trim(),
        technology: document.getElementById('projectTechnology').value.trim(),
        status: document.getElementById('projectStatus').value
    };

    if (!projectData.name || !projectData.description || !projectData.technology) {
        showNotification('Please fill in all required fields', 'error');
        return;
    }

    const form = document.getElementById('addProjectForm');
    const projectEditId = form.dataset.projectEditId;
    
    // Check if this is an edit operation or a new project creation
    if (projectEditId) {
        // Edit mode - update existing project
        const projectRef = ref(database, 'projects/' + projectEditId);
        projectData.updatedAt = new Date().toISOString();
        projectData.updatedBy = currentUser.email;
        
        update(projectRef, projectData)
            .then(() => {
                showNotification('Project updated successfully!', 'success');
                
                // Restore original modal title and button text
                const modalHeader = document.querySelector('#addProjectModal .modal-header h2');
                const submitBtn = document.querySelector('#addProjectForm button[type="submit"]');
                modalHeader.textContent = form.dataset.originalTitle || 'Create New Project';
                submitBtn.textContent = form.dataset.originalBtnText || 'Create Project';
                
                // Clear edit ID
                delete form.dataset.projectEditId;
                delete form.dataset.originalTitle;
                delete form.dataset.originalBtnText;
                
                closeModal();
                form.reset();
                loadProjectsData();
                loadDashboardData();
                logActivity('Project Modified', `Updated project: ${projectData.name}`);
            })
            .catch((error) => {
                showNotification('Error updating project: ' + error.message, 'error');
            });
    } else {
        // Create mode - create new project
        projectData.createdAt = new Date().toISOString();
        projectData.createdBy = currentUser.email;
        
        const newProjectRef = push(ref(database, 'projects'));
        set(newProjectRef, projectData)
            .then(() => {
                showNotification('Project added successfully!', 'success');
                closeModal();
                form.reset();
                loadProjectsData();
                loadDashboardData();
                logActivity('Project Added', `Created project: ${projectData.name}`);
            })
            .catch((error) => {
                showNotification('Error adding project: ' + error.message, 'error');
            });
    }
}

// Add Task
function addTask(e) {
    e.preventDefault();

    const taskData = {
        title: document.getElementById('taskTitle').value.trim(),
        description: document.getElementById('taskDescription').value.trim(),
        project: document.getElementById('taskProject').value,
        priority: document.getElementById('taskPriority').value,
        status: document.getElementById('taskStatus').value
    };

    if (!taskData.title || !taskData.description || !taskData.project) {
        showNotification('Please fill in all required fields', 'error');
        return;
    }

    const form = document.getElementById('addTaskForm');
    const taskEditId = form.dataset.taskEditId;
    
    // Check if this is an edit operation or a new task creation
    if (taskEditId) {
        // Edit mode - update existing task
        const taskRef = ref(database, 'tasks/' + taskEditId);
        taskData.updatedAt = new Date().toISOString();
        taskData.updatedBy = currentUser.email;
        
        update(taskRef, taskData)
            .then(() => {
                showNotification('Task updated successfully!', 'success');
                
                // Restore original modal title and button text
                const modalHeader = document.querySelector('#addTaskModal .modal-header h2');
                const submitBtn = document.querySelector('#addTaskForm button[type="submit"]');
                modalHeader.textContent = form.dataset.originalTitle || 'Create New Task';
                submitBtn.textContent = form.dataset.originalBtnText || 'Create Task';
                
                // Clear edit ID
                delete form.dataset.taskEditId;
                delete form.dataset.originalTitle;
                delete form.dataset.originalBtnText;
                
                closeModal();
                form.reset();
                loadTasksData();
                loadDashboardData();
                logActivity('Task Modified', `Updated task: ${taskData.title}`);
            })
            .catch((error) => {
                showNotification('Error updating task: ' + error.message, 'error');
            });
    } else {
        // Create mode - create new task
        taskData.createdAt = new Date().toISOString();
        taskData.createdBy = currentUser.email;
        
        const newTaskRef = push(ref(database, 'tasks'));
        set(newTaskRef, taskData)
            .then(() => {
                showNotification('Task added successfully!', 'success');
                closeModal();
                form.reset();
                loadTasksData();
                loadDashboardData();
                logActivity('Task Added', `Created task: ${taskData.title}`);
            })
            .catch((error) => {
                showNotification('Error adding task: ' + error.message, 'error');
            });
    }
}

// Add Admin
function addAdmin(e) {
    e.preventDefault();

    const name = document.getElementById('adminName').value.trim();
    const email = document.getElementById('adminEmail').value.trim();
    const password = document.getElementById('adminPassword').value.trim();
    const role = document.getElementById('adminRole').value;
    const department = document.getElementById('adminDepartment').value.trim().toUpperCase();
    const year = document.getElementById('adminYear').value.trim();

    if (!name || !email || !password || !role || !department || !year) {
        showNotification('Please fill in all required fields', 'error');
        return;
    }

    // email must belong to smtec.ac.in domain
    const adminEmailPattern = /^[^@\s]+@smtec\.ac\.in$/;
    if (!adminEmailPattern.test(email)) {
        showNotification('Admin email must be at smtec.ac.in', 'error');
        return;
    }

    // First create the Firebase Auth user so they can sign in via admin login
    createUserWithEmailAndPassword(auth, email, password)
        .then((userCredential) => {
            const user = userCredential.user;

            // Prepare admin record (do NOT store password)
            const adminRecord = {
                uid: user.uid,
                name: name,
                email: email,
                role: role,
                department: department,
                year: year,
                createdAt: new Date().toISOString(),
                createdBy: currentUser ? currentUser.email : null
            };

            // Use email-keyed node for easy lookup but also store under users/uid
            const adminKey = email.replace(/\./g, '_');

            // Write both locations: admins/{email_key} and users/{uid}
            const updates = {};
            updates['admins/' + adminKey] = adminRecord;
            updates['users/' + user.uid] = { userType: 'admin', email: email, createdAt: adminRecord.createdAt };

            return update(ref(database), updates);
        })
        .then(() => {
            showNotification('Admin account created successfully (can sign in now)', 'success');
            closeModal();
            document.getElementById('addAdminForm').reset();
            loadAdminsData();
            logActivity('Admin Added', `Added admin: ${email} (${department} - ${year})`);
        })
        .catch((error) => {
            // Better error messaging for auth errors
            let msg = error.message || 'Error adding admin';
            if (error.code === 'auth/email-already-in-use') {
                msg = 'An account with this email already exists.';
            }
            showNotification(msg, 'error');
        });
}

// Edit Admin
function editAdmin(e) {
    e.preventDefault();

    const adminId = document.getElementById('editAdminId').value;
    const adminData = {
        name: document.getElementById('editAdminName').value.trim(),
        email: document.getElementById('editAdminEmail').value.trim(),
        role: document.getElementById('editAdminRole').value,
        department: document.getElementById('editAdminDepartment').value.trim().toUpperCase(),
        year: document.getElementById('editAdminYear').value.trim(),
        updatedAt: new Date().toISOString(),
        updatedBy: currentUser.email
    };

    if (!adminData.name || !adminData.email || !adminData.role || !adminData.department || !adminData.year) {
        showNotification('Please fill in all required fields', 'error');
        return;
    }
    // validate admin email format on edit as well
    const adminEmailPattern2 = /^[^@\s]+@smtec\.ac\.in$/;
    if (!adminEmailPattern2.test(adminData.email)) {
        showNotification('Admin email must be at smtec.ac.in', 'error');
        return;
    }

    update(ref(database, 'admins/' + adminId), adminData)
        .then(() => {
            showNotification('Admin updated successfully!', 'success');
            closeModal();
            document.getElementById('editAdminForm').reset();
            loadAdminsData();
            logActivity('Admin Modified', `Updated admin: ${adminData.name} (${adminData.department} - ${adminData.year})`);
        })
        .catch((error) => {
            showNotification('Error updating admin: ' + error.message, 'error');
        });
}

// Delete Admin
function deleteAdmin(adminId) {
    if (!confirm('Are you sure you want to remove this admin?')) return;

    remove(ref(database, 'admins/' + adminId))
        .then(() => {
            showNotification('Admin removed successfully!', 'success');
            loadAdminsData();
            logActivity('Admin Removed', 'An admin was removed from the system');
        })
        .catch((error) => {
            showNotification('Error removing admin: ' + error.message, 'error');
        });
}

// Edit and Delete functions (stub implementations)
function editProject(projectId) {
    // Find project in the loaded data or fetch it
    get(ref(database, 'projects/' + projectId))
        .then(snapshot => {
            if (!snapshot.exists()) {
                showNotification('Project not found', 'error');
                return;
            }

            const project = snapshot.val();
            
            // Populate form fields with project data
            document.getElementById('projectName').value = project.name || '';
            document.getElementById('projectDescription').value = project.description || '';
            document.getElementById('projectTechnology').value = project.technology || '';
            document.getElementById('projectStatus').value = project.status || 'development';
            
            // Store the project ID for identification during save
            document.getElementById('addProjectForm').dataset.projectEditId = projectId;
            
            // Change modal title to reflect edit mode
            const modalHeader = document.querySelector('#addProjectModal .modal-header h2');
            const originalTitle = modalHeader.textContent;
            modalHeader.textContent = 'Edit Project';
            
            // Change submit button text
            const submitBtn = document.querySelector('#addProjectForm button[type="submit"]');
            const originalBtnText = submitBtn.textContent;
            submitBtn.textContent = 'Save Changes';
            
            // Show modal
            document.getElementById('addProjectModal').style.display = 'block';
            
            // Store original values for reset
            document.getElementById('addProjectForm').dataset.originalTitle = originalTitle;
            document.getElementById('addProjectForm').dataset.originalBtnText = originalBtnText;
        })
        .catch(error => {
            showNotification('Error loading project: ' + error.message, 'error');
        });
}

function deleteProject(projectId) {
    if (!confirm('Are you sure you want to delete this project?')) return;

    remove(ref(database, 'projects/' + projectId))
        .then(() => {
            showNotification('Project deleted successfully!', 'success');
            loadProjectsData();
            loadDashboardData();
        })
        .catch((error) => {
            showNotification('Error deleting project: ' + error.message, 'error');
        });
}

function editTask(taskId) {
    // Find task in the loaded data or fetch it
    get(ref(database, 'tasks/' + taskId))
        .then(snapshot => {
            if (!snapshot.exists()) {
                showNotification('Task not found', 'error');
                return;
            }

            const task = snapshot.val();
            
            // Populate form fields with task data
            document.getElementById('taskTitle').value = task.title || '';
            document.getElementById('taskDescription').value = task.description || '';
            document.getElementById('taskPriority').value = task.priority || 'medium';
            document.getElementById('taskStatus').value = task.status || 'todo';
            
            // Store the task ID for identification during save
            document.getElementById('addTaskForm').dataset.taskEditId = taskId;
            
            // Change modal title to reflect edit mode
            const modalHeader = document.querySelector('#addTaskModal .modal-header h2');
            const originalTitle = modalHeader.textContent;
            modalHeader.textContent = 'Edit Task';
            
            // Change submit button text
            const submitBtn = document.querySelector('#addTaskForm button[type="submit"]');
            const originalBtnText = submitBtn.textContent;
            submitBtn.textContent = 'Save Changes';
            
            // Show modal
            document.getElementById('addTaskModal').style.display = 'block';
            
            // Store original values for reset
            document.getElementById('addTaskForm').dataset.originalTitle = originalTitle;
            document.getElementById('addTaskForm').dataset.originalBtnText = originalBtnText;
        })
        .catch(error => {
            showNotification('Error loading task: ' + error.message, 'error');
        });
}

function deleteTask(taskId) {
    if (!confirm('Are you sure you want to delete this task?')) return;

    remove(ref(database, 'tasks/' + taskId))
        .then(() => {
            showNotification('Task deleted successfully!', 'success');
            loadTasksData();
            loadDashboardData();
        })
        .catch((error) => {
            showNotification('Error deleting task: ' + error.message, 'error');
        });
}

// Load Developer Profile
function loadDeveloperProfile() {
    if (currentUser) {
        document.getElementById('profileName').value = currentUser.name || '';
        document.getElementById('profileEmail').value = currentUser.email || '';
    }
}

// Update Profile
function updateProfile(e) {
    e.preventDefault();

    const profileUpdates = {
        name: document.getElementById('profileName').value.trim(),
        email: document.getElementById('profileEmail').value.trim(),
        department: document.getElementById('profileDepartment').value.trim(),
        specialization: document.getElementById('profileSpecialization').value.trim(),
        updatedAt: new Date().toISOString()
    };

    if (!profileUpdates.name || !profileUpdates.email) {
        showNotification('Please fill in all required fields', 'error');
        return;
    }

    // Sync to Firebase Realtime Database
    const developerRef = ref(database, 'developers/' + currentUser.email.replace(/\./g, '_'));
    update(developerRef, profileUpdates)
        .then(() => {
            // Update local user object after successful Firebase update
            Object.assign(currentUser, profileUpdates);
            localStorage.setItem('currentDeveloperEmail', profileUpdates.email);
            showNotification('Profile updated successfully!', 'success');
            closeModal();
            logActivity('Profile Updated', 'Developer profile was updated');
        })
        .catch((error) => {
            showNotification('Error updating profile: ' + error.message, 'error');
        });
}

// Initialize Charts
function initializeCharts() {
    // Project Chart
    const projectCtx = document.getElementById('projectChart');
    if (projectCtx) {
        charts.project = new Chart(projectCtx, {
            type: 'doughnut',
            data: {
                labels: ['Development', 'Testing', 'Deployed', 'Planning'],
                datasets: [{
                    data: [2, 1, 3, 1],
                    backgroundColor: [
                        'rgba(52, 152, 219, 0.8)',
                        'rgba(230, 126, 34, 0.8)',
                        'rgba(46, 204, 113, 0.8)',
                        'rgba(155, 89, 182, 0.8)'
                    ],
                    borderColor: [
                        'rgba(52, 152, 219, 1)',
                        'rgba(230, 126, 34, 1)',
                        'rgba(46, 204, 113, 1)',
                        'rgba(155, 89, 182, 1)'
                    ],
                    borderWidth: 2
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: true,
                plugins: {
                    legend: {
                        position: 'bottom'
                    }
                }
            }
        });
    }

    // Task Chart
    const taskCtx = document.getElementById('taskChart');
    if (taskCtx) {
        charts.task = new Chart(taskCtx, {
            type: 'line',
            data: {
                labels: ['Week 1', 'Week 2', 'Week 3', 'Week 4', 'Week 5'],
                datasets: [{
                    label: 'Completed Tasks',
                    data: [2, 4, 7, 11, 15],
                    borderColor: 'rgba(46, 204, 113, 1)',
                    backgroundColor: 'rgba(46, 204, 113, 0.1)',
                    borderWidth: 2,
                    fill: true,
                    tension: 0.4
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: true,
                plugins: {
                    legend: {
                        position: 'top'
                    }
                },
                scales: {
                    y: {
                        beginAtZero: true
                    }
                }
            }
        });
    }
}

// Listen for allowedWifiIPs changes and render
function initAllowedWifiListener() {
    const settingsRef = ref(database, 'adminSettings/allowedWifiIPs');
    onValue(settingsRef, (snap) => {
        const data = snap.exists() ? snap.val() : null;
        // keep a copy in localStorage for legacy parts
        if (data) {
            const arr = Object.values(data);
            localStorage.setItem('allowedWifiIp', arr.join(','));
        } else {
            localStorage.removeItem('allowedWifiIp');
        }
        renderAllowedIpList(data);
    }, (err) => {
        console.error('allowedWifiIPs listener error', err);
    });

    // Listen for subnet list as well
    const subnetRef = ref(database, 'adminSettings/allowedWifiSubnets');
    onValue(subnetRef, (snap) => {
        const data = snap.exists() ? snap.val() : null;
        if (data) {
            const arr = Object.values(data);
            localStorage.setItem('allowedWifiSubnets', arr.join(','));
        } else {
            localStorage.removeItem('allowedWifiSubnets');
        }
        renderAllowedSubnetList(data);
    }, (err) => {
        console.error('allowedWifiSubnets listener error', err);
    });
}

// Update Charts with real data
function updateCharts() {
    // Update project status chart
    if (charts.project) {
        const statuses = { development: 0, testing: 0, deployed: 0, planning: 0 };
        projectsData.forEach(project => {
            if (statuses.hasOwnProperty(project.status)) {
                statuses[project.status]++;
            }
        });

        charts.project.data.datasets[0].data = [
            statuses.development,
            statuses.testing,
            statuses.deployed,
            statuses.planning
        ];
        charts.project.update();
    }
}

// Load Activity Log
function loadActivityLog() {
    const activityList = document.getElementById('activityList');

    if (activityLog.length === 0) {
        activityList.innerHTML = '<p class="empty-state">No recent activity</p>';
        return;
    }

    activityList.innerHTML = activityLog.slice(0, 5).map(activity => `
        <div class="activity-item">
            <div class="activity-time">${new Date(activity.timestamp).toLocaleTimeString()}</div>
            <div class="activity-content">
                <p><strong>${activity.action}</strong></p>
                <p>${activity.description}</p>
            </div>
        </div>
    `).join('');
}

// Log Activity
function logActivity(action, description) {
    const entry = {
        type: action,
        message: description,
        timestamp: Date.now(),
        user: currentUser ? currentUser.email : (localStorage.getItem('currentDeveloperEmail') || 'developer')
    };

    // push to realtime DB activity node for central logging
    try {
        const activityRef = push(ref(database, 'activity'));
        set(activityRef, entry).catch(err => console.warn('Failed to push activity:', err));
    } catch (err) {
        console.warn('logActivity push error', err);
    }

    // also keep a local in-memory list for UI
    activityLog.unshift({ action, description, timestamp: new Date().toISOString() });
    if (activityLog.length > 10) activityLog.pop();
    loadActivityLog();
}

// Modal Functions
function openAddProjectModal() {
    document.getElementById('addProjectModal').style.display = 'block';
    document.getElementById('addProjectForm').reset();
}

function openAddTaskModal() {
    document.getElementById('addTaskModal').style.display = 'block';

    // Populate project dropdown
    const projectSelect = document.getElementById('taskProject');
    projectSelect.innerHTML = '<option value="">Select a project</option>';
    projectsData.forEach(project => {
        const option = document.createElement('option');
        option.value = project.id;
        option.textContent = project.name;
        projectSelect.appendChild(option);
    });

    document.getElementById('addTaskForm').reset();
}

function openProfileModal() {
    loadDeveloperProfile();
    document.getElementById('profileModal').style.display = 'block';
}

function openAddAdminModal() {
    document.getElementById('addAdminModal').style.display = 'block';
    document.getElementById('addAdminForm').reset();
}

function openEditAdminModal(adminId) {
    const adminKey = adminId;
    get(ref(database, 'admins/' + adminKey)).then((snapshot) => {
        if (snapshot.exists()) {
            const admin = snapshot.val();
            document.getElementById('editAdminId').value = adminKey;
            document.getElementById('editAdminName').value = admin.name || '';
            document.getElementById('editAdminEmail').value = admin.email || '';
            document.getElementById('editAdminRole').value = admin.role || 'admin';
            document.getElementById('editAdminDepartment').value = admin.department || '';
            document.getElementById('editAdminYear').value = admin.year || '';
            document.getElementById('editAdminModal').style.display = 'block';
        } else {
            showNotification('Admin not found', 'error');
        }
    }).catch((error) => {
        showNotification('Error loading admin: ' + error.message, 'error');
    });
}

function closeModal() {
    document.querySelectorAll('.modal').forEach(modal => {
        modal.style.display = 'none';
    });
}

// Notification Functions
function showNotification(message, type = 'info') {
    const notification = document.getElementById('notification');
    const notificationText = document.getElementById('notificationText');

    notificationText.textContent = message;
    notification.className = 'notification show ' + type;

    setTimeout(() => {
        notification.classList.remove('show');
    }, 4000);
}

function closeNotification() {
    document.getElementById('notification').classList.remove('show');
}

// Device Binding Management Functions
async function searchStudent() {
    const searchInput = document.getElementById('studentSearchInput');
    const searchTerm = searchInput.value.trim().toLowerCase();
    
    if (!searchTerm) {
        showNotification('Please enter a student email or roll number', 'warning');
        return;
    }

    try {
        const studentsRef = ref(database, 'students');
        const snapshot = await get(studentsRef);
        const resultsList = document.getElementById('studentResultsList');
        resultsList.innerHTML = '';
        
        if (!snapshot.exists()) {
            document.getElementById('studentSearchResults').style.display = 'block';
            resultsList.innerHTML = '<p class="empty-state">No students found</p>';
            return;
        }

        const students = [];
        snapshot.forEach(child => {
            const student = child.val();
            const studentEmail = (student.email || '').toLowerCase();
            const rollNumber = (student.rollNo || '').toLowerCase();
            
            if (studentEmail.includes(searchTerm) || rollNumber.includes(searchTerm)) {
                students.push({ uid: child.key, ...student });
            }
        });

        document.getElementById('studentSearchResults').style.display = 'block';
        if (students.length === 0) {
            resultsList.innerHTML = '<p class="empty-state">No matching students found</p>';
            return;
        }

        resultsList.innerHTML = students.map(student => `
            <div class="student-result-card" style="padding: 12px; border: 1px solid #ddd; border-radius: 6px; margin-bottom: 10px; background: #f9f9f9;">
                <div><strong>${student.name || 'N/A'}</strong> (${student.email || 'N/A'})</div>
                <div style="font-size: 0.9rem; color: #666;">Roll: ${student.rollNo || 'N/A'} | Dept: ${student.department || 'N/A'}</div>
                <button type="button" class="btn btn-small btn-primary" onclick="document.getElementById('bindStudentEmail').value = '${student.email}'; document.getElementById('studentSearchResults').style.display='none';">Select</button>
            </div>
        `).join('');
    } catch (err) {
        console.error('searchStudent error:', err);
        showNotification('Error searching students: ' + err.message, 'error');
    }
}

async function handleBindDevice(e) {
    e.preventDefault();
    const email = document.getElementById('bindStudentEmail').value.trim();
    const deviceId = document.getElementById('bindDeviceId').value.trim();

    if (!email || !deviceId) {
        showNotification('Please enter both email and device ID', 'warning');
        return;
    }

    try {
        // Find student by email
        const studentsRef = ref(database, 'students');
        const snapshot = await get(studentsRef);
        let studentUid = null;
        let studentName = null;

        if (snapshot.exists()) {
            snapshot.forEach(child => {
                if (child.val().email === email) {
                    studentUid = child.key;
                    studentName = child.val().name;
                }
            });
        }

        if (!studentUid) {
            showNotification('Student with email ' + email + ' not found', 'error');
            return;
        }

        // Bind device
        const deviceBindingRef = ref(database, `deviceBinding/${deviceId}`);
        await set(deviceBindingRef, {
            studentId: studentUid,
            studentEmail: email,
            boundAt: new Date().toISOString(),
            deviceUa: navigator.userAgent
        });

        showNotification(`Device ${deviceId} bound to ${studentName} (${email})`, 'success');
        document.getElementById('bindDeviceForm').reset();
        loadAllDeviceBindings();
        logActivity('Device Bound', `Bound device ${deviceId} to ${studentName}`);
    } catch (err) {
        console.error('handleBindDevice error:', err);
        showNotification('Error binding device: ' + err.message, 'error');
    }
}

async function loadAllDeviceBindings() {
    try {
        const deviceBindingRef = ref(database, 'deviceBinding');
        const snapshot = await get(deviceBindingRef);
        const bindingsList = document.getElementById('allBindingsList');
        bindingsList.innerHTML = '';

        if (!snapshot.exists()) {
            bindingsList.innerHTML = '<p class="empty-state">No device bindings found</p>';
            return;
        }

        const bindings = [];
        snapshot.forEach(child => {
            bindings.push({ deviceId: child.key, ...child.val() });
        });

        if (bindings.length === 0) {
            bindingsList.innerHTML = '<p class="empty-state">No device bindings found</p>';
            return;
        }

        bindingsList.innerHTML = bindings.map(binding => `
            <div class="binding-card" style="padding: 15px; border: 1px solid #ddd; border-radius: 6px; margin-bottom: 12px; background: #f9f9f9;">
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-bottom: 10px;">
                    <div>
                        <strong>Device ID:</strong><br>
                        <code style="background: #eee; padding: 4px 8px; border-radius: 4px; font-size: 0.85rem;">${binding.deviceId}</code>
                    </div>
                    <div>
                        <strong>Student Email:</strong><br>
                        ${binding.studentEmail || 'N/A'}
                    </div>
                </div>
                <div style="margin-bottom: 10px; color: #666; font-size: 0.9rem;">
                    <strong>Bound At:</strong> ${new Date(binding.boundAt).toLocaleString()}
                </div>
                <button type="button" class="btn btn-small btn-danger" onclick="unbindDevice('${binding.deviceId}', '${binding.studentEmail}')">
                    <i class="fas fa-unlink"></i> Unbind Device
                </button>
            </div>
        `).join('');
    } catch (err) {
        console.error('loadAllDeviceBindings error:', err);
        const bindingsList = document.getElementById('allBindingsList');
        if (bindingsList) {
            const isPermission = (err && ((err.code && err.code.toString().toLowerCase().includes('permission')) || (err.message && err.message.toString().toLowerCase().includes('permission'))));
            if (isPermission) {
                bindingsList.innerHTML = `
                    <div class="empty-state">
                      Permission denied reading device bindings.
                      <div style="margin-top:8px;font-size:0.95rem;color:#666">Update your Firebase Realtime Database rules to allow read access for developer accounts, or run this page from an authenticated admin session.</div>
                      <div style="margin-top:12px;display:flex;gap:8px">
                        <button class="btn btn-small" id="openRulesBtn">Open Rules Guide</button>
                        <button class="btn btn-small" id="retryBindingsBtn">Retry</button>
                      </div>
                    </div>`;
                setTimeout(() => {
                    const openBtn = document.getElementById('openRulesBtn');
                    if (openBtn) openBtn.addEventListener('click', () => {
                        try { window.open('FIREBASE_RULES_DEPLOY.md', '_blank'); } catch(e) { /* ignore */ }
                    });
                    const retryBtn = document.getElementById('retryBindingsBtn');
                    if (retryBtn) retryBtn.addEventListener('click', () => loadAllDeviceBindings());
                }, 50);
                showNotification('Permission denied: cannot read device bindings. Update Firebase rules.', 'error');
            } else {
                bindingsList.innerHTML = '<p class="empty-state">Error loading bindings: ' + (err && err.message ? err.message : String(err)) + '</p>';
                showNotification('Error loading device bindings: ' + (err && err.message ? err.message : String(err)), 'error');
            }
        }
    }
}

async function unbindDevice(deviceId, studentEmail) {
    if (!confirm(`Unbind device ${deviceId} from ${studentEmail}?`)) return;

    try {
        // Remove from deviceBinding (primary binding)
        const deviceBindingRef = ref(database, `deviceBinding/${deviceId}`);
        await remove(deviceBindingRef);
        
        // IMPORTANT: Also remove from attendance/devices to completely clear the binding
        // This ensures the device can be freshly bound by the same or different student
        const attendanceDeviceRef = ref(database, `attendance/devices/${deviceId}`);
        await remove(attendanceDeviceRef);
        
        showNotification(`Device ${deviceId} unbound successfully`, 'success');
        loadAllDeviceBindings();
        logActivity('Device Unbound', `Unbound device ${deviceId} from ${studentEmail}`);
    } catch (err) {
        console.error('unbindDevice error:', err);
        showNotification('Error unbinding device: ' + err.message, 'error');
    }
}

// Unbind devices for a student after verifying name + email
async function handleUnbindByStudent(e) {
    e.preventDefault();
    const nameInput = document.getElementById('unbindStudentName');
    const emailInput = document.getElementById('unbindStudentEmail');
    if (!nameInput || !emailInput) return;
    const name = nameInput.value.trim();
    const email = emailInput.value.trim().toLowerCase();
    if (!name || !email) { showNotification('Provide both student name and email', 'error'); return; }

    if (!confirm(`Unbind all devices for ${name} <${email}> if matched? This will remove binding entries.`)) return;

    try {
        const deviceBindingRef = ref(database, 'deviceBinding');
        const snapshot = await get(deviceBindingRef);
        if (!snapshot.exists()) {
            showNotification('No device bindings found', 'info');
            return;
        }

        const removals = [];
        const skipped = [];

        // Iterate binding entries and match by email, then verify student name if possible
        snapshot.forEach((child) => {
            const binding = child.val();
            const deviceId = child.key;
            const bEmail = (binding.studentEmail || '').toLowerCase();
            const studentId = binding.studentId || null;

            if (bEmail === email) {
                // If we have a studentId, try to verify name matches
                if (studentId) {
                    removals.push({ deviceId, studentId });
                } else {
                    // No studentId recorded; still remove if email matches
                    removals.push({ deviceId, studentId: null });
                }
            }
        });

        if (removals.length === 0) {
            showNotification('No device bindings found for that email', 'info');
            return;
        }

        // Verify names for entries that have studentId before deleting
        const toDelete = [];
        for (const r of removals) {
            if (r.studentId) {
                try {
                    const studentSnap = await get(ref(database, `students/${r.studentId}`));
                    if (studentSnap.exists()) {
                        const student = studentSnap.val();
                        const studentName = (student.name || '').toLowerCase();
                        if (studentName.includes(name.toLowerCase()) || name.toLowerCase().includes(studentName)) {
                            toDelete.push(r.deviceId);
                        } else {
                            skipped.push({ deviceId: r.deviceId, reason: 'name mismatch' });
                        }
                    } else {
                        // student record not found; skip
                        skipped.push({ deviceId: r.deviceId, reason: 'student record missing' });
                    }
                } catch (err) {
                    console.warn('Error verifying student for', r, err);
                    skipped.push({ deviceId: r.deviceId, reason: 'verification error' });
                }
            } else {
                // No studentId; best-effort delete based on matching email
                toDelete.push(r.deviceId);
            }
        }

        if (toDelete.length === 0) {
            showNotification('No bindings matched both email and name; none removed', 'warning');
            return;
        }

        // Perform deletions
        for (const did of toDelete) {
            try {
                // Remove from deviceBinding (primary binding)
                await remove(ref(database, `deviceBinding/${did}`));
                
                // IMPORTANT: Also remove from attendance/devices to completely clear the binding
                // This ensures the device can be freshly bound by the same or different student
                await remove(ref(database, `attendance/devices/${did}`));
                
                logActivity('Device Unbound', `Unbound device ${did} for ${email}`);
            } catch (err) {
                console.error('Error removing binding', did, err);
                showNotification('Failed to remove binding for ' + did + ': ' + (err.message || err), 'error');
            }
        }

        showNotification(`Removed ${toDelete.length} binding(s). Skipped ${skipped.length}.`, 'success');
        // clear form
        nameInput.value = '';
        emailInput.value = '';
        loadAllDeviceBindings();
    } catch (err) {
        console.error('handleUnbindByStudent error:', err);
        const isPermission = (err && ((err.code && err.code.toString().toLowerCase().includes('permission')) || (err.message && err.message.toString().toLowerCase().includes('permission'))));
        if (isPermission) {
            showNotification('Permission denied while trying to remove bindings. Check Firebase rules and developer auth.', 'error');
        } else {
            showNotification('Error removing bindings: ' + (err.message || String(err)), 'error');
        }
    }
}

// Logout Function
function logout() {
    if (!confirm('Are you sure you want to logout?')) return;

    localStorage.removeItem('currentDeveloperEmail');
    localStorage.removeItem('userType');
    window.location.href = 'auth.html';
}

// Make functions globally available
window.editProject = editProject;
window.deleteProject = deleteProject;
window.editTask = editTask;
window.deleteTask = deleteTask;
window.deleteAdmin = deleteAdmin;
window.openEditAdminModal = openEditAdminModal;
window.logout = logout;
window.openAddProjectModal = openAddProjectModal;
window.openAddTaskModal = openAddTaskModal;
window.openAddAdminModal = openAddAdminModal;
window.openProfileModal = openProfileModal;
window.closeModal = closeModal;
window.showNotification = showNotification;
window.closeNotification = closeNotification;
window.searchStudent = searchStudent;
window.handleBindDevice = handleBindDevice;
window.loadAllDeviceBindings = loadAllDeviceBindings;
window.unbindDevice = unbindDevice;
window.handleUnbindByStudent = handleUnbindByStudent;
