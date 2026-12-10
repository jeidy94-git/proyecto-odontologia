/* ==========================================================================
   roles.js · HU-01 "Configurar roles con permisos claros"
   Solo lo carga pages/admin/roles.html. Complementa a navigation.js sin
   modificarlo: navigation.js sigue manejando la búsqueda, los filtros, el
   cierre de modales (data-dialog-close) y el cierre de avisos.

   Lo propio de esta pantalla:
     1. Nuevo / editar rol con datos precargados          (RF-ROL-01, RF-ROL-07)
        - nombre obligatorio, máximo 40 caracteres y sin duplicados
        - al menos un permiso
     2. Ver el detalle: permisos por módulo y usuarios    (RF-ROL-02)
     3. Activar / inactivar con confirmación previa; al inactivar
        también se inactivan los usuarios del rol          (RF-ROL-06, RN-03)

   Los datos salen de MySQL por la API (services/api.js):
     GET   /api/roles              → filas de la tabla (con permisos y usuarios)
     POST  /api/roles              → crear
     PUT   /api/roles/:id          → editar nombre, descripción y permisos
     PATCH /api/roles/:id/estado   → activar / inactivar (el backend inactiva en
                                      la MISMA transacción a los usuarios del rol)
   La validación de aquí es solo para avisar rápido: la regla de verdad está en
   el backend (services/roles.service.js), que responde 400/409/422 con fields.
   ========================================================================== */

