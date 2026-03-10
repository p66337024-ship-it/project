/**
 * UI Components - Reusable UI enhancement components
 */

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
        
        // Search Box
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
        
        // Filter Chips
        const filterChips = document.createElement('div');
        filterChips.className = 'filter-chips';
        filterChips.setAttribute('role', 'group');
        filterChips.setAttribute('aria-label', 'Filters');
        
        Object.entries(this.filters).forEach(([key, value]) => {
            const chip = document.createElement('button');
            chip.className = 'filter-chip';
            chip.textContent = value;
            chip.setAttribute('aria-pressed', 'false');
            chip.addEventListener('click', () => {
                chip.classList.toggle('active');
                chip.setAttribute('aria-pressed', chip.classList.contains('active'));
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

class AccessibilityMenu {
    constructor() {
        this.isOpen = false;
    }

    render() {
        const container = document.createElement('div');
        container.className = 'accessibility-menu';
        
        const button = document.createElement('button');
        button.className = 'accessibility-btn';
        button.setAttribute('aria-label', 'Accessibility settings');
        button.setAttribute('aria-expanded', 'false');
        button.innerHTML = '♿';
        button.addEventListener('click', () => {
            this.toggleMenu(container);
        });
        
        const panel = document.createElement('div');
        panel.className = 'accessibility-panel';
        panel.style.display = 'none';
        panel.setAttribute('role', 'region');
        panel.setAttribute('aria-label', 'Accessibility options');
        
        // Reduce Motion
        const reduceMotionDiv = document.createElement('div');
        reduceMotionDiv.className = 'accessibility-option';
        const reduceMotionCheckbox = document.createElement('input');
        reduceMotionCheckbox.type = 'checkbox';
        reduceMotionCheckbox.id = 'reduceMotion';
        reduceMotionCheckbox.checked = themeManager.accessibility.reduceMotion || false;
        reduceMotionCheckbox.addEventListener('change', (e) => {
            themeManager.setAccessibility('reduceMotion', e.target.checked);
        });
        const reduceMotionLabel = document.createElement('label');
        reduceMotionLabel.htmlFor = 'reduceMotion';
        reduceMotionLabel.textContent = 'Reduce motion';
        reduceMotionDiv.appendChild(reduceMotionCheckbox);
        reduceMotionDiv.appendChild(reduceMotionLabel);
        
        // High Contrast
        const highContrastDiv = document.createElement('div');
        highContrastDiv.className = 'accessibility-option';
        const highContrastCheckbox = document.createElement('input');
        highContrastCheckbox.type = 'checkbox';
        highContrastCheckbox.id = 'highContrast';
        highContrastCheckbox.checked = themeManager.accessibility.highContrast || false;
        highContrastCheckbox.addEventListener('change', (e) => {
            themeManager.setAccessibility('highContrast', e.target.checked);
        });
        const highContrastLabel = document.createElement('label');
        highContrastLabel.htmlFor = 'highContrast';
        highContrastLabel.textContent = 'High contrast';
        highContrastDiv.appendChild(highContrastCheckbox);
        highContrastDiv.appendChild(highContrastLabel);
        
        // Font Size
        const fontSizeDiv = document.createElement('div');
        fontSizeDiv.className = 'accessibility-option';
        const fontSizeLabel = document.createElement('label');
        fontSizeLabel.htmlFor = 'fontSize';
        fontSizeLabel.textContent = 'Font size';
        const fontSizeSelect = document.createElement('select');
        fontSizeSelect.id = 'fontSize';
        ['14', '16', '18', '20', '24'].forEach(size => {
            const option = document.createElement('option');
            option.value = size;
            option.textContent = size + 'px';
            if (themeManager.accessibility.fontSize === parseInt(size)) {
                option.selected = true;
            }
            fontSizeSelect.appendChild(option);
        });
        fontSizeSelect.addEventListener('change', (e) => {
            themeManager.setAccessibility('fontSize', parseInt(e.target.value));
        });
        fontSizeDiv.appendChild(fontSizeLabel);
        fontSizeDiv.appendChild(fontSizeSelect);
        
        panel.appendChild(reduceMotionDiv);
        panel.appendChild(highContrastDiv);
        panel.appendChild(fontSizeDiv);
        
        container.appendChild(button);
        container.appendChild(panel);
        
        return { container, panel, button };
    }

    toggleMenu(container) {
        const panel = container.querySelector('.accessibility-panel');
        const button = container.querySelector('.accessibility-btn');
        this.isOpen = !this.isOpen;
        panel.style.display = this.isOpen ? 'block' : 'none';
        button.setAttribute('aria-expanded', this.isOpen);
    }
}

class ThemeToggleButton {
    render() {
        const button = document.createElement('button');
        button.className = 'theme-toggle';
        button.setAttribute('aria-label', 'Toggle dark mode');
        button.innerHTML = themeManager.getDarkMode() ? '☀️' : '🌙';
        
        button.addEventListener('click', () => {
            themeManager.toggleDarkMode();
            button.innerHTML = themeManager.getDarkMode() ? '☀️' : '🌙';
        });
        
        // Listen for theme changes from other tabs/windows
        window.addEventListener('themechange', () => {
            button.innerHTML = themeManager.getDarkMode() ? '☀️' : '🌙';
        });
        
        return button;
    }
}

class LanguageSelector {
    render() {
        const container = document.createElement('div');
        container.className = 'language-selector';
        
        const label = document.createElement('label');
        label.htmlFor = 'languageSelect';
        label.setAttribute('aria-label', 'Select language');
        label.textContent = '🌐 ';
        
        const select = document.createElement('select');
        select.id = 'languageSelect';
        select.setAttribute('aria-label', 'Language selection');
        
        const languages = {
            'en': 'English',
            'es': 'Español',
            'fr': 'Français',
            'hi': 'हिन्दी',
            'de': 'Deutsch'
        };
        
        Object.entries(languages).forEach(([code, name]) => {
            const option = document.createElement('option');
            option.value = code;
            option.textContent = name;
            if (themeManager.getLanguage() === code) {
                option.selected = true;
            }
            select.appendChild(option);
        });
        
        select.addEventListener('change', (e) => {
            themeManager.setLanguage(e.target.value);
        });
        
        container.appendChild(label);
        container.appendChild(select);
        
        return container;
    }
}

class NotificationToast {
    constructor(message, type = 'info', duration = 3000) {
        this.message = message;
        this.type = type; // 'info', 'success', 'warning', 'error'
        this.duration = duration;
    }

    show() {
        const toast = document.createElement('div');
        toast.className = `toast toast-${this.type}`;
        toast.setAttribute('role', 'alert');
        toast.setAttribute('aria-live', 'polite');
        toast.textContent = this.message;
        
        document.body.appendChild(toast);
        
        // Animate in
        setTimeout(() => toast.classList.add('show'), 10);
        
        // Auto remove
        if (this.duration > 0) {
            setTimeout(() => {
                toast.classList.remove('show');
                setTimeout(() => toast.remove(), 300);
            }, this.duration);
        }
        
        return toast;
    }
}

class DataTable {
    constructor(options = {}) {
        this.data = options.data || [];
        this.columns = options.columns || [];
        this.sortable = options.sortable !== false;
        this.searchable = options.searchable !== false;
        this.pageSize = options.pageSize || 10;
        this.currentPage = 1;
    }

    render() {
        const container = document.createElement('div');
        container.className = 'data-table-container';
        
        // Search
        if (this.searchable) {
            const searchInput = document.createElement('input');
            searchInput.type = 'text';
            searchInput.placeholder = 'Search...';
            searchInput.className = 'table-search';
            searchInput.setAttribute('aria-label', 'Search table');
            searchInput.addEventListener('input', (e) => {
                this.filterData(e.target.value);
            });
            container.appendChild(searchInput);
        }
        
        // Table
        const table = document.createElement('table');
        table.className = 'data-table';
        table.setAttribute('role', 'grid');
        
        // Header
        const thead = document.createElement('thead');
        const headerRow = document.createElement('tr');
        headerRow.setAttribute('role', 'row');
        
        this.columns.forEach(col => {
            const th = document.createElement('th');
            th.setAttribute('role', 'columnheader');
            if (this.sortable) {
                th.style.cursor = 'pointer';
                th.innerHTML = `${col.label} <span aria-label="Sort"></span>`;
                th.addEventListener('click', () => this.sortByColumn(col.key));
            } else {
                th.textContent = col.label;
            }
            headerRow.appendChild(th);
        });
        
        thead.appendChild(headerRow);
        table.appendChild(thead);
        
        // Body
        const tbody = document.createElement('tbody');
        this.data.forEach(row => {
            const tr = document.createElement('tr');
            tr.setAttribute('role', 'row');
            
            this.columns.forEach(col => {
                const td = document.createElement('td');
                td.setAttribute('role', 'gridcell');
                td.textContent = row[col.key] || '-';
                tr.appendChild(td);
            });
            
            tbody.appendChild(tr);
        });
        
        table.appendChild(tbody);
        container.appendChild(table);
        
        return container;
    }

    filterData(query) {
        // Implement filtering logic
    }

    sortByColumn(key) {
        // Implement sorting logic
    }
}

// Export components
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        SearchFilter,
        AccessibilityMenu,
        ThemeToggleButton,
        LanguageSelector,
        NotificationToast,
        DataTable
    };
}
