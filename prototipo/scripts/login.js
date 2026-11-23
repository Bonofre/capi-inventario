const form = document.getElementById('loginForm');
const emailInput = document.getElementById('email');
const passwordInput = document.getElementById('password');
const statusEl = document.getElementById('status');
const passwordToggle = document.getElementById('togglePassword');

if (passwordToggle && passwordInput) {
  passwordToggle.addEventListener('click', () => {
    const shouldShow = passwordInput.type === 'password';
    passwordInput.type = shouldShow ? 'text' : 'password';
    passwordToggle.textContent = shouldShow ? 'Ocultar' : 'Mostrar';
    passwordToggle.setAttribute('aria-label', shouldShow ? 'Ocultar contraseña' : 'Mostrar contraseña');
  });
}

if (form) {
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const email = emailInput.value.trim();
    const password = passwordInput.value.trim();

    statusEl.className = 'status';

    if (!email || !password) {
      statusEl.textContent = 'Completa correo y contraseña para continuar.';
      statusEl.classList.add('error');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      statusEl.textContent = 'Ingresa un correo electrónico válido.';
      statusEl.classList.add('error');
      return;
    }

    if (password.length < 6) {
      statusEl.textContent = 'La contraseña debe tener al menos 6 caracteres.';
      statusEl.classList.add('error');
      return;
    }

    const button = form.querySelector('.submit-btn');
    button.disabled = true;
    button.textContent = 'Ingresando...';

    setTimeout(() => {
      statusEl.textContent = 'Vista previa iniciada. El acceso real se conectará al servidor.';
      statusEl.classList.add('success');

      setTimeout(() => {
        window.location.href = './principal.html';
      }, 800);
    }, 1200);
  });
}
