/* login.html — POST /api/auth/login con el correo y la contraseña de la pestaña elegida.
   Guarda el token y lleva a cada quien al inicio de SU rol (el que dice la base, no la pestaña). */
(() => {
  'use strict';
  const { api, sesion, ui } = window.DC;

  function mensajeEn(form, texto) {
    let p = form.querySelector('.modal-form__error');
    if (!p) {
      p = document.createElement('p');
      p.className = 'modal-form__error';
      p.setAttribute('role', 'alert');
      form.prepend(p);
    }
    p.textContent = texto;
  }

  // Motivo por el que se volvió al login (sesión vencida, cuenta inactivada…)
  const motivo = sessionStorage.getItem('dc_motivo_login');
  if (motivo) {
    sessionStorage.removeItem('dc_motivo_login');
    const visible = [...document.querySelectorAll('form.auth-form')].find((f) => f.offsetParent !== null) ?? document.querySelector('form.auth-form');
    if (visible) mensajeEn(visible, motivo);
  }

  document.querySelectorAll('form.auth-form').forEach((form) => {
    form.setAttribute('data-api', '');
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!form.checkValidity()) return form.reportValidity();
      const email = form.querySelector('input[type="email"]').value.trim();
      const password = form.querySelector('input[type="password"]').value;
      mensajeEn(form, '');
      await ui.ocupado(form.querySelector('[type="submit"]'), async () => {
        try {
          const usuario = await api.login(email, password);
          location.href = sesion.inicio(usuario.rol);
        } catch (err) {
          mensajeEn(form, err.message);
        }
      });
    });
  });
})();
