/* Agenda de citas: admin/citas.html, asistente/agenda.html y doctor/agenda.html
   GET /api/citas · POST /api/citas · PUT /api/citas/:id (reprogramar) · PATCH /api/citas/:id/estado
   GET /api/especialistas (con horarios: de ahí salen las franjas, RN-02) · GET /api/pacientes · GET /api/servicios

   - Calendario (día / semana / mes / lista) dibujado con las citas reales, con navegación
     anterior / hoy / siguiente y filtro por odontólogo.
   - Tabla "Lista" con búsqueda y filtros por estado.
   - Un solo diálogo de detalle (#dlg-cita) con las acciones que permite el estado y el rol:
     confirmar, completar, reprogramar, cancelar y abrir la historia clínica.
   - Agendar / reprogramar: el select de hora solo ofrece franjas libres dentro del horario. */
(() => {
  'use strict';
  const { api, ui, sesion } = window.DC;
  const { $, $$, fmt, esc } = ui;

  const yo = sesion.usuario();
  const ROL = yo?.rol;
  const esDoctor = ROL === 'ESPECIALISTA';
  const puedeAgendar = sesion.puede('CREAR_CITA');
  const puedeCancelar = sesion.puede('CANCELAR_CITA');
  const puedeConfirmar = ['ADMINISTRADOR', 'RECEPCIONISTA'].includes(ROL);
  const ACTIVAS = ['PROGRAMADA', 'PENDIENTE_CONFIRMACION'];
  const CLASE_CARD = { PROGRAMADA: '', PENDIENTE_CONFIRMACION: 'cita-card--pendiente', COMPLETADA: 'cita-card--completada', CANCELADA: 'cita-card--cancelada' };
  const DIAS_CORTOS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];

  const calendario = $('section.calendar');
  const tabla = $('.data-table table') ?? $('table');
  const hrefHistoria = $('a[href*="historia.html#paciente-"]')?.getAttribute('href') ?? null; // solo admin y doctor

  let citas = [];
  let especialistas = [];
  let cursor = new Date(); // fecha que muestra el calendario
  let filtroEsp = esDoctor ? String(yo.id_especialista) : 'ALL';

  /* ---------- Fechas ---------- */
  const iso = (d) => fmt.iso(d);
  const deIso = (s) => {
    const [a, m, d] = s.split('-').map(Number);
    return new Date(a, m - 1, d);
  };
  const sumarDias = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const lunesDe = (d) => sumarDias(d, -((d.getDay() + 6) % 7));
  const largo = (d) => `${fmt.diaSemana(d)}, ${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`;
  const minutos = (h) => {
    const [a, b] = String(h).split(':').map(Number);
    return a * 60 + b;
  };
  const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const ahora = () => {
    const d = new Date();
    return { fecha: iso(d), min: d.getHours() * 60 + d.getMinutes() };
  };

  /* ---------- Datos derivados ---------- */
  const visiblesEsp = () => especialistas.filter((e) => (filtroEsp === 'ALL' ? e.estado === 'ACTIVO' || citas.some((c) => c.id_especialista === e.id_especialista) : String(e.id_especialista) === filtroEsp));
  const citasFiltradas = () => citas.filter((c) => filtroEsp === 'ALL' || String(c.id_especialista) === filtroEsp);
  const citasDelDia = (fecha) => citasFiltradas().filter((c) => c.fecha_hora.slice(0, 10) === fecha).sort((a, b) => a.fecha_hora.localeCompare(b.fecha_hora));

  /** Franjas de 30 min de un odontólogo en una fecha: [{ hora, cita|null, pasada }] (RN-02). */
  function franjas(e, fecha, excluirCita = 0) {
    const dia = fmt.diaSemana(fecha);
    const { fecha: hoy, min } = ahora();
    const out = [];
    for (const h of e.horarios.filter((x) => x.dia_semana === dia)) {
      for (let m = minutos(h.hora_inicio); m + 30 <= minutos(h.hora_fin); m += 30) {
        const hora = hhmm(m);
        const cita = citas.find((c) => c.id_cita !== excluirCita && c.id_especialista === e.id_especialista && c.estado_cita !== 'CANCELADA' && c.fecha_hora.slice(0, 16) === `${fecha} ${hora}`) ?? null;
        out.push({ hora, fin: hhmm(m + 30), cita, pasada: fecha < hoy || (fecha === hoy && m <= min) });
      }
    }
    return out.sort((a, b) => a.hora.localeCompare(b.hora));
  }

  /* ---------- Piezas de HTML ---------- */
  function tarjeta(c, compacta) {
    const etiqueta = `${fmt.hora(c.fecha_hora)}, ${c.paciente_nombre}, ${c.motivo ?? c.servicio_nombre}, ${c.especialista_nombre}, ${ui.fmt.titulo(c.estado_cita)}`;
    return `<button type="button" data-especialista="${c.id_especialista}" class="cita-card ${CLASE_CARD[c.estado_cita] ?? ''} ${compacta ? 'cita-card--compact' : ''}" aria-label="${esc(etiqueta)}" data-dialog-open="dlg-cita" data-registro="${esc(JSON.stringify(c))}">
      <span class="cita-card__time">${fmt.hora(c.fecha_hora)}</span><span class="cita-card__patient">${esc(c.paciente_nombre)}</span>${
        compacta ? '' : `<span class="cita-card__motive">${esc(c.motivo ?? c.servicio_nombre)}</span><span class="cita-card__doctor">${esc(c.especialista_nombre)}</span>`
      }</button>`;
  }

  function franjaLibre(e, fecha, f) {
    if (f.pasada) {
      return `<button type="button" class="time-slot time-slot--blocked" aria-disabled="true" disabled data-start="${f.hora}"><span class="time-slot__time">${f.hora} – ${f.fin}</span><span class="time-slot__detail">Hora pasada</span></button>`;
    }
    const attrs = puedeAgendar && $('#dlg-agendar') ? `data-action="agendar-franja" data-fecha="${fecha}" data-hora="${f.hora}" data-especialista="${e.id_especialista}"` : 'disabled';
    return `<button type="button" class="time-slot time-slot--available" ${attrs} aria-label="${f.hora} – ${f.fin}, libre${puedeAgendar ? ', agendar aquí' : ''}"><span class="time-slot__time">${f.hora} – ${f.fin}</span><span class="time-slot__detail">Libre</span></button>`;
  }

  /* ---------- Vistas del calendario ---------- */
  function vistaDia() {
    const fecha = iso(cursor);
    const cont = $('.calendario-vista--dia .calendar__day', calendario);
    if (!cont) return;
    const esps = visiblesEsp();
    cont.classList.toggle('calendar__day--multi', esps.length > 1);
    cont.innerHTML = esps
      .map((e) => {
        const fs = franjas(e, fecha);
        // Citas fuera de las franjas (p. ej. canceladas o de un horario que ya cambió): también se ven.
        const extra = citasDelDia(fecha).filter((c) => c.id_especialista === e.id_especialista && !fs.some((f) => f.cita?.id_cita === c.id_cita));
        const cuerpo = fs.length || extra.length
          ? `<div class="calendar__slots">${[...fs.map((f) => ({ hora: f.hora, html: f.cita ? tarjeta(f.cita, false) : franjaLibre(e, fecha, f) })), ...extra.map((c) => ({ hora: fmt.hora(c.fecha_hora), html: tarjeta(c, false) }))]
              .sort((a, b) => a.hora.localeCompare(b.hora))
              .map((x) => x.html)
              .join('')}</div>`
          : `<p class="calendar__empty">${ui.icono('calendar')}No atiende este día.</p>`;
        return `<section class="calendar__column" aria-label="Agenda de ${esc(e.nombre)}">
          <header class="calendar__column-head"><span class="avatar avatar--sm avatar--tone-${e.id_especialista % 6}" title="${esc(e.nombre)}" role="img" aria-label="${esc(e.nombre)}"><span aria-hidden="true">${fmt.iniciales(`${e.nombres} ${e.apellidos}`.replace(/^Dra?\.\s*/, ''))}</span></span>
          <div><p class="calendar__column-name">${esc(e.nombre)}</p><p class="calendar__column-meta">${esc(e.especialidad)}</p></div></header>${cuerpo}</section>`;
      })
      .join('') || '<p class="calendar__empty calendar__empty--block">No hay odontólogos para mostrar.</p>';
  }

  function vistaSemana() {
    const cont = $('.calendar__week', calendario);
    if (!cont) return;
    const lunes = lunesDe(cursor);
    const hoy = iso(new Date());
    cont.innerHTML = Array.from({ length: 7 }, (_, i) => {
      const d = sumarDias(lunes, i);
      const fecha = iso(d);
      const delDia = citasDelDia(fecha);
      const esps = visiblesEsp();
      const atiende = esps.some((e) => e.horarios.some((h) => h.dia_semana === fmt.diaSemana(d)));
      const libres = esps.reduce((n, e) => n + franjas(e, fecha).filter((f) => !f.cita && !f.pasada).length, 0);
      const cuerpo = delDia.map((c) => tarjeta(c, true)).join('') + (atiende ? `<p class="calendar__free">${libres} franja${libres === 1 ? '' : 's'} libre${libres === 1 ? '' : 's'}</p>` : delDia.length ? '' : '<p class="calendar__empty">Sin atención</p>');
      return `<section class="calendar__weekday ${atiende ? '' : 'is-off'} ${fecha === hoy ? 'is-today' : ''}" aria-label="${largo(d)}">
        <div class="calendar__weekday-head" role="button" tabindex="0" data-action="ir-dia" data-fecha="${fecha}" aria-label="Ver el día ${largo(d)}"><span class="calendar__weekday-name">${DIAS_CORTOS[d.getDay()]}</span><span class="calendar__weekday-num">${d.getDate()}</span></div>
        <div class="calendar__weekday-body">${cuerpo}</div></section>`;
    }).join('');
  }

  function vistaMes() {
    const cont = $('.calendar__month', calendario);
    if (!cont) return;
    const primero = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const inicio = lunesDe(primero);
    const hoy = iso(new Date());
    let html = `<div class="calendar__month-row calendar__month-head" aria-hidden="true">${['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map((d) => `<span>${d}</span>`).join('')}</div>`;
    let d = inicio;
    for (let semana = 0; semana < 6; semana++) {
      if (semana > 3 && d.getMonth() !== cursor.getMonth()) break;
      html += '<div class="calendar__month-row">';
      for (let i = 0; i < 7; i++, d = sumarDias(d, 1)) {
        const fecha = iso(d);
        const n = citasDelDia(fecha).filter((c) => c.estado_cita !== 'CANCELADA').length;
        html += `<div><div class="calendar__month-cell ${d.getMonth() !== cursor.getMonth() ? 'is-outside' : ''} ${fecha === hoy ? 'is-today' : ''}" role="button" tabindex="0" data-action="ir-dia" data-fecha="${fecha}" aria-label="${largo(d)}: ${n} cita${n === 1 ? '' : 's'}">
          <span class="calendar__month-num">${d.getDate()}</span>${n ? `<span class="calendar__month-count">${n} cita${n === 1 ? '' : 's'}</span>` : ''}</div></div>`;
      }
      html += '</div>';
    }
    cont.innerHTML = html;
  }

  function vistaLista() {
    const cont = $('.calendar__list', calendario);
    if (!cont) return;
    const mes = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`;
    const delMes = citasFiltradas()
      .filter((c) => c.fecha_hora.startsWith(mes))
      .sort((a, b) => a.fecha_hora.localeCompare(b.fecha_hora));
    const dias = [...new Set(delMes.map((c) => c.fecha_hora.slice(0, 10)))];
    cont.innerHTML = dias.length
      ? dias
          .map((fecha) => {
            const items = delMes.filter((c) => c.fecha_hora.startsWith(fecha));
            return `<section class="calendar__list-day"><h4 class="calendar__list-date">${largo(deIso(fecha))}<span class="calendar__list-count">${items.length}</span></h4>
            <ul class="calendar__list-items" role="list">${items
              .map(
                (c) => `<li><button type="button" class="calendar__list-item" data-dialog-open="dlg-cita" data-registro="${esc(JSON.stringify(c))}"><span class="calendar__list-time">${fmt.hora(c.fecha_hora)}</span><span class="calendar__list-main"><strong>${esc(c.paciente_nombre)}</strong><span>${esc(c.motivo ?? c.servicio_nombre)}</span></span><span class="calendar__list-doctor">${esc(c.especialista_nombre)}</span>${ui.badge(c.estado_cita)}</button></li>`,
              )
              .join('')}</ul></section>`;
          })
          .join('')
      : '<p class="calendar__empty calendar__empty--block">No hay citas este mes.</p>';
  }

  function titulos() {
    const lunes = lunesDe(cursor);
    const domingo = sumarDias(lunes, 6);
    const mes = `${MESES[cursor.getMonth()].replace(/^./, (x) => x.toUpperCase())} de ${cursor.getFullYear()}`;
    const textos = {
      dia: largo(cursor),
      semana: `${lunes.getDate()} de ${MESES_CORTOS[lunes.getMonth()]} – ${domingo.getDate()} de ${MESES_CORTOS[domingo.getMonth()]} de ${domingo.getFullYear()}`,
      mes,
      lista: mes,
    };
    $$('.calendar__title .vista', calendario).forEach((s) => (s.textContent = textos[s.dataset.vista] ?? s.textContent));
  }

  /** Muestra el título y el cuerpo de la vista elegida (Día/Semana/Mes/Lista) y oculta los demás. */
  function sincronizarVistas() {
    const vista = calendario.dataset.view ?? 'semana';
    $$('.vista[data-vista]', calendario).forEach((el) => el.classList.toggle('is-active', el.dataset.vista === vista));
  }

  function pintarCalendario() {
    if (!calendario) return;
    sincronizarVistas();
    titulos();
    vistaDia();
    vistaSemana();
    vistaMes();
    vistaLista();
  }

  /** Botones anterior / hoy / siguiente junto al título. */
  function navegacionCalendario() {
    const navCal = calendario && $('.calendar__nav', calendario);
    if (!navCal || $('[data-action="cal-hoy"]', navCal)) return;
    const grupo = document.createElement('div');
    grupo.className = 'data-table__action-group';
    grupo.innerHTML = `${ui.botonIcono('chevron-left', 'Anterior', 'data-action="cal-mover" data-paso="-1"')}<button type="button" class="btn btn--outline btn--sm" data-action="cal-hoy">Hoy</button>${ui.botonIcono('chevron-right', 'Siguiente', 'data-action="cal-mover" data-paso="1"')}`;
    navCal.prepend(grupo);
    navCal.style.display = 'flex';
    navCal.style.alignItems = 'center';
    navCal.style.gap = '0.75rem';
  }

  function mover(paso) {
    const vista = calendario.dataset.view ?? 'semana';
    if (vista === 'dia') cursor = sumarDias(cursor, paso);
    else if (vista === 'semana') cursor = sumarDias(cursor, 7 * paso);
    else cursor = new Date(cursor.getFullYear(), cursor.getMonth() + paso, 1);
    pintarCalendario();
  }

  function irADia(fecha) {
    cursor = deIso(fecha);
    const tab = $('[data-tab="dia"]', calendario);
    if (tab) window.DC.nav.activateTab(tab);
    pintarCalendario();
  }

  /* ---------- Filtro desde la URL (enlaces de reportes.html) ---------- */
  const q = new URLSearchParams(location.search);
  let filtroUrl = ['desde', 'hasta', 'id_servicio', 'id_especialista', 'estado', 'activas'].some((k) => q.has(k)) ? Object.fromEntries(q) : null;
  const pasaFiltroUrl = (c) => {
    if (!filtroUrl) return true;
    const f = filtroUrl;
    const dia = c.fecha_hora.slice(0, 10);
    return (
      (!f.desde || dia >= f.desde) &&
      (!f.hasta || dia <= f.hasta) &&
      (!f.id_servicio || String(c.id_servicio) === f.id_servicio) &&
      (!f.id_especialista || String(c.id_especialista) === f.id_especialista) &&
      (!f.estado || c.estado_cita === f.estado) &&
      (!f.activas || c.estado_cita !== 'CANCELADA')
    );
  };
  /** Aviso sobre la tabla con el filtro aplicado y un botón para quitarlo. */
  function avisoFiltroUrl() {
    if (!tabla) return;
    let aviso = $('.filtro-url');
    if (!filtroUrl) {
      aviso?.remove();
      return;
    }
    const f = filtroUrl;
    const partes = [];
    if (f.desde || f.hasta) partes.push(`del ${f.desde ? fmt.fecha(f.desde) : 'inicio'} al ${f.hasta ? fmt.fecha(f.hasta) : 'hoy'}`);
    if (f.id_servicio) partes.push(`tratamiento: ${citas.find((c) => String(c.id_servicio) === f.id_servicio)?.servicio_nombre ?? '#' + f.id_servicio}`);
    if (f.id_especialista) partes.push(`odontólogo: ${especialistas.find((e) => String(e.id_especialista) === f.id_especialista)?.nombre ?? '#' + f.id_especialista}`);
    if (f.estado) partes.push(`estado: ${fmt.titulo(f.estado.replace(/_/g, ' '))}`);
    if (f.activas) partes.push('sin canceladas');
    if (!aviso) {
      aviso = document.createElement('div');
      aviso.className = 'detail-alert detail-alert--info filtro-url';
      tabla.closest('.data-table')?.before(aviso);
    }
    aviso.innerHTML = `<span class="detail-alert__icon" aria-hidden="true">${ui.icono('info')}</span><p class="detail-alert__body"><strong>Filtro desde reportes:</strong> ${esc(partes.join(' · '))}. <button type="button" class="btn btn--ghost btn--sm" data-action="quitar-filtro-url">Quitar filtro</button></p>`;
  }
  document.addEventListener('click', (event) => {
    if (!event.target.closest('[data-action="quitar-filtro-url"]')) return;
    filtroUrl = null;
    history.replaceState(null, '', location.pathname + location.hash);
    pintarTabla();
  });

  /* ---------- Tabla (Lista) ---------- */
  function pintarTabla() {
    if (!tabla) return;
    avisoFiltroUrl();
    const lista = citasFiltradas().filter(pasaFiltroUrl).sort((a, b) => b.fecha_hora.localeCompare(a.fecha_hora));
    ui.filas(
      tabla,
      lista,
      (tr, c) => {
        tr.dataset.especialista = c.id_especialista;
        tr.dataset.servicio = c.id_servicio;
        tr.dataset.fecha = c.fecha_hora.slice(0, 10);
        ui.poner(tr, 'Fecha y hora', fmt.fechaHora(c.fecha_hora));
        const tdPac = ui.celda(tr, 'Paciente');
        const link = tdPac && $('a', tdPac);
        if (link) {
          link.href = link.getAttribute('href').replace(/#paciente-\d+/, `#paciente-${c.id_paciente}`);
          link.textContent = c.paciente_nombre;
          link.title = `Abrir la historia clínica de ${c.paciente_nombre}`;
        } else ui.poner(tr, 'Paciente', c.paciente_nombre);
        ui.poner(tr, 'Odontólogo', c.especialista_nombre);
        ui.poner(tr, 'Tratamiento', c.servicio_nombre);
        ui.poner(tr, 'Estado', ui.badge(c.estado_cita), true);
        const acc = $('.data-table__actions', tr);
        const activa = ACTIVAS.includes(c.estado_cita);
        const de = `cita de ${c.paciente_nombre}`;
        acc.innerHTML = `<div class="data-table__action-group">${
          hrefHistoria ? `<a href="${hrefHistoria.replace(/#paciente-\d+/, `#paciente-${c.id_paciente}`)}" class="btn btn--ghost btn--sm btn--icon-only" aria-label="Ver historia clínica: ${esc(de)}" title="Ver historia clínica: ${esc(de)}">${ui.icono('file-text')}</a>` : ''
        }${ui.botonIcono('eye', `Ver detalle: ${de}`, 'data-dialog-open="dlg-cita"')}${
          activa && c.estado_cita === 'PROGRAMADA' && $('#dlg-completar') && (ROL === 'ADMINISTRADOR' || (esDoctor && c.id_especialista === yo.id_especialista)) ? ui.botonIcono('check-circle', `Marcar como completada: ${de}`, 'data-dialog-open="dlg-completar"') : ''
        }${activa && puedeCancelar && $('#dlg-cancelar') ? ui.botonIcono('x', `Cancelar cita: ${de}`, 'data-dialog-open="dlg-cancelar"', 'btn--danger') : ''}</div>`;
      },
      {
        key: (c) => c.id_cita,
        filtro: (c) => c.estado_cita,
        buscar: (c) => fmt.buscar(c.paciente_nombre, c.especialista_nombre, c.servicio_nombre, c.motivo),
      },
    );
  }

  function pintar() {
    pintarCalendario();
    pintarTabla();
  }

  async function cargarCitas() {
    citas = await api.get('/citas', esDoctor ? { id_especialista: yo.id_especialista } : undefined);
    pintar();
  }

  /* ---------- Diálogo de detalle: uno solo (#dlg-cita) ---------- */
  const dialogosCita = $$('dialog[id^="dlg-cita-"]');
  const dlgCita = dialogosCita[0];
  dialogosCita.slice(1).forEach((d) => d.remove());
  if (dlgCita) {
    dlgCita.id = 'dlg-cita';
    $$('[data-dialog-close]', dlgCita).forEach((b) => (b.dataset.dialogClose = 'dlg-cita'));
    dlgCita.addEventListener('dc:abrir', () => {
      const c = dlgCita._registro;
      if (!c) return;
      $('.modal-form__title', dlgCita).textContent = `Cita #${c.id_cita}`;
      const valores = {
        'Fecha y hora': esc(fmt.fechaHora(c.fecha_hora)),
        Paciente: esc(c.paciente_nombre),
        Odontólogo: esc(c.especialista_nombre),
        Tratamiento: esc(c.servicio_nombre),
        Motivo: esc(c.motivo ?? '—'),
        Estado: ui.badge(c.estado_cita),
      };
      $$('.data-list > div', dlgCita).forEach((fila) => {
        const k = $('dt', fila)?.textContent.trim();
        if (k in valores) $('dd', fila).innerHTML = valores[k];
      });
      const activa = ACTIVAS.includes(c.estado_cita);
      const opciones = [
        hrefHistoria && ['ficha', 'Abrir la historia clínica'],
        c.estado_cita === 'PENDIENTE_CONFIRMACION' && puedeConfirmar && ['confirmar', 'Confirmar la cita'],
        c.estado_cita === 'PROGRAMADA' && (ROL === 'ADMINISTRADOR' || (esDoctor && c.id_especialista === yo.id_especialista)) && ['completar', 'Marcar como completada'],
        activa && puedeAgendar && $('#dlg-agendar') && ['reprogramar', 'Reprogramar (cambiar fecha, hora u odontólogo)'],
        activa && puedeCancelar && $('#dlg-cancelar') && ['cancelar', 'Cancelar cita'],
      ].filter(Boolean);
      const select = $('[name="accion"]', dlgCita);
      select.innerHTML = '<option value="" disabled selected>Selecciona una acción…</option>' + opciones.map(([v, t]) => `<option value="${v}">${t}</option>`).join('');
      select.disabled = !opciones.length;
      $('[type="submit"]', dlgCita).disabled = !opciones.length;
    });

    ui.formulario($('form', dlgCita), async ({ accion }) => {
      const c = dlgCita._registro;
      if (accion === 'ficha') {
        location.href = hrefHistoria.replace(/#paciente-\d+/, `#paciente-${c.id_paciente}`);
        return false;
      }
      if (accion === 'confirmar') {
        await api.patch(`/citas/${c.id_cita}/estado`, { estado: 'PROGRAMADA' });
        await cargarCitas();
        dlgCita.close();
        ui.toast('toast-confirmar', `La cita de ${c.paciente_nombre} quedó confirmada (programada).`);
        return false;
      }
      dlgCita.close();
      const destino = { completar: 'dlg-completar', cancelar: 'dlg-cancelar', reprogramar: 'dlg-agendar' }[accion];
      if (accion === 'completar' && !$('#dlg-completar')) {
        await api.patch(`/citas/${c.id_cita}/estado`, { estado: 'COMPLETADA' });
        await cargarCitas();
        ui.toast('toast-completar');
        return false;
      }
      abrirCon(destino, c, accion === 'reprogramar' ? 'reprogramar' : undefined);
      return false;
    });
  }

  /** Abre otro diálogo como si se hubiera pulsado un botón de la fila de esa cita. */
  function abrirCon(idDialogo, registro, modo) {
    const falso = document.createElement('button');
    falso.dataset.dialogOpen = idDialogo;
    if (modo) falso.dataset.dialogMode = modo;
    falso.dataset.registro = JSON.stringify(registro);
    window.DC.nav.openDialog(falso);
  }

  /* ---------- Completar / cancelar ---------- */
  ui.accion($('#dlg-completar [data-toast]'), async ({ registro }) => {
    await api.patch(`/citas/${registro.id_cita}/estado`, { estado: 'COMPLETADA' });
    await cargarCitas();
    return `La cita de ${registro.paciente_nombre} quedó completada.`;
  });
  ui.accion($('#dlg-cancelar [data-toast]'), async ({ registro }) => {
    await api.patch(`/citas/${registro.id_cita}/estado`, { estado: 'CANCELADA' });
    await cargarCitas();
    return `Se canceló la cita de ${registro.paciente_nombre} (${fmt.fechaHora(registro.fecha_hora)}). La franja quedó libre.`;
  });
  for (const id of ['dlg-completar', 'dlg-cancelar']) {
    const d = $(`#${id}`);
    d?.addEventListener('dc:abrir', () => {
      const c = d._registro;
      if (!c) return;
      const msg = $('.dialog__message', d);
      msg.dataset.base ??= msg.textContent.trim();
      msg.innerHTML = `<strong>${esc(c.paciente_nombre)}</strong> · ${esc(fmt.fechaHora(c.fecha_hora))} · ${esc(c.especialista_nombre)}<br>${esc(msg.dataset.base)}`;
    });
  }

  /* ---------- Agendar y reprogramar (mismo formulario) ---------- */
  const dlgAgendar = $('#dlg-agendar');
  const formAgendar = dlgAgendar && $('form[data-form="agendar"]', dlgAgendar);

  async function prepararFormulario() {
    if (!formAgendar) return;
    const [pacientes, servicios] = await Promise.all([api.get('/pacientes'), api.get('/servicios')]);
    ui.opciones(
      $('[name="id_paciente"]', formAgendar),
      pacientes.sort((a, b) => `${a.nombres} ${a.apellidos}`.localeCompare(`${b.nombres} ${b.apellidos}`, 'es')),
      { valor: (p) => p.id_paciente, texto: (p) => `${p.nombres} ${p.apellidos} · ${p.tipo_documento} ${p.numero_documento}` },
    );
    // Radios de tratamiento y odontólogo con los datos reales (se reutiliza la etiqueta del diseño).
    const radios = (name, items, valor, texto) => {
      const fieldset = $(`[name="${name}"]`, formAgendar)?.closest('fieldset');
      if (!fieldset) return;
      const plantilla = $(`label.check`, fieldset).cloneNode(true);
      $$('label.check', fieldset).forEach((l) => l.remove());
      items.forEach((it, i) => {
        const l = plantilla.cloneNode(true);
        const input = $('input', l);
        input.value = String(valor(it));
        input.required = i === 0;
        input.checked = false;
        $('.check__label', l).textContent = texto(it);
        fieldset.append(l);
      });
    };
    radios('id_servicio', servicios.filter((s) => s.estado === 'ACTIVO'), (s) => s.id_servicio, (s) => `${s.nombre_servicio} · ${fmt.dinero(s.precio_base)}`);
    radios('id_especialista', especialistas.filter((e) => e.estado === 'ACTIVO'), (e) => e.id_especialista, (e) => `${e.nombre} · ${e.especialidad}`);
    const fecha = $('[name="fecha"]', formAgendar);
    if (fecha) fecha.min = iso(new Date());
  }

  /** Solo las horas libres del odontólogo elegido en la fecha elegida (RN-02). */
  function actualizarHoras() {
    if (!formAgendar) return;
    const sel = $('[name="hora"]', formAgendar);
    const fecha = $('[name="fecha"]', formAgendar).value;
    const idEsp = Number($('[name="id_especialista"]:checked', formAgendar)?.value);
    const e = especialistas.find((x) => x.id_especialista === idEsp);
    const excluir = dlgAgendar.dataset.modo === 'reprogramar' ? dlgAgendar._registro?.id_cita ?? 0 : 0;
    const previa = sel.value;
    if (!fecha || !e) {
      sel.innerHTML = `<option value="" disabled selected>${!e ? 'Elige primero el odontólogo…' : 'Elige primero la fecha…'}</option>`;
      return;
    }
    const libres = franjas(e, fecha, excluir).filter((f) => !f.cita && !f.pasada);
    sel.innerHTML = libres.length
      ? '<option value="" disabled selected>Seleccione la hora…</option>' + libres.map((f) => `<option value="${f.hora}">${f.hora} – ${f.fin}</option>`).join('')
      : `<option value="" disabled selected>${e.nombre} no tiene franjas libres el ${fmt.diaSemana(fecha).toLowerCase()} ${fmt.fecha(fecha)}</option>`;
    if (libres.some((f) => f.hora === previa)) sel.value = previa;
  }

  if (formAgendar) {
    formAgendar.addEventListener('change', (event) => {
      if (['fecha', 'id_especialista'].includes(event.target.name)) actualizarHoras();
    });

    dlgAgendar.addEventListener('dc:abrir', (event) => {
      const { opener } = event.detail;
      const modo = opener.dataset.dialogMode === 'reprogramar' ? 'reprogramar' : 'nuevo';
      dlgAgendar.dataset.modo = modo;
      formAgendar.reset();
      ui.limpiarErrores(formAgendar);
      const selPac = $('[name="id_paciente"]', formAgendar);
      selPac.disabled = modo === 'reprogramar';
      $('.modal-form__title', dlgAgendar).textContent = modo === 'reprogramar' ? `Reprogramar cita #${dlgAgendar._registro.id_cita}` : 'Agendar cita';
      $('[type="submit"] .btn__label', formAgendar).textContent = modo === 'reprogramar' ? 'Guardar cambios' : 'Agendar cita';
      const c = modo === 'reprogramar' ? dlgAgendar._registro : null;
      const pre = {
        id_paciente: c?.id_paciente ?? '',
        id_servicio: c?.id_servicio ?? '',
        id_especialista: c?.id_especialista ?? opener.dataset.especialista ?? (esDoctor ? yo.id_especialista : ''),
        fecha: c ? c.fecha_hora.slice(0, 10) : opener.dataset.fecha ?? '',
        motivo: c?.motivo ?? '',
      };
      ui.llenar(formAgendar, pre);
      actualizarHoras();
      const hora = c ? fmt.hora(c.fecha_hora) : opener.dataset.hora;
      if (hora) $('[name="hora"]', formAgendar).value = hora;
    });

    ui.formulario(formAgendar, async (datos) => {
      const modo = dlgAgendar.dataset.modo;
      const cuerpo = { id_especialista: datos.id_especialista, id_servicio: datos.id_servicio, fecha: datos.fecha, hora: datos.hora, motivo: datos.motivo };
      if (modo === 'reprogramar') {
        const c = dlgAgendar._registro;
        const r = await api.put(`/citas/${c.id_cita}`, cuerpo);
        await cargarCitas();
        dlgAgendar.close();
        ui.toast('toast-agendada', `La cita de ${r.paciente_nombre} quedó para el ${fmt.fechaHora(r.fecha_hora)} con ${r.especialista_nombre}.`);
        return false;
      }
      const r = await api.post('/citas', { ...cuerpo, id_paciente: datos.id_paciente });
      await cargarCitas();
      cursor = deIso(r.fecha_hora.slice(0, 10));
      pintarCalendario();
      return `Cita #${r.id_cita} agendada: ${r.paciente_nombre}, ${fmt.fechaHora(r.fecha_hora)} con ${r.especialista_nombre}.`;
    });
  }

  /* ---------- Eventos del calendario ---------- */
  document.addEventListener('click', (event) => {
    const t = event.target;
    const mov = t.closest('[data-action="cal-mover"]');
    if (mov) return mover(Number(mov.dataset.paso));
    if (t.closest('[data-action="cal-hoy"]')) {
      cursor = new Date();
      return pintarCalendario();
    }
    const dia = t.closest('[data-action="ir-dia"]');
    if (dia) return irADia(dia.dataset.fecha);
    const franja = t.closest('[data-action="agendar-franja"]');
    if (franja) {
      const falso = document.createElement('button');
      falso.dataset.dialogOpen = 'dlg-agendar';
      Object.assign(falso.dataset, { fecha: franja.dataset.fecha, hora: franja.dataset.hora, especialista: franja.dataset.especialista });
      window.DC.nav.openDialog(falso);
    }
    // Las pestañas Día/Semana/Mes/Lista cambian data-view: se vuelven a dibujar los títulos.
    if (t.closest('[data-tab]') && calendario?.contains(t)) setTimeout(() => (sincronizarVistas(), titulos()));
  });
  document.addEventListener('keydown', (event) => {
    const dia = event.key === 'Enter' && event.target.closest?.('[data-action="ir-dia"]');
    if (dia) irADia(dia.dataset.fecha);
  });

  const selEsp = $('[data-action="filtrar-odontologo"]');
  selEsp?.addEventListener('change', () => {
    filtroEsp = selEsp.value;
    pintar();
  });

  /* ---------- Arranque ---------- */
  ui.iniciar(async () => {
    navegacionCalendario();
    ui.estadoTabla(tabla, 'Cargando citas…');
    especialistas = await api.get('/especialistas');
    if (selEsp) {
      const propios = esDoctor ? especialistas.filter((e) => e.id_especialista === yo.id_especialista) : especialistas;
      selEsp.innerHTML = (esDoctor ? '' : '<option value="ALL">Todos los odontólogos</option>') + propios.map((e) => `<option value="${e.id_especialista}">${esc(e.nombre)}${e.estado === 'ACTIVO' ? '' : ' (inactivo)'}</option>`).join('');
      selEsp.value = filtroEsp;
    }
    try {
      await cargarCitas();
      ui.estadoTabla(tabla);
      // Si llega un filtro desde reportes, se abre directamente la pestaña "Lista" de la página
      if (filtroUrl) {
        const pestaña = $('[data-tab$="-panel-lista"]');
        if (pestaña) window.DC.nav.activateTab(pestaña);
      }
    } catch (err) {
      ui.estadoTabla(tabla, err.message);
      throw err;
    }
    await prepararFormulario();
  });
})();
