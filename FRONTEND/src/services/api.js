/* ==========================================================================
   services/api.js — Cliente HTTP único del frontend y manejo de la sesión.
   Script clásico (sin import/export): expone `window.DC.api` y `window.DC.sesion`.

   - Todas las pantallas hablan con el backend SOLO por aquí: así la URL base, el token
     y el manejo de errores están en un solo lugar.
   - Envía `Authorization: Bearer <token>` automáticamente.
   - 401 (token vencido, cuenta o rol inactivado) → borra la sesión y vuelve a login.html.
   - Convierte cualquier error en un ApiError { status, message, fields, code } con un
     mensaje claro para mostrar al usuario.
   - Protege las páginas: si <body data-role="X"> y la sesión es de otro rol (o no hay
     sesión), redirige.
   ========================================================================== */

(() => {
  'use strict';

  // La URL sale de config.js (se carga antes). Respaldo por si una página no lo incluye.
  const API_URL = window.DC_CONFIG?.API_URL || window.DC_API_URL || 'http://localhost:3000/api';
  const CLAVE_TOKEN = 'dc_token';
  const CLAVE_USUARIO = 'dc_usuario';

  /** Raíz del sitio relativa a la página actual: las pantallas están en pages/<rol>/. */
  const RAIZ = /\/pages\/[^/]+\/[^/]*$/.test(location.pathname) ? '../../' : '';

  /** Pantalla de inicio de cada rol (los nombres son los de la tabla `rol`). */
  const INICIO = {
    ADMINISTRADOR: 'pages/admin/dashboard.html',
    RECEPCIONISTA: 'pages/asistente/inicio.html',
    ESPECIALISTA: 'pages/doctor/dashboard.html',
    PACIENTE: 'pages/paciente/inicio.html',
  };

  const ETIQUETA_ROL = { ADMINISTRADOR: 'Administrador', RECEPCIONISTA: 'Asistente', ESPECIALISTA: 'Odontólogo', PACIENTE: 'Paciente' };

  class ApiError extends Error {
    constructor(status, message, { fields = null, code = null } = {}) {
      super(message);
      this.name = 'ApiError';
      this.status = status;
      this.fields = fields;
      this.code = code;
    }
  }

  /* ---- Sesión ------------------------------------------------------------ */

  const sesion = {
    token: () => localStorage.getItem(CLAVE_TOKEN),
    usuario() {
      try {
        return JSON.parse(localStorage.getItem(CLAVE_USUARIO) || 'null');
      } catch {
        return null;
      }
    },
    guardar(token, usuario) {
      localStorage.setItem(CLAVE_TOKEN, token);
      localStorage.setItem(CLAVE_USUARIO, JSON.stringify(usuario));
    },
    /** Tras editar «Mi perfil»: guarda el usuario que devuelve el backend (el token no cambia) y repinta la barra superior. */
    actualizar(usuario) {
      localStorage.setItem(CLAVE_USUARIO, JSON.stringify(usuario));
      pintarUsuario();
    },
    cerrar() {
      localStorage.removeItem(CLAVE_TOKEN);
      localStorage.removeItem(CLAVE_USUARIO);
    },
    /** ¿El usuario de la sesión tiene alguno de estos permisos? (solo para mostrar u ocultar botones) */
    puede: (...permisos) => permisos.some((p) => (sesion.usuario()?.permisos ?? []).includes(p)),
    inicio: (rol) => RAIZ + (INICIO[rol] ?? 'login.html'),
    etiquetaRol: (rol) => ETIQUETA_ROL[rol] ?? rol,
    irALogin(motivo) {
      sesion.cerrar();
      if (motivo) sessionStorage.setItem('dc_motivo_login', motivo);
      location.replace(`${RAIZ}login.html`);
    },
  };

  /* ---- Peticiones -------------------------------------------------------- */

  /**
   * Petición a la API. Devuelve el cuerpo ya convertido (si viene como { success, data }, devuelve data).
   * @param {string} metodo GET | POST | PUT | PATCH | DELETE
   * @param {string} ruta   '/pacientes', '/citas/5/estado'… (relativa a API_URL)
   * @param {object} [cuerpo]
   * @param {{ publica?: boolean, query?: object, completo?: boolean }} [opciones]  completo: devuelve el cuerpo entero (con `message`)
   */
  async function request(metodo, ruta, cuerpo, { publica = false, query, completo = false } = {}) {
    let url = API_URL + ruta;
    if (query) {
      const params = new URLSearchParams(Object.entries(query).filter(([, v]) => v !== undefined && v !== null && v !== ''));
      if ([...params].length) url += `?${params}`;
    }
    const headers = { Accept: 'application/json' };
    if (cuerpo !== undefined) headers['Content-Type'] = 'application/json';
    const token = sesion.token();
    if (token && !publica) headers.Authorization = `Bearer ${token}`;

    let respuesta;
    try {
      respuesta = await fetch(url, { method: metodo, headers, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) });
    } catch {
      throw new ApiError(0, 'No hay conexión con el servidor. Verifica que el backend esté encendido (npm start en backend/).', { code: 'NETWORK' });
    }

    const texto = await respuesta.text();
    let json = null;
    try {
      json = texto ? JSON.parse(texto) : null;
    } catch {
      json = null;
    }

    if (!respuesta.ok) {
      const mensaje = json?.message || json?.error || `Error ${respuesta.status} del servidor.`;
      // 401 en una ruta protegida: la sesión ya no sirve (venció, o la cuenta o su rol se inactivaron).
      if (respuesta.status === 401 && !publica && ruta !== '/auth/login') {
        sesion.irALogin(mensaje);
        throw new ApiError(401, mensaje, { code: json?.code });
      }
      throw new ApiError(respuesta.status, mensaje, { fields: json?.fields ?? null, code: json?.code ?? null });
    }
    if (completo) return json;
    return json && typeof json === 'object' && 'success' in json && 'data' in json ? json.data : json;
  }

  /**
   * Texto de un archivo fijo del propio frontend (organisms/<nombre>.html, con los <template> de
   * los componentes). Es el único otro `fetch` del cliente: no va al backend ni lleva token.
   */
  async function parcial(url) {
    let r;
    try {
      r = await fetch(url);
    } catch {
      throw new ApiError(0, `No se pudo cargar ${url}.`, { code: 'NETWORK' });
    }
    if (!r.ok) throw new ApiError(r.status, `No se pudo cargar ${url} (${r.status}).`);
    return r.text();
  }

  const api = {
    URL: API_URL,
    ApiError,
    request,
    parcial,
    get: (ruta, query, opciones) => request('GET', ruta, undefined, { ...opciones, query }),
    post: (ruta, cuerpo, opciones) => request('POST', ruta, cuerpo ?? {}, opciones),
    put: (ruta, cuerpo) => request('PUT', ruta, cuerpo ?? {}),
    patch: (ruta, cuerpo) => request('PATCH', ruta, cuerpo ?? {}),
    del: (ruta) => request('DELETE', ruta),

    /** POST /auth/login → guarda token y usuario (con permisos) y los devuelve. */
    async login(email, password) {
      const r = await request('POST', '/auth/login', { email, password }, { publica: true });
      const usuario = { ...r.user, permisos: r.permisos ?? r.user?.permisos ?? [] };
      sesion.guardar(r.token, usuario);
      return usuario;
    },
  };

  window.DC = Object.assign(window.DC || {}, { api, sesion, RAIZ });

  /* ---- Protección de las pantallas por rol -------------------------------- */

  function proteger() {
    const rol = document.body.dataset.role;
    if (!rol) return true;
    const usuario = sesion.usuario();
    if (!sesion.token() || !usuario) {
      sesion.irALogin('Inicia sesión para continuar.');
      return false;
    }
    if (usuario.rol !== rol) {
      location.replace(sesion.inicio(usuario.rol));
      return false;
    }
    return true;
  }

  /** Nombre, rol, correo e iniciales del usuario en la barra superior y el saludo del inicio. */
  function pintarUsuario() {
    const usuario = sesion.usuario();
    if (!usuario) return;
    const nombre = usuario.nombre || usuario.email;
    const iniciales = nombre
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0].toUpperCase())
      .join('');
    const etiqueta = sesion.etiquetaRol(usuario.rol);
    document.querySelectorAll('.topbar__user-name, .popover--profile .popover__title').forEach((el) => (el.textContent = nombre));
    document.querySelectorAll('.topbar__user-role').forEach((el) => (el.textContent = etiqueta));
    document.querySelectorAll('.popover--profile .popover__meta').forEach((el) => (el.textContent = usuario.email));
    document.querySelectorAll('.popover--profile .badge').forEach((el) => (el.textContent = etiqueta));
    document.querySelectorAll('.app-shell .topbar .avatar').forEach((el) => {
      el.title = nombre;
      el.setAttribute('aria-label', nombre);
      const span = el.querySelector('span');
      if (span) span.textContent = iniciales;
    });
    // Fecha de hoy en la barra superior (el HTML traía una fija)
    const hoyTxt = new Date().toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).replace(/^./, (c) => c.toUpperCase());
    document.querySelectorAll('.topbar__date time').forEach((t) => {
      t.textContent = hoyTxt;
      t.dateTime = new Date().toISOString().slice(0, 10);
    });
    const saludo = document.querySelector('.page-header__title');
    if (saludo && /^Hola,/.test(saludo.textContent.trim())) {
      // "Dr. Roberto Martínez" → "Hola, Dr. Roberto"; "Laura Gómez" → "Hola, Laura"
      const partes = (usuario.nombre || nombre).split(/\s+/);
      saludo.textContent = `Hola, ${/^Dra?\.$/i.test(partes[0]) ? partes.slice(0, 2).join(' ') : partes[0]}`;
    }
    const sub = document.querySelector('.page-header__subtitle');
    if (sub && / · /.test(sub.textContent)) {
      const hoy = new Date().toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
      sub.textContent = `${sub.textContent.split(' · ')[0]} · ${hoy.charAt(0).toUpperCase()}${hoy.slice(1)}`;
    }
  }

  /** "Cerrar sesión": borra el token antes de ir a login.html. */
  function conectarSalir() {
    document.addEventListener('click', (event) => {
      const salir = event.target.closest('a.popover__item--danger[href$="login.html"]');
      if (salir) sesion.cerrar();
    });
  }

  // Los scripts van con `defer`: cuando esto corre, el <body> ya existe.
  DC.paginaPermitida = proteger();
  if (DC.paginaPermitida) {
    pintarUsuario();
    conectarSalir();
  }
})();