(() => {
  'use strict';

  const $ = (selector, scope = document) => scope.querySelector(selector);
  const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];
  const { api, ui } = window.DC;
  if (window.DC.paginaPermitida === false) return;

  const tabla = $('#tabla-roles');
  const dlgRol = $('#dlg-rol');
  const dlgDetalle = $('#dlg-rol-detalle');
  const dlgEstado = $('#dlg-rol-estado');
  if (!tabla || !dlgRol || !dlgDetalle || !dlgEstado) return;

  const form = $('form[data-rol-form]', dlgRol);
  const inputNombre = form.elements.nombre;
  const errorNombre = $('#rol-nombre-error');
  const errorPermisos = $('#rol-permisos-error');
  const checksPermisos = $$('input[name="permisos"]', form);
  const TOTAL_PERMISOS = checksPermisos.length;

  let filaEnEstado = null; // fila cuyo estado se está confirmando

  /* ---- Utilidades ---------------------------------------------------------- */

  // Igual que navigation.js: sin tildes, minúsculas y sin espacios extremos
  const normalizar = (texto = '') =>
    texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

  const filas = () => $$('tbody tr[data-key]', tabla);
  const leerRol = (fila) => JSON.parse(fila.dataset.registro);

  function mostrarAviso(id, mensaje) {
    const toast = document.getElementById(id);
    if (!toast) return;
    if (mensaje) $('[data-toast-mensaje]', toast).textContent = mensaje;
    toast.classList.add('is-visible');
    clearTimeout(Number(toast.dataset.timer));
    toast.dataset.timer = String(setTimeout(() => toast.classList.remove('is-visible'), 5000));
  }

  function badgeEstado(estado) {
    return document.getElementById(`tpl-badge-${estado}`).content.firstElementChild.cloneNode(true);
  }

  function textoUsuarios(rol) {
    const activos = rol.usuarios.filter((u) => u.estado === 'ACTIVO').length;
    return `Activos: ${activos} de ${rol.usuarios.length}`;
  }

  /* ---- Pintar una fila a partir de su registro ----------------------------- */

  function pintarFila(fila, rol) {
    fila.dataset.key = String(rol.id_rol);
    fila.dataset.filtro = rol.estado;
    fila.dataset.buscar = normalizar(`${rol.nombre} ${rol.descripcion}`);
    fila.dataset.registro = JSON.stringify(rol);

    $('[data-campo="nombre"]', fila).textContent = rol.nombre;
    $('[data-campo="descripcion"]', fila).textContent = rol.descripcion;
    $('[data-campo="permisos"]', fila).textContent = `${rol.permisos.length} de ${TOTAL_PERMISOS}`;
    $('[data-campo="usuarios"]', fila).textContent = textoUsuarios(rol);
    $('[data-campo="estado"]', fila).replaceChildren(badgeEstado(rol.estado));

    const activo = rol.estado === 'ACTIVO';
    const etiquetas = { ver: 'Ver detalle', editar: 'Editar', estado: activo ? 'Inactivar' : 'Activar' };
    $$('[data-rol-accion]', fila).forEach((boton) => {
      const accion = boton.dataset.rolAccion;
      if (accion === 'estado') {
        $('use', boton).setAttribute('href', activo ? '#icon-eye-off' : '#icon-eye');
        boton.disabled = Boolean(rol.protegido);
        if (rol.protegido) {
          boton.title = 'El rol Administrador no se puede inactivar';
          boton.setAttribute('aria-label', boton.title);
          return; // Administrador: el botón queda deshabilitado
        }
      }
      const texto = `${etiquetas[accion]}: ${rol.nombre}`;
      boton.setAttribute('aria-label', texto);
      boton.title = texto;
    });
  }

  // Contadores de los chips (Todos / Activos / Inactivos) y total de registros
  function actualizarConteos() {
    const lista = filas();
    const activos = lista.filter((fila) => fila.dataset.filtro === 'ACTIVO').length;
    $('[data-roles-conteo=""]', tabla).textContent = String(lista.length);
    $('[data-roles-conteo="ACTIVO"]', tabla).textContent = String(activos);
    $('[data-roles-conteo="INACTIVO"]', tabla).textContent = String(lista.length - activos);
    $('[data-roles-total]', tabla).textContent = String(lista.length);
  }

  // navigation.js vuelve a aplicar búsqueda y filtro cuando el buscador emite "input"
  function refiltrar() {
    $('input[data-action="buscar"]', tabla)?.dispatchEvent(new Event('input', { bubbles: true }));
  }

  /* ---- 0. Cargar los roles de la base ------------------------------------- */

  async function cargar() {
    ui.estadoTabla(tabla.querySelector('tbody'), 'Cargando roles…');
    let roles;
    try {
      roles = await api.get('/roles');
    } catch (err) {
      ui.estadoTabla(tabla.querySelector('tbody'), err.message);
      throw err;
    }
    ui.estadoTabla(tabla.querySelector('tbody'));
    filas().forEach((fila) => fila.remove());
    const fin = $('tbody .data-table__sin-resultados', tabla);
    for (const rol of roles) {
      const fila = $('#tpl-fila-rol').content.firstElementChild.cloneNode(true);
      pintarFila(fila, rol);
      fin.before(fila);
    }
    actualizarConteos();
    refiltrar();
  }

  /** Errores del backend: el nombre bajo su campo, los permisos bajo la lista, el resto arriba. */
  function mostrarErrorApi(err) {
    limpiarErrores();
    if (err.fields?.nombre) setErrorCampo(inputNombre, errorNombre, err.fields.nombre);
    if (err.fields?.permisos) setErrorCampo(null, errorPermisos, err.fields.permisos);
    if (!err.fields?.nombre && !err.fields?.permisos) $('[data-rol-error]', dlgRol).textContent = err.message;
    (inputNombre.hasAttribute('aria-invalid') ? inputNombre : checksPermisos[0]).focus();
  }

  /* ---- 1. Nuevo / editar rol ----------------------------------------------- */

  function setErrorCampo(input, errorEl, mensaje) {
    errorEl.textContent = mensaje;
    errorEl.closest('.field, fieldset')?.classList.toggle('field--invalid', Boolean(mensaje));
    if (input) {
      if (mensaje) input.setAttribute('aria-invalid', 'true');
      else input.removeAttribute('aria-invalid');
    }
  }

  function limpiarErrores() {
    setErrorCampo(inputNombre, errorNombre, '');
    setErrorCampo(null, errorPermisos, '');
    $('[data-rol-error]', dlgRol).textContent = '';
  }

  function actualizarConteoPermisos() {
    $('[data-permisos-conteo]', form).textContent = String(checksPermisos.filter((c) => c.checked).length);
  }

  function abrirFormulario(fila) {
    form.reset();
    limpiarErrores();
    const editar = Boolean(fila);
    dlgRol.classList.toggle('modo-editar', editar);

    if (editar) {
      const rol = leerRol(fila);
      form.elements.id_rol.value = String(rol.id_rol);
      inputNombre.value = rol.nombre;
      form.elements.descripcion.value = rol.descripcion;
      checksPermisos.forEach((check) => {
        check.checked = rol.permisos.includes(check.value);
        // El Administrador conserva todos sus permisos para no perder el acceso a esta pantalla
        check.disabled = Boolean(rol.protegido);
      });
    } else {
      form.elements.id_rol.value = '';
      checksPermisos.forEach((check) => (check.disabled = false));
    }
    actualizarConteoPermisos();
    dlgRol.showModal();
    inputNombre.focus();
  }

  // RF-ROL-01: el nombre no puede repetirse (sin distinguir mayúsculas ni tildes)
  function nombreDuplicado(nombre, idActual) {
    const buscado = normalizar(nombre).replace(/\s+/g, ' ');
    return filas().some((fila) => {
      const rol = leerRol(fila);
      return String(rol.id_rol) !== idActual && normalizar(rol.nombre).replace(/\s+/g, ' ') === buscado;
    });
  }

  function validarFormulario() {
    limpiarErrores();
    const nombre = inputNombre.value.trim();
    const idActual = form.elements.id_rol.value;
    let valido = true;

    if (!nombre) {
      setErrorCampo(inputNombre, errorNombre, 'Escribe el nombre del rol.');
      valido = false;
    } else if (nombre.length > 40) {
      setErrorCampo(inputNombre, errorNombre, 'El nombre admite máximo 40 caracteres.');
      valido = false;
    } else if (nombreDuplicado(nombre, idActual)) {
      setErrorCampo(inputNombre, errorNombre, `Ya existe un rol llamado "${nombre}". Usa otro nombre.`);
      valido = false;
    }

    if (!checksPermisos.some((check) => check.checked)) {
      setErrorCampo(null, errorPermisos, 'Selecciona al menos un permiso.');
      valido = false;
    }

    if (!valido) (inputNombre.hasAttribute('aria-invalid') ? inputNombre : checksPermisos[0]).focus();
    return valido;
  }

  async function guardarRol(event) {
    event.preventDefault();
    if (!validarFormulario()) return;

    const idActual = form.elements.id_rol.value;
    const datos = {
      nombre: inputNombre.value.trim().replace(/s+/g, ' '),
      descripcion: form.elements.descripcion.value.trim(),
      // Las casillas del Administrador van deshabilitadas: se envían marcadas igual (el backend las ignora).
      permisos: checksPermisos.filter((check) => check.checked).map((check) => check.value),
    };

    await ui.ocupado(event.submitter ?? $('[type="submit"]', form), async () => {
      try {
        const rol = idActual ? await api.put(`/roles/${idActual}`, datos) : await api.post('/roles', datos);
        dlgRol.close();
        await cargar();
        if (idActual) mostrarAviso('toast-rol-actualizado', `Los cambios del rol "${rol.nombre}" quedaron guardados.`);
        else mostrarAviso('toast-rol-creado', `El rol "${rol.nombre}" quedó disponible para asignar a usuarios.`);
      } catch (err) {
        mostrarErrorApi(err);
      }
    });
  }

  /* ---- 2. Detalle del rol --------------------------------------------------- */

  function abrirDetalle(fila) {
    const rol = leerRol(fila);
    $('[data-detalle="nombre"]', dlgDetalle).textContent = rol.nombre;
    $('[data-detalle="descripcion"]', dlgDetalle).textContent = rol.descripcion || 'Sin descripción.';
    $('[data-detalle="estado"]', dlgDetalle).replaceChildren(badgeEstado(rol.estado));
    $('[data-detalle="resumen"]', dlgDetalle).textContent =
      `${rol.permisos.length} de ${TOTAL_PERMISOS} permisos · ${textoUsuarios(rol)} usuarios`;

    // Solo se muestran los permisos asignados y los módulos que tienen alguno
    $$('[data-permiso]', dlgDetalle).forEach((item) => {
      item.classList.toggle('is-oculta', !rol.permisos.includes(item.dataset.permiso));
    });
    $$('[data-modulo]', dlgDetalle).forEach((grupo) => {
      grupo.classList.toggle('is-oculta', !$('[data-permiso]:not(.is-oculta)', grupo));
    });

    const plantilla = $('#tpl-usuario-rol');
    const items = rol.usuarios.map((usuario) => {
      const item = plantilla.content.firstElementChild.cloneNode(true);
      $('[data-usuario="nombre"]', item).textContent = usuario.nombre;
      $('[data-usuario="email"]', item).textContent = usuario.email;
      $('[data-usuario="estado"]', item).replaceChildren(badgeEstado(usuario.estado));
      // RN-03: tras inactivar un rol, sus usuarios se reactivan uno por uno (con el rol ya activo).
      const boton = $('[data-usuario-accion]', item);
      if (boton) {
        const activo = usuario.estado === 'ACTIVO';
        boton.dataset.idUsuario = usuario.id_usuario;
        boton.dataset.estado = activo ? 'INACTIVO' : 'ACTIVO';
        $('.btn__label', boton).textContent = activo ? 'Inactivar' : 'Activar';
        boton.disabled = (!activo && rol.estado !== 'ACTIVO') || Boolean(rol.protegido && activo && rol.usuarios.filter((u) => u.estado === 'ACTIVO').length === 1);
        boton.title = !activo && rol.estado !== 'ACTIVO' ? 'Activa primero el rol' : `${$('.btn__label', boton).textContent}: ${usuario.nombre}`;
      }
      return item;
    });
    $('[data-detalle="usuarios"]', dlgDetalle).replaceChildren(...items);
    $('[data-detalle="sin-usuarios"]', dlgDetalle).classList.toggle('is-oculta', items.length > 0);

    dlgDetalle.dataset.idRol = String(rol.id_rol);
    $('.dialog__error, .modal-form__error', dlgDetalle)?.replaceChildren();
    if (!dlgDetalle.open) dlgDetalle.showModal();
  }

  /** Activar / inactivar un usuario desde el detalle del rol: PATCH /api/usuarios/:id/estado */
  dlgDetalle.addEventListener('click', async (event) => {
    const boton = event.target.closest('[data-usuario-accion]');
    if (!boton) return;
    await ui.ocupado(boton, async () => {
      try {
        await api.patch(`/usuarios/${boton.dataset.idUsuario}/estado`, { estado: boton.dataset.estado });
        await cargar();
        const fila = $(`tbody tr[data-key="${CSS.escape(dlgDetalle.dataset.idRol)}"]`, tabla);
        if (fila) abrirDetalle(fila);
        mostrarAviso('toast-rol-estado', `Usuario ${boton.dataset.estado === 'ACTIVO' ? 'activado' : 'inactivado'}.`);
      } catch (err) {
        ui.error(err);
      }
    });
  });

  /* ---- 3. Activar / inactivar con confirmación ----------------------------- */

  function abrirConfirmacionEstado(fila) {
    const rol = leerRol(fila);
    if (rol.protegido) return;
    filaEnEstado = fila;

    const inactivar = rol.estado === 'ACTIVO';
    const activos = rol.usuarios.filter((u) => u.estado === 'ACTIVO');
    const mensaje = $('[data-estado-mensaje]', dlgEstado);

    dlgEstado.classList.toggle('dialog--danger', inactivar);
    dlgEstado.classList.toggle('dialog--success', !inactivar);
    $('[data-estado-titulo]', dlgEstado).textContent = `${inactivar ? 'Inactivar' : 'Activar'} rol "${rol.nombre}"`;
    $('[data-estado-boton]', dlgEstado).textContent = inactivar ? 'Inactivar' : 'Activar';
    const boton = $('[data-rol-confirmar-estado]', dlgEstado);
    boton.classList.toggle('btn--danger', inactivar);
    boton.classList.toggle('btn--primary', !inactivar);

    if (inactivar && activos.length) {
      const nombres = activos.map((u) => u.nombre).join(', ');
      mensaje.textContent =
        `Este rol tiene ${activos.length} usuario${activos.length === 1 ? '' : 's'} activo${activos.length === 1 ? '' : 's'} ` +
        `(${nombres}). Al inactivarlo también se inactivará${activos.length === 1 ? '' : 'n'} y no podrá${activos.length === 1 ? '' : 'n'} ` +
        'ingresar al sistema. ¿Deseas continuar?';
    } else if (inactivar) {
      mensaje.textContent = 'El rol no tiene usuarios activos. Dejará de estar disponible para asignar. ¿Deseas continuar?';
    } else {
      mensaje.textContent =
        'El rol volverá a estar disponible para asignar. Los usuarios que se inactivaron con él siguen inactivos ' +
        'hasta que los actives uno por uno.';
    }
    $('.dialog__error', dlgEstado).textContent = '';
    dlgEstado.showModal();
  }

  async function confirmarEstado(boton) {
    if (!filaEnEstado) return;
    const rol = leerRol(filaEnEstado);
    const inactivar = rol.estado === 'ACTIVO';

    await ui.ocupado(boton, async () => {
      try {
        const r = await api.patch(`/roles/${rol.id_rol}/estado`, { estado: inactivar ? 'INACTIVO' : 'ACTIVO' });
        const afectados = r.usuarios_inactivados ?? 0;
        filaEnEstado = null;
        dlgEstado.close();
        await cargar();
        mostrarAviso(
          'toast-rol-estado',
          inactivar
            ? `Rol "${rol.nombre}" inactivado${afectados ? ` junto con ${afectados} usuario${afectados === 1 ? '' : 's'}` : ''}.`
            : `Rol "${rol.nombre}" activado.`
        );
      } catch (err) {
        $('.dialog__error', dlgEstado).textContent = err.message;
      }
    });
  }

  /* ---- Eventos ---------------------------------------------------------------- */

  document.addEventListener('click', (event) => {
    const boton = event.target.closest('[data-rol-accion]');
    if (boton && !boton.disabled) {
      const fila = boton.closest('tr[data-key]');
      const accion = boton.dataset.rolAccion;
      if (accion === 'nuevo') abrirFormulario(null);
      else if (accion === 'editar') abrirFormulario(fila);
      else if (accion === 'ver') abrirDetalle(fila);
      else if (accion === 'estado') abrirConfirmacionEstado(fila);
      return;
    }
    const confirmar = event.target.closest('[data-rol-confirmar-estado]');
    if (confirmar) confirmarEstado(confirmar);
  });

  form.addEventListener('submit', guardarRol);
  form.addEventListener('change', (event) => {
    if (event.target.name !== 'permisos') return;
    actualizarConteoPermisos();
    if (checksPermisos.some((check) => check.checked)) setErrorCampo(null, errorPermisos, '');
  });
  inputNombre.addEventListener('input', () => setErrorCampo(inputNombre, errorNombre, ''));
  dlgEstado.addEventListener('close', () => (filaEnEstado = null));

  cargar().catch((err) => ui.error(err));
})();
