/**
 * APP.JS - Core Application Logic
 * Consolidated application functionality including:
 * - Theme management (dark/light mode)
 * - UI Components (search, filters, accessibility)
 * - Utilities (notifications, storage, formatting)
 * - Global app initialization
 */

// ========================================
// THEME MANAGER
// ========================================

class ThemeManager {
    constructor() {
        this.darkModeKey = 'ams-dark-mode';
        this.languageKey = 'ams-language';
        this.accessibilityKey = 'ams-accessibility';
        this.init();
    }

    init() {
        this.loadSettings();
        this.applyTheme();
        this.setupEventListeners();
    }

    loadSettings() {
        const savedDarkMode = localStorage.getItem(this.darkModeKey);
        const savedLanguage = localStorage.getItem(this.languageKey);
        
        this.darkMode = savedDarkMode !== null 
            ? JSON.parse(savedDarkMode)
            : window.matchMedia('(prefers-color-scheme: dark)').matches;
        
        this.language = savedLanguage || 'en';
        this.accessibility = JSON.parse(localStorage.getItem(this.accessibilityKey) || '{}');
    }

    applyTheme() {
        const html = document.documentElement;
        
        if (this.darkMode) {
            html.setAttribute('data-theme', 'dark');
        } else {
            html.setAttribute('data-theme', 'light');
        }

        html.setAttribute('lang', this.language);
        
        if (this.accessibility.reduceMotion) {
            html.style.setProperty('--animation-duration', '0s');
        }
        if (this.accessibility.highContrast) {
            html.setAttribute('data-contrast', 'high');
        }
        if (this.accessibility.fontSize) {
            html.style.setProperty('--base-font-size', this.accessibility.fontSize + 'px');
        }
    }

    toggleDarkMode() {
        this.darkMode = !this.darkMode;
        localStorage.setItem(this.darkModeKey, JSON.stringify(this.darkMode));
        this.applyTheme();
        this.dispatchEvent('themechange', { darkMode: this.darkMode });
    }

    setLanguage(lang) {
        if (['en', 'es', 'fr', 'hi', 'de'].includes(lang)) {
            this.language = lang;
            localStorage.setItem(this.languageKey, lang);
            this.applyTheme();
            this.dispatchEvent('languagechange', { language: lang });
        }
    }

    setAccessibility(key, value) {
        this.accessibility[key] = value;
        localStorage.setItem(this.accessibilityKey, JSON.stringify(this.accessibility));
        this.applyTheme();
    }

    dispatchEvent(eventName, detail) {
        window.dispatchEvent(new CustomEvent(eventName, { detail }));
    }

    getDarkMode() {
        return this.darkMode;
    }

    getLanguage() {
        return this.language;
    }
}

// ========================================
// UTILITY FUNCTIONS
// ========================================

