// Modern Auth UI Enhancements
document.addEventListener('DOMContentLoaded', function() {
  // Password visibility toggle
  const passwordToggles = document.querySelectorAll('[data-toggle-password]');
  passwordToggles.forEach(toggle => {
    toggle.addEventListener('click', function(e) {
      e.preventDefault();
      const targetId = this.getAttribute('data-toggle-password');
      const input = document.getElementById(targetId);
      if (input) {
        const isPassword = input.type === 'password';
        input.type = isPassword ? 'text' : 'password';
        this.innerHTML = isPassword ? '👁️‍🗨️' : '👁️';
      }
    });
  });

  // Also handle password icon elements directly
  const passwordIcons = document.querySelectorAll('.password-toggle');
  passwordIcons.forEach(icon => {
    icon.addEventListener('click', function(e) {
      e.preventDefault();
      const inputWrap = this.closest('.input-wrap');
      if (inputWrap) {
        const input = inputWrap.querySelector('input[type="password"], input[type="text"]');
        if (input) {
          input.type = input.type === 'password' ? 'text' : 'password';
          this.textContent = input.type === 'password' ? '👁️' : '👁️‍🗨️';
        }
      }
    });
  });

  // Role card selection
  const roleCards = document.querySelectorAll('.role-card input');
  roleCards.forEach(card => {
    card.addEventListener('change', function() {
      const allCards = document.querySelectorAll('.role-card input');
      allCards.forEach(c => c.checked = false);
      this.checked = true;
    });
  });

  // Tab switching
  const tabBtns = document.querySelectorAll('.tab-btn');
  const formPanels = document.querySelectorAll('.auth-form');

  tabBtns.forEach((btn, index) => {
    btn.addEventListener('click', function() {
      tabBtns.forEach(b => b.classList.remove('active'));
      formPanels.forEach(p => p.style.display = 'none');
      
      this.classList.add('active');
      if (formPanels[index]) {
        formPanels[index].style.display = 'block';
      }
    });
  });

  // Button loading state
  // apply to all auth-related buttons so click feedback appears immediately
  const authButtons = document.querySelectorAll('.btn-primary, .auth-btn');
  authButtons.forEach(btn => {
    btn.addEventListener('click', function(e) {
      if (!this.classList.contains('loading') && e.type !== 'submit') {
        this.classList.add('loading');
        const originalText = this.textContent;
        
        // fallback removal after a fixed timeout in case code never clears it
        setTimeout(() => {
          if (this.classList.contains('loading')) {
            this.classList.remove('loading');
            this.textContent = originalText;
          }
        }, 10000);
      }
    });
  });

  // Form validation with visual feedback
  const forms = document.querySelectorAll('form');
  forms.forEach(form => {
    form.addEventListener('submit', function(e) {
      let isValid = true;
      const inputs = this.querySelectorAll('input[required], select[required], textarea[required]');
      
      inputs.forEach(input => {
        if (!input.value.trim()) {
          const field = input.closest('.form-field');
          if (field) field.style.borderColor = '#EF4444';
          isValid = false;
        } else {
          const field = input.closest('.form-field');
          if (field) field.style.borderColor = '#E2E8F0';
        }
      });

      if (!isValid) {
        e.preventDefault();
        const errorMsg = form.querySelector('.error-message');
        if (errorMsg) {
          errorMsg.textContent = 'Please fill in all required fields';
          errorMsg.classList.add('show');
        }
      }
    });
  });

  // Floating label animation
  const inputs = document.querySelectorAll('.form-field input, .form-field select, .form-field textarea');
  inputs.forEach(input => {
    input.addEventListener('focus', function() {
      this.parentElement.classList.add('focused');
    });

    input.addEventListener('blur', function() {
      if (!this.value) {
        this.parentElement.classList.remove('focused');
      }
    });

    // Check if input already has value (browser autofill)
    if (input.value) {
      input.parentElement.classList.add('focused');
    }
  });

  // Modal handling for forgot password
  const forgotPasswordLinks = document.querySelectorAll('[data-open-modal]');
  const closeModalBtns = document.querySelectorAll('[data-close-modal]');
  const modals = document.querySelectorAll('.modal-overlay');

  forgotPasswordLinks.forEach(link => {
    link.addEventListener('click', function(e) {
      e.preventDefault();
      const modalId = this.getAttribute('data-open-modal');
      const modal = document.getElementById(modalId);
      if (modal) {
        modal.classList.add('show');
      }
    });
  });

  closeModalBtns.forEach(btn => {
    btn.addEventListener('click', function() {
      modals.forEach(m => m.classList.remove('show'));
    });
  });

  modals.forEach(modal => {
    modal.addEventListener('click', function(e) {
      if (e.target === this) {
        this.classList.remove('show');
      }
    });
  });

  // Smooth transitions on page load
  document.body.style.animation = 'fadeIn 0.5s ease';
});

// Add fade-in animation
const style = document.createElement('style');
style.textContent = `
  @keyframes fadeIn {
    from { opacity: 0; }
    to { opacity: 1; }
  }
`;
document.head.appendChild(style);
