/**
 * Theme Manager - Handles dark mode, language, and accessibility settings
 */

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
        
        // Default to system preference for dark mode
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

        // Apply language
        html.setAttribute('lang', this.language);
        
        // Apply accessibility settings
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
            this.translatePage();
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

    translatePage() {
        document.querySelectorAll('[data-i18n]').forEach(el => {
            const key = el.getAttribute('data-i18n');
            const translated = i18n.t(key, this.language);
            el.textContent = translated;
        });
    }

    getDarkMode() {
        return this.darkMode;
    }

    getLanguage() {
        return this.language;
    }
}

/**
 * Internationalization (i18n) System
 */
const i18nData = {
    en: {
        'app.title': 'Attendance Management System',
        'nav.dashboard': 'Dashboard',
        'nav.students': 'Students',
        'nav.attendance': 'Attendance',
        'nav.reports': 'Reports',
        'nav.settings': 'Settings',
        'btn.logout': 'Logout',
        'btn.login': 'Login',
        'btn.register': 'Register',
        'btn.search': 'Search',
        'btn.filter': 'Filter',
        'btn.export': 'Export',
        'btn.generateOtp': 'Generate OTP',
        'btn.save': 'Save',
        'btn.cancel': 'Cancel',
        'msg.welcome': 'Welcome',
        'msg.loading': 'Loading...',
        'msg.error': 'An error occurred',
        'msg.success': 'Success',
        'label.name': 'Name',
        'label.email': 'Email',
        'label.department': 'Department',
        'label.darkMode': 'Dark Mode',
        'label.language': 'Language',
        'label.accessibility': 'Accessibility',
    },
    es: {
        'app.title': 'Sistema de Gestión de Asistencia',
        'nav.dashboard': 'Panel de Control',
        'nav.students': 'Estudiantes',
        'nav.attendance': 'Asistencia',
        'nav.reports': 'Reportes',
        'nav.settings': 'Configuración',
        'btn.logout': 'Cerrar Sesión',
        'btn.login': 'Iniciar Sesión',
        'btn.register': 'Registrarse',
        'btn.search': 'Buscar',
        'btn.filter': 'Filtrar',
        'btn.export': 'Exportar',
        'btn.generateOtp': 'Generar OTP',
        'btn.save': 'Guardar',
        'btn.cancel': 'Cancelar',
        'msg.welcome': 'Bienvenido',
        'msg.loading': 'Cargando...',
        'msg.error': 'Ocurrió un error',
        'msg.success': 'Éxito',
        'label.name': 'Nombre',
        'label.email': 'Correo Electrónico',
        'label.department': 'Departamento',
        'label.darkMode': 'Modo Oscuro',
        'label.language': 'Idioma',
        'label.accessibility': 'Accesibilidad',
    },
    fr: {
        'app.title': 'Système de Gestion de la Présence',
        'nav.dashboard': 'Tableau de Bord',
        'nav.students': 'Étudiants',
        'nav.attendance': 'Présence',
        'nav.reports': 'Rapports',
        'nav.settings': 'Paramètres',
        'btn.logout': 'Déconnexion',
        'btn.login': 'Connexion',
        'btn.register': 'S\'inscrire',
        'btn.search': 'Rechercher',
        'btn.filter': 'Filtrer',
        'btn.export': 'Exporter',
        'btn.generateOtp': 'Générer OTP',
        'btn.save': 'Enregistrer',
        'btn.cancel': 'Annuler',
        'msg.welcome': 'Bienvenue',
        'msg.loading': 'Chargement...',
        'msg.error': 'Une erreur s\'est produite',
        'msg.success': 'Succès',
        'label.name': 'Nom',
        'label.email': 'Email',
        'label.department': 'Département',
        'label.darkMode': 'Mode Sombre',
        'label.language': 'Langue',
        'label.accessibility': 'Accessibilité',
    },
    hi: {
        'app.title': 'उपस्थिति प्रबंधन प्रणाली',
        'nav.dashboard': 'डैशबोर्ड',
        'nav.students': 'छात्र',
        'nav.attendance': 'उपस्थिति',
        'nav.reports': 'रिपोर्ट',
        'nav.settings': 'सेटिंग',
        'btn.logout': 'लॉगआउट',
        'btn.login': 'लॉगिन',
        'btn.register': 'पंजीकरण',
        'btn.search': 'खोज',
        'btn.filter': 'फ़िल्टर',
        'btn.export': 'निर्यात',
        'btn.generateOtp': 'OTP जेनरेट करें',
        'btn.save': 'सहेजें',
        'btn.cancel': 'रद्द करें',
        'msg.welcome': 'स्वागत है',
        'msg.loading': 'लोड हो रहा है...',
        'msg.error': 'एक त्रुटि हुई',
        'msg.success': 'सफलता',
        'label.name': 'नाम',
        'label.email': 'ईमेल',
        'label.department': 'विभाग',
        'label.darkMode': 'डार्क मोड',
        'label.language': 'भाषा',
        'label.accessibility': 'पहुँच-क्षमता',
    },
    de: {
        'app.title': 'Anwesenheitsmanagementsystem',
        'nav.dashboard': 'Dashboard',
        'nav.students': 'Schüler',
        'nav.attendance': 'Anwesenheit',
        'nav.reports': 'Berichte',
        'nav.settings': 'Einstellungen',
        'btn.logout': 'Abmelden',
        'btn.login': 'Anmelden',
        'btn.register': 'Registrieren',
        'btn.search': 'Suchen',
        'btn.filter': 'Filtern',
        'btn.export': 'Exportieren',
        'btn.generateOtp': 'OTP generieren',
        'btn.save': 'Speichern',
        'btn.cancel': 'Abbrechen',
        'msg.welcome': 'Willkommen',
        'msg.loading': 'Wird geladen...',
        'msg.error': 'Ein Fehler ist aufgetreten',
        'msg.success': 'Erfolg',
        'label.name': 'Name',
        'label.email': 'E-Mail',
        'label.department': 'Abteilung',
        'label.darkMode': 'Dunkler Modus',
        'label.language': 'Sprache',
        'label.accessibility': 'Barrierefreiheit',
    }
};

const i18n = {
    t(key, lang = 'en') {
        return i18nData[lang]?.[key] || i18nData['en'][key] || key;
    },
    
    getSupportedLanguages() {
        return Object.keys(i18nData);
    }
};

// Initialize theme manager globally
const themeManager = new ThemeManager();

// Export for module usage
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { ThemeManager, i18n, themeManager };
}