const AppUtils = {
    /**
     * Show notification
     */
    showNotification(message, type = 'info', duration = 3000) {
        const notification = document.createElement('div');
        notification.className = `notification notification-${type}`;
        notification.textContent = message;
        notification.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            padding: 16px 24px;
            background: ${type === 'success' ? '#10b981' : type === 'error' ? '#ef4444' : '#3b82f6'};
            color: white;
            border-radius: 8px;
            box-shadow: 0 10px 15px rgba(0,0,0,0.2);
            z-index: 10000;
            animation: slideIn 300ms ease-out;
        `;
        
        document.body.appendChild(notification);
        
        setTimeout(() => {
            notification.style.animation = 'slideOut 300ms ease-out';
            setTimeout(() => notification.remove(), 300);
        }, duration);
    },

    /**
     * Format date
     */
    formatDate(date) {
        return new Date(date).toLocaleDateString('en-IN', {
            year: 'numeric',
            month: 'short',
            day: 'numeric'
        });
    },

    /**
     * Format time
     */
    formatTime(date) {
        return new Date(date).toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit'
        });
    },

    /**
     * Store data in localStorage
     */
    setStorage(key, value) {
        try {
            localStorage.setItem(key, JSON.stringify(value));
        } catch (error) {
            console.warn('[STORAGE] Failed to set:', key, error);
        }
    },

    /**
     * Get data from localStorage
     */
    getStorage(key, defaultValue = null) {
        try {
            const value = localStorage.getItem(key);
            return value ? JSON.parse(value) : defaultValue;
        } catch (error) {
            console.warn('[STORAGE] Failed to get:', key, error);
            return defaultValue;
        }
    },

    /**
     * Clear localStorage item
     */
    clearStorage(key) {
        try {
            localStorage.removeItem(key);
        } catch (error) {
            console.warn('[STORAGE] Failed to clear:', key, error);
        }
    },

    /**
     * Validate email
     */
    validateEmail(email) {
        const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return re.test(email);
    },

    /**
     * Export as CSV
     */
    exportAsCSV(data, filename = 'export.csv') {
        if (!data || data.length === 0) {
            this.showNotification('No data to export', 'warning');
            return;
        }

        const headers = Object.keys(data[0]);
        const csv = [
            headers.join(','),
            ...data.map(row => 
                headers.map(header => {
                    const value = row[header];
                    const escaped = String(value).replace(/"/g, '""');
                    return `"${escaped}"`;
                }).join(',')
            )
        ].join('\n');
        
        const blob = new Blob([csv], { type: 'text/csv' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
        window.URL.revokeObjectURL(url);
        
        this.showNotification('Export successful', 'success');
    },

    /**
     * Handle Firebase errors
     */
    handleFirebaseError(error) {
        const messages = {
            'auth/user-not-found': 'Email not registered. Please create an account.',
            'auth/wrong-password': 'Incorrect password. Please try again.',
            'auth/email-already-in-use': 'Email already registered. Please login instead.',
            'auth/weak-password': 'Password must be at least 6 characters.',
            'auth/invalid-email': 'Email format is invalid.',
            'auth/network-request-failed': 'Network error. Check your connection.',
            'permission-denied': 'You do not have permission to access this resource.',
            'not-found': 'Resource not found.'
        };
        
        return messages[error.code] || error.message || 'An unexpected error occurred.';
    }
};

// ========================================
// UI COMPONENTS
// ========================================

class SearchFilter {
    constructor(options = {}) {
        this.items = options.items || [];
        this.placeholder = options.placeholder || 'Search...';
        this.filters = options.filters || {};
        this.onSearch = options.onSearch || (() => {});
        this.onFilter = options.onFilter || (() => {});
    }

    render() {
        const container = document.createElement('div');
        container.className = 'search-filter-bar';
        
        const searchBox = document.createElement('div');
        searchBox.className = 'search-box';
        const searchInput = document.createElement('input');
        searchInput.type = 'text';
        searchInput.placeholder = this.placeholder;
        searchInput.setAttribute('aria-label', 'Search');
        searchInput.addEventListener('input', (e) => {
            this.onSearch(e.target.value);
        });
        searchBox.appendChild(searchInput);
        
        const filterChips = document.createElement('div');
        filterChips.className = 'filter-chips';
        
        Object.entries(this.filters).forEach(([key, value]) => {
            const chip = document.createElement('button');
            chip.className = 'filter-chip';
            chip.textContent = value;
            chip.addEventListener('click', () => {
                chip.classList.toggle('active');
                this.onFilter(key, chip.classList.contains('active'));
            });
            filterChips.appendChild(chip);
        });
        
        container.appendChild(searchBox);
        if (Object.keys(this.filters).length > 0) {
            container.appendChild(filterChips);
        }
        
        return container;
    }
}

class Modal {
    constructor(options = {}) {
        this.title = options.title || 'Dialog';
        this.content = options.content || '';
        this.buttons = options.buttons || [];
        this.onClose = options.onClose || (() => {});
    }

    show() {
        const modal = document.createElement('div');
        modal.className = 'modal';
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        
        const backdrop = document.createElement('div');
        backdrop.className = 'modal-backdrop';
        backdrop.addEventListener('click', () => this.close(modal));
        
        const content = document.createElement('div');
        content.className = 'modal-content';
        
        const header = document.createElement('div');
        header.className = 'modal-header';
        const titleEl = document.createElement('h2');
        titleEl.textContent = this.title;
        const closeBtn = document.createElement('button');
        closeBtn.className = 'modal-close';
        closeBtn.textContent = '×';
        closeBtn.addEventListener('click', () => this.close(modal));
        header.appendChild(titleEl);
        header.appendChild(closeBtn);
        
        const body = document.createElement('div');
        body.className = 'modal-body';
        body.innerHTML = this.content;
        
        const footer = document.createElement('div');
        footer.className = 'modal-footer';
        this.buttons.forEach(btn => {
            const button = document.createElement('button');
            button.textContent = btn.label;
            button.className = btn.class || 'btn btn-primary';
            button.addEventListener('click', () => {
                btn.callback();
                this.close(modal);
            });
            footer.appendChild(button);
        });
        
        content.appendChild(header);
        content.appendChild(body);
        if (this.buttons.length > 0) {
            content.appendChild(footer);
        }
        
        modal.appendChild(backdrop);
        modal.appendChild(content);
        document.body.appendChild(modal);
        
        return modal;
    }

    close(modal) {
        if (modal) {
            modal.remove();
        }
        this.onClose();
    }
}

// ========================================
// APP INITIALIZATION
// ========================================

const App = {
    themeManager: null,
    
    init() {
        console.log('[APP] Initializing application...');
        
        // Initialize theme manager
        this.themeManager = new ThemeManager();
        console.log('[APP] Theme manager initialized');
        
        // Setup global error handler
        this.setupErrorHandling();
        console.log('[APP] Error handling setup complete');
        
        // Setup animations
        this.setupAnimations();
        console.log('[APP] Animations setup complete');
        
        // Mark app as ready
        window.appReady = true;
        window.dispatchEvent(new CustomEvent('appReady'));
        console.log('[APP] Application ready');
    },

    setupErrorHandling() {
        window.addEventListener('unhandledrejection', (event) => {
            console.error('[ERROR] Unhandled rejection:', event.reason);
            AppUtils.showNotification('An error occurred', 'error');
        });

        window.addEventListener('error', (event) => {
            console.error('[ERROR] Global error:', event.error);
            AppUtils.showNotification('An error occurred', 'error');
        });
    },

    setupAnimations() {
        const style = document.createElement('style');
        style.textContent = `
            @keyframes slideIn {
                from {
                    opacity: 0;
                    transform: translateX(20px);
                }
                to {
                    opacity: 1;
                    transform: translateX(0);
                }
            }

            @keyframes slideOut {
                from {
                    opacity: 1;
                    transform: translateX(0);
                }
                to {
                    opacity: 0;
                    transform: translateX(20px);
                }
            }

            @keyframes fadeIn {
                from { opacity: 0; }
                to { opacity: 1; }
            }

            @keyframes fadeOut {
                from { opacity: 1; }
                to { opacity: 0; }
            }
        `;
        document.head.appendChild(style);
    },

    logout() {
        console.log('[APP] Logging out...');
        AppUtils.clearStorage('uid');
        AppUtils.clearStorage('userType');
        AppUtils.clearStorage('currentAdminEmail');
        AppUtils.clearStorage('currentUserEmail');
        window.location.href = 'auth.html';
    }
};

// Initialize app when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => App.init());
} else {
    App.init();
}

// Export for use in modules
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { App, AppUtils, ThemeManager, SearchFilter, Modal };
}
