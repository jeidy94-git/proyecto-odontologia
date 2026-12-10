/* index.html (página pública, sin sesión)
   GET /api/tratamientos → tarjetas de "Tratamientos destacados" con los precios reales.
   GET /api/equipo       → tabla "Especialistas y disponibilidad" con los odontólogos activos.
   El formulario "Agendar cita" (solicitud web) ya lo envía navigation.js a POST /api/citas/solicitud-web.
   Las tarjetas y filas se clonan de <template data-item> / <template data-fila> del propio index.html.
   Estados (cargando, vacío, error) maquetados en el HTML: .landing-estado[data-estado]; aquí solo se muestra uno.
   Sin datos de ejemplo: si el backend está apagado se ve el bloque de error. */
(() => {
  'use strict';
  const { api, ui } = window.DC;
  const { $, $$, fmt } = ui;
  const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  const TONOS = ['primary', 'info', 'warning', 'success', 'danger'];

  /** Muestra el bloque de estado `cual` ('cargando' | 'vacio' | 'error' | null) dentro de `cont`. */
  function estado(cont, cual) {
    $$('.landing-estado', cont).forEach((el) => (el.hidden = el.dataset.estado !== cual));
  }
  /** Quita lo que se dibujó antes (conserva <template> y bloques de estado). */
  const limpiar = (cont) => [...cont.children].forEach((el) => el.tagName !== 'TEMPLATE' && !el.classList.contains('landing-estado') && el.remove());

  function tratamientos(lista) {
    const grid = $('#destacados .organism-featured__grid');
    const molde = grid && $(':scope > template[data-item]', grid)?.content.firstElementChild;
    if (!molde) return;
    limpiar(grid);
    estado(grid, lista.length ? null : 'vacio');
    lista.forEach((s, i) => {
      const li = molde.cloneNode(true);
      const badge = $('.molecule-treatment-card__top .atom-badge', li);
      if (badge) {
        if (i === 0) badge.replaceChildren(ui.clonar('tpl-landing-punto'), 'Valoración');
        else badge.remove();
      }
      const tile = $('.atom-icon-tile', li);
      if (tile) tile.dataset.tone = TONOS[i % TONOS.length];
      $('.molecule-treatment-card__category', li).textContent = s.codigo_servicio;
      const link = $('.molecule-treatment-card__link', li);
      link.textContent = s.nombre_servicio;
      link.href = '#contacto';
      $('.atom-rating', li)?.remove(); // sin calificaciones inventadas
      const meta = $('.molecule-treatment-card__meta', li);
      if (meta) {
        const incluye = ui.clonar('tpl-landing-incluye');
        $('dd', incluye).textContent = s.descripcion || 'Según tu valoración';
        meta.replaceChildren(incluye);
      }
      const precio = $('.atom-price data', li);
      if (precio) {
        precio.value = String(s.precio_base);
        precio.textContent = fmt.dinero(s.precio_base).replace(/\s/g, '');
      }
      const agendar = $('.molecule-treatment-card__book', li);
      if (agendar) agendar.setAttribute('aria-label', `Agendar ${s.nombre_servicio}`);
      grid.append(li);
    });
  }

  /** Próxima franja de atención según el horario semanal (hoy si aún no ha terminado). */
  function proximaAtencion(horarios) {
    const ahora = new Date();
    for (let d = 0; d < 7; d++) {
      const dia = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + d);
      const rangos = horarios.filter((h) => h.dia_semana === DIAS[dia.getDay()]).sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio));
      for (const r of rangos) {
        const [hh, mm] = r.hora_inicio.split(':').map(Number);
        const [fh, fm] = r.hora_fin.split(':').map(Number);
        const fin = new Date(dia);
        fin.setHours(fh, fm);
        if (fin <= ahora) continue;
        const inicio = new Date(dia);
        inicio.setHours(hh, mm);
        const hora = (d === 0 && inicio < ahora ? 'ahora' : inicio.toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' }));
        const cuando = d === 0 ? 'Hoy' : d === 1 ? 'Mañana' : DIAS[dia.getDay()];
        return hora === 'ahora' ? `${cuando}, hasta las ${r.hora_fin}` : `${cuando}, ${hora}`;
      }
    }
    return null;
  }

  function equipo(lista) {
    const tabla = $('.molecule-data-table__table');
    const molde = tabla && $('tbody > template[data-fila]', tabla)?.content.firstElementChild;
    if (!molde) return;
    const ths = $$('thead th', tabla);
    if (ths[2]) ths[2].textContent = 'Días de atención';
    if (ths[3]) ths[3].textContent = 'Próxima atención';
    const cuerpo = $('tbody', tabla);
    limpiar(cuerpo);
    estado(cuerpo, lista.length ? null : 'vacio');
    lista.forEach((e, i) => {
      const tr = molde.cloneNode(true);
      const avatar = $('.atom-avatar', tr);
      avatar.textContent = fmt.iniciales(e.nombre.replace(/^Dra?\.\s*/, ''));
      avatar.dataset.tone = TONOS[i % TONOS.length];
      $('.molecule-data-table__name', tr).textContent = e.nombre;
      $('.molecule-data-table__sub', tr).textContent = e.especialidad;
      const tds = $$('td', tr);
      tds[0].textContent = e.especialidad;
      const dias = [...new Set(e.horarios.map((h) => h.dia_semana))];
      tds[1].textContent = dias.length ? dias.join(', ') : 'Por definir';
      const proxima = proximaAtencion(e.horarios);
      const disponible = ui.clonar('tpl-landing-disponibilidad');
      disponible.classList.toggle('atom-badge--success', !!proxima);
      disponible.append(proxima ?? 'Sin horario');
      tds[2].replaceChildren(disponible);
      cuerpo.append(tr);
    });
    const resumen = $('.molecule-data-table__status');
    if (resumen) resumen.textContent = `${lista.length} especialista${lista.length === 1 ? '' : 's'} · actualizado hoy`;
  }

  // Las piezas que se clonan están en organisms/landing.html
  Promise.all([api.get('/tratamientos', undefined, { publica: true }), api.get('/equipo', undefined, { publica: true }), ui.plantillas('landing')])
    .then(([servicios, odontologos]) => {
      tratamientos(servicios.filter((s) => s.estado === 'ACTIVO'));
      equipo(odontologos.filter((e) => e.horarios.length)); // sin horario no se le puede pedir cita
    })
    .catch(() => {
      // Backend apagado o error: bloques de error maquetados en index.html (nada de contenido de ejemplo)
      const grid = $('#destacados .organism-featured__grid');
      const cuerpo = $('.molecule-data-table__table tbody');
      if (grid) estado(grid, 'error');
      if (cuerpo) estado(cuerpo, 'error');
      const status = $('.molecule-data-table__status');
      if (status) status.textContent = 'Sin conexión con el consultorio';
    });
})();
