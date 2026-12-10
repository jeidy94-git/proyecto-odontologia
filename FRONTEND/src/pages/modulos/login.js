/* login.html — POST /api/auth/login con el correo y la contraseña de la pestaña elegida.
   Guarda el token y lleva a cada quien al inicio de SU rol (el que dice la base, no la pestaña). */
(() => {
  'use strict';
  const { api, sesion, ui } = window.DC;

  /** Error general del formulario: se clona #tpl-error-formulario (atoms/, molecules/ y organisms/*.html) la primera vez. */
  async function mensajeEn(form, texto) {
    let p = form.querySelector('.modal-form__error');
    if (!p) {
      if (!texto) return;
      await ui.plantillas('ui');
      p = form.querySelector('.modal-form__error');
      if (!p) {
        p = ui.clonar('tpl-error-formulario');
        form.prepend(p);
      }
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
