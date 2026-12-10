/* ==========================================================================
   ui.js — Utilidades compartidas por los módulos de cada pantalla (pages/modulos/).
   Script clásico: expone `window.DC.ui`. Depende de api.js y navigation.js
   (se cargan antes, con defer y en este orden).

   - Formatos colombianos: dinero ($ 120.000), fechas (04 de nov de 2026 · 16:30).
   - Insignias (badges) de estado con las mismas clases del HTML.
   - Tablas: dibuja las filas que llegan de la API clonando la primera fila del HTML
     como plantilla (así se conservan los íconos, clases y botones del diseño).
   - Formularios: llenar, leer, mostrar errores del backend campo por campo.
   - Avisos (toasts) con el mensaje del servidor y aviso de error genérico.
   - Plantillas: la estructura de cada átomo, molécula y organismo está maquetada en <template>
     dentro de archivos fijos de organisms/ (atoms/, molecules/ y organisms/*.html y uno por pantalla). Aquí solo se
     clonan con content.cloneNode(true) y se rellenan con textContent, atributos y clases:
     JavaScript nunca arma HTML con texto ni usa innerHTML.
   ========================================================================== */

(() => {
  'use strict';

  const $ = (selector, scope = document) => scope.querySelector(selector);
  const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];
  const nav = () => window.DC.nav;

  /* ---- Plantillas (<template> de atoms/, molecules/ y organisms/) ---------- */

  const parciales = new Map();

  /** 'ui' = piezas compartidas por nivel de Atomic Design; cualquier otro nombre = organisms/<nombre>.html */
  const ARCHIVOS = { ui: ['atoms/atoms.html', 'molecules/molecules.html', 'organisms/organisms.html'] };

  /**
   * Descarga los archivos fijos de plantillas (atoms/, molecules/, organisms/; vía api.parcial) y agrega sus <template> al documento.
   * DOMParser interpreta el archivo tal cual: no se arma HTML en JavaScript. Cada parcial se pide una vez.
   */
  function plantillas(...grupos) {
    return Promise.all(
      grupos.flatMap((g) => ARCHIVOS[g] ?? [`organisms/${g}.html`]).map((nombre) => {
        if (!parciales.has(nombre)) {
          const url = `${window.DC?.RAIZ ?? ''}${nombre}`;
          parciales.set(
            nombre,
            window.DC.api
              .parcial(url)
              .then((texto) => {
                const doc = new DOMParser().parseFromString(texto, 'text/html');
                for (const t of doc.querySelectorAll('template[id]')) if (!document.getElementById(t.id)) document.body.append(document.importNode(t, true));
              }),
          );
        }
        return parciales.get(nombre);
      }),
    );
  }
  const listas = plantillas('ui');

  /** Copia del primer elemento del <template id="…">. */
  function clonar(id) {
    const t = document.getElementById(id);
    if (!(t instanceof HTMLTemplateElement)) throw new Error(`Falta la plantilla #${id}.`);
    return t.content.firstElementChild.cloneNode(true);
  }

  /** Pone texto en los [data-campo] de `nodo`: { titulo: 'Hola' }. Un Node reemplaza el contenido. */
  function rellenar(nodo, campos) {
    for (const [k, v] of Object.entries(campos)) {
      const el = nodo.matches?.(`[data-campo="${k}"]`) ? nodo : $(`[data-campo="${k}"]`, nodo);
      if (!el) continue;
      if (v instanceof Node) el.replaceChildren(v);
      else el.textContent = v ?? '';
    }
    return nodo;
  }

  /* ---- Formatos ---------------------------------------------------------- */

  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];
  const MESES_LARGOS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

  const esc = (texto) =>
    String(texto ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  /** '2026-11-04 16:30:00' | '2026-11-04T16:30' | Date → partes locales, sin desfases de zona. */
  function partes(valor) {
    if (!valor) return null;
    if (valor instanceof Date) return { a: valor.getFullYear(), m: valor.getMonth() + 1, d: valor.getDate(), h: valor.getHours(), min: valor.getMinutes() };
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec(String(valor));
    if (!m) return null;
    return { a: +m[1], m: +m[2], d: +m[3], h: m[4] ? +m[4] : null, min: m[5] ? +m[5] : null };
  }

  const dos = (n) => String(n).padStart(2, '0');

  const fmt = {
    dinero: (n) => `$ ${Math.round(Number(n) || 0).toLocaleString('es-CO')}`,
    /** 11 de sept de 2026 */
    fecha(valor) {
      const p = partes(valor);
      return p ? `${dos(p.d)} de ${MESES[p.m - 1]} de ${p.a}` : '—';
    },
    /** 26 de octubre de 2026 */
    fechaLarga(valor) {
      const p = partes(valor);
      return p ? `${p.d} de ${MESES_LARGOS[p.m - 1]} de ${p.a}` : '—';
    },
    /** 16:30 */
    hora(valor) {
      const p = partes(valor);
      return p && p.h !== null ? `${dos(p.h)}:${dos(p.min)}` : '';
    },
    /** 04 de nov de 2026 · 16:30 */
    fechaHora(valor) {
      const p = partes(valor);
      return p ? `${fmt.fecha(valor)}${p.h !== null ? ` · ${fmt.hora(valor)}` : ''}` : '—';
    },
    /** '2026-11-04' (para inputs type=date y filtros) */
    iso(valor = new Date()) {
      const p = partes(valor);
      return p ? `${p.a}-${dos(p.m)}-${dos(p.d)}` : '';
    },
    diaSemana: (valor) => {
      const p = partes(valor);
      return p ? DIAS[new Date(p.a, p.m - 1, p.d).getDay()] : '';
    },
    iniciales: (nombre = '') =>
      nombre
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((x) => x[0].toUpperCase())
        .join(''),
    /** Texto en minúsculas y sin tildes, para data-buscar. */
    buscar: (...partesTexto) =>
      partesTexto
        .filter((x) => x !== null && x !== undefined)
        .join(' ')
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase(),
    titulo: (texto = '') => texto.charAt(0).toUpperCase() + texto.slice(1).toLowerCase().replace(/_/g, ' '),
  };

  const usarIcono = (svg, nombre) => $('use', svg).setAttribute('href', `#icon-${nombre}`);

  /** Ícono del sprite SVG que trae cada página (<symbol id="icon-…">), clonado de #tpl-icono. */
  function icono(nombre, tam = 16) {
    const svg = clonar('tpl-icono');
    usarIcono(svg, nombre);
    svg.setAttribute('width', tam);
    svg.setAttribute('height', tam);
    return svg;
  }

  /**
   * Botón de ícono para las acciones de una fila (#tpl-boton-icono).
   * @param {object} datos  data-* del botón en camelCase: { dialogOpen: 'dlg-cita', action: 'cancelar' }
   */
  function botonIcono(nombre, etiqueta, datos = {}, clase = 'btn--ghost') {
    const boton = clonar('tpl-boton-icono');
    if (clase !== 'btn--ghost') boton.classList.replace('btn--ghost', clase);
    boton.setAttribute('aria-label', etiqueta);
    boton.title = etiqueta;
    Object.assign(boton.dataset, datos);
    usarIcono(boton, nombre);
    return boton;
  }

  /** Enlace con solo un ícono (#tpl-enlace-icono). */
  function enlaceIcono(nombre, etiqueta, href) {
    const a = clonar('tpl-enlace-icono');
    a.href = href;
    a.setAttribute('aria-label', etiqueta);
    a.title = etiqueta;
    usarIcono(a, nombre);
    return a;
  }

  /** Grupo de acciones de una fila con los botones o enlaces dados (los falsos se omiten). */
  function grupoAcciones(...nodos) {
    const grupo = clonar('tpl-grupo-acciones');
    grupo.append(...nodos.filter(Boolean));
    return grupo;
  }

  /** <option> clonado de #tpl-opcion. */
  function opcion(texto, valor = '', { disabled = false, selected = false } = {}) {
    const o = clonar('tpl-opcion');
    o.value = String(valor);
    o.textContent = texto;
    o.disabled = disabled;
    o.selected = o.defaultSelected = selected;
    return o;
  }

  /** Deja en el <select> una sola opción deshabilitada con un mensaje ("Elige primero…"). */
  const mensajeSelect = (select, texto) => select.replaceChildren(opcion(texto, '', { disabled: true, selected: true }));

  /** Radio con etiqueta (#tpl-radio). */
  function radio(name, valor, texto) {
    const label = clonar('tpl-radio');
    const input = $('input', label);
    input.name = name;
    input.value = String(valor);
    $('.check__label', label).textContent = texto;
    return label;
  }

  /** Aviso detail-alert (#tpl-alerta): tipo 'danger' | 'info' | 'warning'. */
  function alerta(tipo, nombreIcono, titulo, texto) {
    const el = clonar('tpl-alerta');
    el.classList.add(`detail-alert--${tipo}`);
    if (tipo === 'danger') el.setAttribute('role', 'alert');
    $('.detail-alert__icon', el).append(icono(nombreIcono));
    return rellenar(el, { titulo, texto });
  }

  /**
   * Abre el diálogo `id` como si se hubiera pulsado un botón con esos data-* (registro, dialogMode, fecha…).
   * El abridor (#tpl-abridor) no se inserta en la página.
   */
  function abrirDialogo(id, datos = {}) {
    const abridor = clonar('tpl-abridor');
    abridor.dataset.dialogOpen = id;
    for (const [k, v] of Object.entries(datos)) {
      if (v === undefined || v === null) continue;
      abridor.dataset[k] = k === 'registro' && typeof v !== 'string' ? JSON.stringify(v) : String(v);
    }
    nav().openDialog(abridor);
  }

  /** Mensaje con un nombre en negrita (#tpl-mensaje-destacado): "¿Eliminar el tratamiento **X**? …" */
  const mensajeDestacado = (antes, destacado, despues) => rellenar(clonar('tpl-mensaje-destacado'), { antes, destacado, despues });

  /** Texto vacío de un panel (#tpl-parrafo-vacio). */
  function parrafoVacio(texto) {
    const p = clonar('tpl-parrafo-vacio');
    p.textContent = texto;
    return p;
  }

  /** Fila vacía de una lista <ul> (#tpl-item-vacio). */
  function itemVacio(texto) {
    const li = clonar('tpl-item-vacio');
    $('.item-list__empty', li).textContent = texto;
    return li;
  }

  /** Fila de lista con un solo mensaje (#tpl-item-mensaje): "Cargando…", "Aún no tiene abonos." */
  function itemMensaje(texto) {
    const li = clonar('tpl-item-mensaje');
    $('.item-list__meta', li).textContent = texto;
    return li;
  }

  /** Fila de item-list (#tpl-item-lista) con título, dato y columna lateral (texto o nodo). */
  const itemLista = ({ titulo, meta, aside }) => rellenar(clonar('tpl-item-lista'), { titulo, meta, aside });

  /* ---- Insignias de estado ---------------------------------------------- */

  const BADGES = {
    ACTIVO: ['badge--success', 'Activo'],
    INACTIVO: ['badge--danger', 'Inactivo'],
    PROGRAMADA: ['badge--info', 'Programada'],
    PENDIENTE_CONFIRMACION: ['', 'Pendiente'],
    CONFIRMADA: ['badge--primary', 'Confirmada'],
    EN_ATENCION: ['badge--warning', 'En atención'],
    COMPLETADA: ['badge--success', 'Completada'],
    CANCELADA: ['badge--danger', 'Cancelada'],
    PENDIENTE: ['badge--warning', 'Pendiente'],
    PAGADO: ['badge--success', 'Pagado'],
    PENDIENTE_LLAMADA: ['badge--warning', 'Por llamar'],
    AGENDADA: ['badge--success', 'Agendada'],
    DESCARTADA: ['badge--danger', 'Descartada'],
  };

  /** Estados que la base sí usa: sus chips se muestran aunque estén en 0. */
  const BADGES_VALIDOS = new Set(['ACTIVO', 'INACTIVO', 'PROGRAMADA', 'PENDIENTE_CONFIRMACION', 'COMPLETADA', 'CANCELADA', 'PENDIENTE', 'PAGADO', 'MANTENIMIENTO', 'INCIDENCIA_TECNICA', 'INVENTARIO', 'SOPORTE_SISTEMA', 'ADMINISTRATIVA']);

  /** Insignia de estado clonada de #tpl-badge. */
  function badge(estado) {
    const [clase, texto] = BADGES[estado] ?? ['', fmt.titulo(estado ?? '')];
    const el = clonar('tpl-badge');
    if (clase) el.classList.add(clase);
    el.dataset.estado = estado ?? '';
    el.append(texto);
    return el;
  }

  /* ---- Avisos ------------------------------------------------------------ */

  function region() {
    let r = $('.toast-region');
    if (!r) {
      r = clonar('tpl-region-avisos');
      document.body.append(r);
    }
    return r;
  }

  /** Muestra el aviso `id` del HTML; si se da `mensaje`, reemplaza su texto. */
  function toast(id, mensaje) {
    const el = document.getElementById(id);
    if (!el) return mensaje ? aviso(mensaje, 'success') : undefined;
    if (mensaje) {
      const p = $('.toast__message', el) ?? $('.molecule-toast__text', el);
      if (p) p.textContent = mensaje;
    }
    nav().showToast(id);
  }

  /** Aviso para errores o pantallas sin aviso propio, clonado de #tpl-aviso. */
  function aviso(mensaje, tipo = 'danger') {
    const id = `toast-dc-${tipo}`;
    let el = document.getElementById(id);
    if (!el) {
      // Si el aviso llega antes que atoms/, molecules/ y organisms/*.html (p. ej. un error al cargar), se muestra al terminar.
      if (!document.getElementById('tpl-aviso')) return void listas.then(() => aviso(mensaje, tipo), () => {});
      el = clonar('tpl-aviso');
      el.classList.add(`toast--${tipo}`);
      el.id = id;
      if (tipo === 'danger') el.setAttribute('role', 'alert');
      $('[data-toast-close]', el).dataset.toastClose = id;
      region().append(el);
    }
    $('.toast__message', el).textContent = mensaje;
    nav().showToast(id);
  }

  const error = (err) => aviso(err?.message ?? String(err), 'danger');

  /* ---- Tablas ------------------------------------------------------------ */

  const filasPlantilla = new WeakMap();

  /**
   * Dibuja `items` en la tabla. La primera fila `tr[data-key]` del HTML se usa como plantilla
   * (se guarda la primera vez); las filas de ejemplo se quitan.
   * @param {Element|string} tabla  <table>, su <tbody> o un selector
   * @param {object[]} items
   * @param {(tr: HTMLTableRowElement, item: object) => void} llenar  completa las celdas
   * @param {{ key: (i) => any, buscar?: (i) => string, filtro?: (i) => string }} opciones
   */
  function filas(tabla, items, llenar, { key, buscar, filtro } = {}) {
    const tbody = typeof tabla === 'string' ? $(tabla) : tabla.tBodies?.[0] ?? tabla;
    if (!tbody) return;
    if (!filasPlantilla.has(tbody)) {
      // La fila está maquetada en <template data-fila> dentro del <tbody> (sin datos de ejemplo).
      const molde = $(':scope > template[data-fila]', tbody)?.content.firstElementChild ?? $('tr[data-key]', tbody);
      if (!molde) return;
      filasPlantilla.set(tbody, molde.cloneNode(true));
    }
    const plantilla = filasPlantilla.get(tbody);
    $$('tr[data-key]', tbody).forEach((tr) => tr.remove());
    const fin = $('.data-table__sin-resultados', tbody);
    const frag = document.createDocumentFragment();
    for (const item of items) {
      const tr = plantilla.cloneNode(true);
      tr.classList.remove('is-oculta');
      tr.dataset.key = String(key ? key(item) : item.id);
      tr.dataset.registro = JSON.stringify(item);
      if (buscar) tr.dataset.buscar = buscar(item);
      if (filtro) tr.dataset.filtro = filtro(item) ?? '';
      llenar(tr, item);
      frag.append(tr);
    }
    tbody.insertBefore(frag, fin ?? null);
    const contenedor = tbody.closest('.data-table');
    if (contenedor) {
      contarChips(contenedor, items.map((i) => (filtro ? filtro(i) ?? '' : '')));
      nav().filtrarTabla(contenedor);
    }
  }

  /**
   * Conteos de los filtros rápidos (chips) con los datos reales. Un chip de un estado que no
   * existe en la base (p. ej. "En atención") se oculta si no tiene registros.
   */
  function contarChips(contenedor, valores) {
    $$('input[data-action="filtrar"]', contenedor).forEach((radio) => {
      const n = radio.value ? valores.filter((v) => v === radio.value).length : valores.length;
      const chip = radio.closest('.chip');
      const cuenta = chip && $('.chip__count', chip);
      if (cuenta) cuenta.textContent = String(n);
      if (chip && radio.value) chip.hidden = n === 0 && !radio.checked && !BADGES_VALIDOS.has(radio.value);
    });
  }

  /** Celda por su data-label (las tablas del diseño las rotulan así para móvil). */
  const celda = (tr, etiqueta) => $(`td[data-label="${etiqueta}"]`, tr);

  /** Pone texto, o un nodo clonado de una plantilla (badge, botón…), en la celda con ese data-label. */
  function poner(tr, etiqueta, valor) {
    const td = celda(tr, etiqueta);
    if (!td) return;
    if (valor instanceof Node) td.replaceChildren(valor);
    else td.textContent = valor ?? '—';
  }

  /** Mensaje "Cargando…" / error en la fila vacía de la tabla mientras llegan los datos. */
  function estadoTabla(tabla, texto) {
    const tbody = typeof tabla === 'string' ? $(tabla) : tabla.tBodies?.[0] ?? tabla;
    const vacia = tbody && $('.data-table__sin-resultados td', tbody);
    if (!vacia) return;
    vacia.dataset.textoOriginal ??= vacia.textContent;
    vacia.textContent = texto ?? vacia.dataset.textoOriginal;
    if (texto) tbody.closest('.data-table')?.classList.add('sin-resultados');
  }

  /* ---- Formularios ------------------------------------------------------- */

  /** Registro (JSON de data-registro) de la fila o tarjeta que contiene `el`. */
  function registro(el) {
    const host = el?.closest?.('[data-registro]');
    if (!host) return null;
    try {
      return JSON.parse(host.dataset.registro);
    } catch {
      return null;
    }
  }

  /** Pone los valores de `datos` en los campos con el mismo name. */
  function llenar(form, datos = {}) {
    for (const el of form.elements) {
      if (!el.name || !(el.name in datos)) continue;
      const v = datos[el.name];
      if (el.type === 'radio') el.checked = String(v) === el.value;
      else if (el.type === 'checkbox') el.checked = Array.isArray(v) ? v.map(String).includes(el.value) : Boolean(v);
      else if (el.type === 'date') el.value = v ? fmt.iso(v) : '';
      else el.value = v ?? '';
    }
  }

  /** Lee el formulario: { name: valor }; los checkbox con el mismo name forman una lista. */
  function datos(form) {
    const out = {};
    const multiples = new Set($$('input[type="checkbox"][name]', form).map((c) => c.name).filter((n, i, a) => a.indexOf(n) !== i));
    for (const el of form.elements) {
      if (!el.name || el.disabled) continue;
      if (el.type === 'checkbox') {
        if (multiples.has(el.name)) (out[el.name] ??= []), el.checked && out[el.name].push(el.value);
        else out[el.name] = el.checked;
      } else if (el.type === 'radio') {
        if (el.checked) out[el.name] = el.value;
      } else if (el.type !== 'submit' && el.type !== 'button' && el.type !== 'search') {
        out[el.name] = typeof el.value === 'string' ? el.value.trim() : el.value;
      }
    }
    return out;
  }

  function contenedorError(scope) {
    return $('.modal-form__error', scope) ?? $('.dialog__error', scope) ?? $('[data-modal-error]', scope) ?? $('.form__error', scope);
  }

  function limpiarErrores(scope) {
    if (!scope) return;
    $$('[aria-invalid="true"]', scope).forEach((el) => el.removeAttribute('aria-invalid'));
    $$('.field__error', scope).forEach((el) => (el.textContent = ''));
    const general = contenedorError(scope);
    if (general) general.textContent = '';
  }

  /**
   * Muestra un ApiError: el mensaje general arriba del formulario y cada `fields[campo]` bajo su
   * campo. Si no hay dónde ponerlo, usa un aviso de error.
   */
  function errores(scope, err) {
    limpiarErrores(scope);
    let ubicados = 0;
    for (const [campo, mensaje] of Object.entries(err?.fields ?? {})) {
      const el = scope && $(`[name="${CSS.escape(campo)}"]`, scope);
      if (!el) continue;
      el.setAttribute('aria-invalid', 'true');
      const ids = (el.getAttribute('aria-describedby') ?? '').split(/\s+/).filter((id) => id.endsWith('-error'));
      const destino = (ids[0] && document.getElementById(ids[0])) ?? $('.field__error', el.closest('.field') ?? scope);
      if (destino) {
        destino.textContent = mensaje;
        ubicados++;
      }
    }
    const general = scope && contenedorError(scope);
    const sinUbicar = Object.entries(err?.fields ?? {}).length - ubicados;
    const texto = sinUbicar > 0 ? `${err.message} ${Object.values(err.fields).join(' ')}` : err?.message ?? 'Ocurrió un error.';
    if (general) {
      general.textContent = texto;
      general.hidden = false;
    } else error({ message: texto });
    $('[aria-invalid="true"]', scope ?? document)?.focus?.();
  }

  /** Deshabilita el botón mientras corre la petición (evita doble envío). */
  async function ocupado(boton, fn) {
    if (boton) {
      boton.disabled = true;
      boton.setAttribute('aria-busy', 'true');
    }
    try {
      return await fn();
    } finally {
      if (boton) {
        boton.disabled = false;
        boton.removeAttribute('aria-busy');
      }
    }
  }

  /**
   * Conecta un formulario del diseño al backend.
   *   ui.formulario(form, async (datos, { dialog, modo, registro }) => { await api.post(...); return 'mensaje' })
   * Si sale bien: cierra el diálogo, limpia el formulario y muestra el aviso del HTML.
   * Si falla: deja el diálogo abierto con los errores del backend bajo cada campo.
   */
  function formulario(form, enviar) {
    if (!form) return;
    form.setAttribute('data-api', '');
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (event.submitter?.value === 'cancelar') return;
      if (!form.checkValidity()) return form.reportValidity();
      const dialog = form.closest('dialog');
      const modo = dialog?.classList.contains('modo-editar') ? 'editar' : 'nuevo';
      limpiarErrores(form);
      await ocupado(event.submitter ?? $('[type="submit"]', form), async () => {
        try {
          const mensaje = await enviar(datos(form), { dialog, modo, registro: dialog?._registro ?? null, form, submitter: event.submitter });
          if (mensaje === false) return;
          const idToast = dialog?.dataset.toastPendiente || form.dataset.toast;
          if (dialog?.open) dialog.close();
          form.reset();
          if (idToast) toast(idToast, typeof mensaje === 'string' ? mensaje : undefined);
          else if (typeof mensaje === 'string') aviso(mensaje, 'success');
        } catch (err) {
          errores(form, err);
        }
      });
    });
  }

  /**
   * Conecta un botón de confirmación de un diálogo (Eliminar, Inactivar, Cancelar cita…).
   *   ui.accion(boton, async ({ dialog, registro }) => { await api.del(...) })
   */
  function accion(boton, hacer) {
    if (!boton) return;
    boton.setAttribute('data-api', '');
    boton.addEventListener('click', async () => {
      const dialog = boton.closest('dialog');
      limpiarErrores(dialog);
      await ocupado(boton, async () => {
        try {
          const mensaje = await hacer({ dialog, registro: dialog?._registro ?? null, opener: dialog?._opener ?? null });
          if (mensaje === false) return;
          if (dialog?.open) dialog.close();
          if (boton.dataset.toast) toast(boton.dataset.toast, typeof mensaje === 'string' ? mensaje : undefined);
          else if (typeof mensaje === 'string') aviso(mensaje, 'success');
        } catch (err) {
          if (dialog) errores(dialog, err);
          else error(err);
        }
      });
    });
  }

  /** Llena un <select> con opciones { value, text }; conserva la primera opción vacía si existe. */
  function opciones(select, items, { valor, texto, vacio } = {}) {
    if (!select) return;
    const actual = select.value;
    const placeholder = $('option[value=""]', select);
    select.replaceChildren();
    if (placeholder || vacio) select.append(placeholder ?? opcion(vacio, ''));
    for (const item of items) select.append(opcion(texto(item), valor(item)));
    if ([...select.options].some((o) => o.value === actual)) select.value = actual;
  }

  /* ---- Tarjetas de indicadores y listas de datos -------------------------- */

  /** Pone el valor del indicador (.kpi) cuya etiqueta es `etiqueta`. Devuelve si lo encontró. */
  function kpi(etiqueta, valor, scope = document) {
    const tarjeta = $$('.kpi', scope).find((k) => $('.kpi__label', k)?.textContent.trim() === etiqueta);
    const el = tarjeta && $('.kpi__value', tarjeta);
    if (el) el.textContent = String(valor);
    return Boolean(el);
  }

  /** En un <dl class="data-list">, pone en cada <dd> el texto (o nodo) según el texto de su <dt>. */
  function datosLista(scope, valores) {
    $$('.data-list > div', scope).forEach((fila) => {
      const k = $('dt', fila)?.textContent.trim();
      if (!k || !(k in valores)) return;
      const v = valores[k];
      if (v instanceof Node) $('dd', fila).replaceChildren(v);
      else $('dd', fila).textContent = v ?? '—';
    });
  }

  /* ---- Diálogos: registro de la fila que los abrió ------------------------ */

  // Al abrir un diálogo desde una fila, guarda su registro en el diálogo (dialog._registro) y,
  // en modo "editar", llena el formulario con él. Los módulos pueden escuchar 'dc:abrir' para más.
  document.addEventListener('dc:abrir', (event) => {
    const dialog = event.target;
    const { opener } = event.detail;
    dialog._opener = opener;
    dialog._registro = registro(opener);
    limpiarErrores(dialog);
    const form = $('form', dialog);
    if (form && opener.dataset.dialogMode === 'editar' && dialog._registro) {
      form.reset();
      llenar(form, dialog._registro);
    }
  }, true); // captura: corre ANTES que los oyentes del propio diálogo en los módulos

  /**
   * Ejecuta `fn` cuando la página está permitida (sesión y rol correctos) y ya están cargadas las
   * plantillas de atoms/, molecules/ y organisms/*.html y de los parciales propios de la pantalla (`parcialesPagina`).
   */
  function iniciar(fn, parcialesPagina = []) {
    if (window.DC.paginaPermitida === false) return;
    Promise.all([listas, plantillas(...parcialesPagina)])
      .then(fn)
      .catch((err) => {
        console.error(err);
        error(err);
      });
  }

  /* ---- Notificaciones de la barra superior (salen de los datos reales) ---- */

  function haceCuanto(fecha) {
    const min = Math.round((Date.now() - new Date(String(fecha).replace(' ', 'T'))) / 60000);
    if (min < 1) return 'hace un momento';
    if (min < 60) return `hace ${min} minuto${min === 1 ? '' : 's'}`;
    const h = Math.round(min / 60);
    if (h < 24) return `hace ${h} hora${h === 1 ? '' : 's'}`;
    const d = Math.round(h / 24);
    return `hace ${d} día${d === 1 ? '' : 's'}`;
  }

  async function notificaciones() {
    const lista = $('.popover--notifications .notif-list');
    if (!lista) return;
    const { api, sesion } = window.DC;
    const yo = sesion.usuario() ?? {};
    const claveLeidas = `dc_notif_leidas_${yo.id_usuario}`;
    const leidas = new Set(JSON.parse(localStorage.getItem(claveLeidas) || '[]'));
    const items = [];
    const fechaDe = (c) => new Date(String(c.fecha_hora).replace(' ', 'T'));
    const ahora = new Date();
    try {
      let citas = await api.get('/citas');
      if (yo.rol === 'ESPECIALISTA') citas = citas.filter((c) => c.id_especialista === yo.id_especialista);
      if (yo.rol === 'ADMINISTRADOR' || yo.rol === 'RECEPCIONISTA') {
        citas
          .filter((c) => c.estado_cita === 'PENDIENTE_CONFIRMACION' && fechaDe(c) >= ahora)
          .forEach((c) =>
            items.push({ id: `cita-${c.id_cita}`, tipo: 'info', icono: 'calendar', titulo: 'Cita por confirmar', mensaje: `${c.paciente_nombre} solicitó ${c.servicio_nombre} para el ${fmt.fechaHora(c.fecha_hora)}.`, fecha: c.fecha_creacion }),
          );
        if (sesion.puede('GESTIONAR_PACIENTES')) {
          const solicitudes = await api.get('/citas/solicitudes-web').catch(() => []);
          solicitudes
            .filter((x) => x.estado === 'PENDIENTE_LLAMADA')
            .forEach((x) => items.push({ id: `web-${x.id_solicitud}`, tipo: 'warning', icono: 'alert-triangle', titulo: 'Solicitud desde la web', mensaje: `${x.nombre} (${x.telefono}) pidió cita de ${x.especialidad}. Hay que llamarlo.`, fecha: x.fecha_creacion }));
        }
      } else {
        // Odontólogo: sus citas de hoy · Paciente: sus próximas citas
        citas
          .filter((c) => ['PROGRAMADA', 'PENDIENTE_CONFIRMACION'].includes(c.estado_cita) && fechaDe(c) >= ahora && (yo.rol === 'PACIENTE' || fechaDe(c).toDateString() === ahora.toDateString()))
          .forEach((c) =>
            items.push({
              id: `cita-${c.id_cita}-${c.estado_cita}`,
              tipo: c.estado_cita === 'PROGRAMADA' ? 'success' : 'info',
              icono: c.estado_cita === 'PROGRAMADA' ? 'check-circle' : 'info',
              titulo: yo.rol === 'PACIENTE' ? (c.estado_cita === 'PROGRAMADA' ? 'Cita confirmada' : 'Cita en espera de confirmación') : 'Cita de hoy',
              mensaje: yo.rol === 'PACIENTE' ? `${c.servicio_nombre} con ${c.especialista_nombre}, ${fmt.fechaHora(c.fecha_hora)}.` : `${fmt.hora(c.fecha_hora)} · ${c.paciente_nombre} · ${c.servicio_nombre}.`,
              fecha: c.fecha_creacion,
            }),
          );
      }
    } catch {
      return; // sin conexión: la campana queda como está
    }
    items.sort((x, y) => String(y.fecha).localeCompare(String(x.fecha)));
    const mostrar = items.slice(0, 8);
    lista.replaceChildren(
      ...(mostrar.length
        ? mostrar.map((n) => {
            const li = clonar('tpl-notificacion');
            const boton = $('.notif-item', li);
            boton.classList.add(`notif-item--${n.tipo}`);
            boton.classList.toggle('is-unread', !leidas.has(n.id));
            boton.dataset.notif = n.id;
            $('.notif-item__icon', li).append(icono(n.icono));
            return rellenar(li, { titulo: n.titulo, 'sin-leer': leidas.has(n.id) ? '' : ' (sin leer)', mensaje: n.mensaje, tiempo: haceCuanto(n.fecha) });
          })
        : [itemVacio('No tienes notificaciones.')]),
    );
    const contar = () => {
      const n = $$('.notif-item.is-unread', lista).length;
      $$('.topbar__count').forEach((c) => {
        c.textContent = String(n);
        c.hidden = n === 0;
      });
    };
    const marcar = (boton) => {
      boton.classList.remove('is-unread');
      const oculto = $('.u-visually-hidden', boton);
      if (oculto) oculto.textContent = '';
      leidas.add(boton.dataset.notif);
      localStorage.setItem(claveLeidas, JSON.stringify([...leidas].slice(-200)));
    };
    contar();
    document.addEventListener('click', (event) => {
      const una = event.target.closest('[data-action="leer-notificacion"][data-notif]');
      const todas = event.target.closest('[data-action="leer-notificaciones"]');
      if (una) marcar(una);
      if (todas) $$('.notif-item.is-unread', lista).forEach(marcar);
      if (una || todas) contar();
    });
  }

  /* ---- «Mi perfil» del menú de usuario (las cuatro áreas con sesión) -------
     El ítem y el diálogo están maquetados en organisms/organisms.html (#tpl-perfil-item, #tpl-dlg-perfil):
     aquí se clonan una vez, se llenan con GET /api/auth/perfil y se guardan con PUT /api/auth/perfil.
     El backend decide qué se puede cambiar; al guardar se refresca la sesión y el nombre de la barra. */

  const CLAVES = ['password_actual', 'password_nueva', 'password_confirmacion'];

  function perfil() {
    const menu = $('.popover--profile .popover__menu');
    if (!menu || document.getElementById('dlg-perfil')) return;
    const { api, sesion } = window.DC;
    menu.insertBefore(clonar('tpl-perfil-item'), $('.popover__item--danger', menu)?.closest('li') ?? null);
    const dialog = clonar('tpl-dlg-perfil');
    document.body.append(dialog);
    const form = $('form', dialog);
    const campos = form.elements;
    const cargando = $('[data-perfil="cargando"]', dialog);
    const ficha = $('[data-perfil="ficha"]', dialog);
    const guardar = $('[type="submit"]', form);
    let correoActual = '';

    // La contraseña actual es obligatoria si cambia el correo o la contraseña; la confirmación debe coincidir.
    function reglasClave() {
      const nueva = campos.password_nueva.value;
      campos.password_actual.required = Boolean(nueva) || campos.email.value.trim().toLowerCase() !== correoActual;
      campos.password_confirmacion.required = Boolean(nueva);
      campos.password_confirmacion.setCustomValidity(nueva && campos.password_confirmacion.value !== nueva ? 'Las contraseñas no coinciden.' : '');
    }
    form.addEventListener('input', reglasClave);

    const habilitar = (si, conFicha = true) => {
      for (const el of campos) if (el.name) el.disabled = !si || (!conFicha && ficha.contains(el));
      guardar.disabled = !si;
    };

    async function abrir() {
      nav().closePopovers();
      form.reset();
      limpiarErrores(form);
      habilitar(false);
      cargando.hidden = false;
      abrirDialogo('dlg-perfil');
      try {
        const datosPerfil = await api.get('/auth/perfil');
        correoActual = datosPerfil.email.toLowerCase();
        ficha.hidden = !datosPerfil.ficha;
        campos.telefono.required = Boolean(datosPerfil.telefono_obligatorio);
        $('[data-perfil="tel-obligatorio"]', dialog).hidden = !datosPerfil.telefono_obligatorio;
        habilitar(true, Boolean(datosPerfil.ficha));
        llenar(form, datosPerfil);
        reglasClave();
        cargando.hidden = true;
        (datosPerfil.ficha ? campos.nombres : campos.email).focus();
      } catch (err) {
        cargando.hidden = true;
        errores(form, err);
      }
    }

    document.addEventListener('click', (event) => {
      if (event.target.closest('[data-action="abrir-perfil"]')) abrir();
    });

    formulario(form, async (valores) => {
      // ui.datos() recorta espacios; las contraseñas se envían tal cual se escribieron.
      for (const nombre of CLAVES) valores[nombre] = campos[nombre].value;
      if (!valores.password_nueva) {
        delete valores.password_nueva;
        delete valores.password_confirmacion;
      }
      if (!valores.password_actual) delete valores.password_actual;
      const { usuario } = await api.put('/auth/perfil', valores);
      sesion.actualizar(usuario);
      return 'Tu perfil quedó actualizado.';
    });
  }

  if (window.DC?.paginaPermitida !== false && window.DC?.sesion?.token()) {
    listas.then(
      () => {
        perfil();
        return notificaciones();
      },
      () => {},
    );
  }

  window.DC = Object.assign(window.DC || {}, {
    ui: {
      $, $$, esc, fmt, plantillas, clonar, rellenar, abrirDialogo,
      icono, botonIcono, enlaceIcono, grupoAcciones, opcion, mensajeSelect, radio, alerta, mensajeDestacado, parrafoVacio, itemVacio, itemMensaje, itemLista, badge,
      kpi, datosLista, toast, aviso, error, filas, celda, poner, estadoTabla, registro, llenar, datos, errores, limpiarErrores, ocupado, formulario, accion, opciones, iniciar,
    },
  });
})();
