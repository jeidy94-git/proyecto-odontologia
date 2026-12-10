/* Agenda de citas: admin/citas.html, asistente/agenda.html y doctor/agenda.html
   GET /api/citas · POST /api/citas · PUT /api/citas/:id (reprogramar) · PATCH /api/citas/:id/estado
   GET /api/especialistas (con horarios: de ahí salen las franjas, RN-02) · GET /api/pacientes · GET /api/servicios

   - Calendario (día / semana / mes / lista) dibujado con las citas reales, con navegación
     anterior / hoy / siguiente y filtro por odontólogo.
   - Tabla "Lista" con búsqueda y filtros por estado.
   - Un solo diálogo de detalle (#dlg-cita) con las acciones que permite el estado y el rol:
     confirmar, completar, reprogramar, cancelar y abrir la historia clínica.
   - Agendar / reprogramar: el select de hora solo ofrece franjas libres dentro del horario.
   - Festivos de Colombia (spec 013): services/festivos.js (Nager.Date). Se marcan en las vistas
     día, semana y mes, y no se ofrecen horas en un festivo. Si Nager.Date falla, se muestra el
     bloque de error maquetado y la agenda sigue sin marcas. */
(() => {
  'use strict';
  const { api, ui, sesion } = window.DC;
  const { $, $$, fmt } = ui;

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
  let festivos = new Map(); // 'AAAA-MM-DD' → nombre local (spec 013)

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

  /* ---------- Festivos (spec 013 · Nager.Date) ---------- */
  const festivoDe = (fecha) => festivos.get(fecha) ?? null;
  const marcaFestivo = (nombre) => ui.rellenar(ui.clonar('tpl-cal-festivo'), { nombre });
  const aniosPedidos = new Set();

  /** Muestra el bloque [data-festivos] indicado ('cargando' | 'error') o ninguno (null). */
  function estadoFestivos(cual) {
    $$('[data-festivos]').forEach((el) => (el.hidden = el.dataset.festivos !== cual));
  }

  /** Años que toca el calendario visible (la vista mes empieza en el lunes anterior al día 1). */
  function aniosVisibles() {
    const primero = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const ultimo = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0);
    return [cursor, lunesDe(cursor), sumarDias(lunesDe(cursor), 6), lunesDe(primero), sumarDias(ultimo, 6)].map((d) => d.getFullYear());
  }

  /** Pide a Nager.Date los años que falten; al llegar, repinta el calendario y las horas. */
  function asegurarFestivos(anios = aniosVisibles()) {
    const servicio = window.DC.festivos;
    const faltan = [...new Set(anios)].filter((a) => !aniosPedidos.has(a));
    if (!servicio || !faltan.length) return Promise.resolve();
    faltan.forEach((a) => aniosPedidos.add(a));
    if (!faltan.every(servicio.enCache)) estadoFestivos('cargando');
    return servicio
      .deAnios(...faltan)
      .then((nuevos) => {
        festivos = new Map([...festivos, ...nuevos]);
        estadoFestivos(null);
        pintarCalendario();
        actualizarHoras();
      })
      .catch(() => {
        faltan.forEach((a) => aniosPedidos.delete(a)); // se reintenta al volver a navegar
        estadoFestivos('error');
      });
  }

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

  /* ---------- Piezas del calendario: se clonan de organisms/citas.html ---------- */
  const plural = (n, palabra) => `${n} ${palabra}${n === 1 ? '' : 's'}`;

  function tarjeta(c, compacta) {
    const boton = ui.clonar('tpl-cita-card');
    if (CLASE_CARD[c.estado_cita]) boton.classList.add(CLASE_CARD[c.estado_cita]);
    if (compacta) {
      boton.classList.add('cita-card--compact');
      $$('.cita-card__motive, .cita-card__doctor', boton).forEach((s) => s.remove());
    } else {
      $('.cita-card__motive', boton).textContent = c.motivo ?? c.servicio_nombre;
      $('.cita-card__doctor', boton).textContent = c.especialista_nombre;
    }
    boton.dataset.especialista = c.id_especialista;
    boton.dataset.registro = JSON.stringify(c);
    boton.setAttribute('aria-label', `${fmt.hora(c.fecha_hora)}, ${c.paciente_nombre}, ${c.motivo ?? c.servicio_nombre}, ${c.especialista_nombre}, ${fmt.titulo(c.estado_cita)}`);
    $('.cita-card__time', boton).textContent = fmt.hora(c.fecha_hora);
    $('.cita-card__patient', boton).textContent = c.paciente_nombre;
    return boton;
  }

  function franjaLibre(e, fecha, f) {
    const boton = ui.clonar('tpl-franja');
    $('.time-slot__time', boton).textContent = `${f.hora} – ${f.fin}`;
    if (f.pasada) {
      boton.classList.add('time-slot--blocked');
      boton.disabled = true;
      boton.setAttribute('aria-disabled', 'true');
      boton.dataset.start = f.hora;
      $('.time-slot__detail', boton).textContent = 'Hora pasada';
      return boton;
    }
    boton.classList.add('time-slot--available');
    if (puedeAgendar && $('#dlg-agendar')) Object.assign(boton.dataset, { action: 'agendar-franja', fecha, hora: f.hora, especialista: e.id_especialista });
    else boton.disabled = true;
    boton.setAttribute('aria-label', `${f.hora} – ${f.fin}, libre${puedeAgendar ? ', agendar aquí' : ''}`);
    $('.time-slot__detail', boton).textContent = 'Libre';
    return boton;
  }

  /** Mensaje del calendario (#tpl-cal-vacio), opcionalmente con ícono o a todo el ancho. */
  function vacio(texto, { icono, bloque = false } = {}) {
    const p = ui.clonar('tpl-cal-vacio');
    if (bloque) p.classList.add('calendar__empty--block');
    if (icono) p.append(ui.icono(icono));
    p.append(texto);
    return p;
  }

  /* ---------- Vistas del calendario ---------- */
  function vistaDia() {
    const fecha = iso(cursor);
    const cont = $('.calendario-vista--dia .calendar__day', calendario);
    if (!cont) return;
    const esps = visiblesEsp();
    const festivo = festivoDe(fecha);
    cont.classList.toggle('calendar__day--multi', esps.length > 1);
    const columnas = esps.map((e) => {
      // En un festivo no se ofrecen franjas libres: solo se ven las citas que ya existieran.
      const fs = festivo ? franjas(e, fecha).filter((f) => f.cita) : franjas(e, fecha);
      // Citas fuera de las franjas (p. ej. canceladas o de un horario que ya cambió): también se ven.
      const extra = citasDelDia(fecha).filter((c) => c.id_especialista === e.id_especialista && !fs.some((f) => f.cita?.id_cita === c.id_cita));
      const col = ui.clonar('tpl-cal-columna');
      col.setAttribute('aria-label', `Agenda de ${e.nombre}`);
      const avatar = $('.avatar', col);
      avatar.classList.add(`avatar--tone-${e.id_especialista % 6}`);
      avatar.title = e.nombre;
      avatar.setAttribute('aria-label', e.nombre);
      $('span', avatar).textContent = fmt.iniciales(`${e.nombres} ${e.apellidos}`.replace(/^Dra?\.\s*/, ''));
      $('.calendar__column-name', col).textContent = e.nombre;
      $('.calendar__column-meta', col).textContent = e.especialidad;
      if (fs.length || extra.length) {
        const slots = ui.clonar('tpl-cal-franjas');
        slots.append(
          ...[...fs.map((f) => ({ hora: f.hora, nodo: f.cita ? tarjeta(f.cita, false) : franjaLibre(e, fecha, f) })), ...extra.map((c) => ({ hora: fmt.hora(c.fecha_hora), nodo: tarjeta(c, false) }))]
            .sort((a, b) => a.hora.localeCompare(b.hora))
            .map((x) => x.nodo),
        );
        col.append(slots);
      } else col.append(vacio('No atiende este día.', { icono: 'calendar' }));
      return col;
    });
    cont.replaceChildren(...(festivo ? [marcaFestivo(festivo)] : []), ...(columnas.length ? columnas : [vacio('No hay odontólogos para mostrar.', { bloque: true })]));
  }

  function vistaSemana() {
    const cont = $('.calendar__week', calendario);
    if (!cont) return;
    const lunes = lunesDe(cursor);
    const hoy = iso(new Date());
    const dias = Array.from({ length: 7 }, (_, i) => {
      const d = sumarDias(lunes, i);
      const fecha = iso(d);
      const delDia = citasDelDia(fecha);
      const esps = visiblesEsp();
      const festivo = festivoDe(fecha);
      const atiende = !festivo && esps.some((e) => e.horarios.some((h) => h.dia_semana === fmt.diaSemana(d)));
      const libres = esps.reduce((n, e) => n + franjas(e, fecha).filter((f) => !f.cita && !f.pasada).length, 0);
      const dia = ui.clonar('tpl-cal-dia-semana');
      dia.classList.toggle('is-off', !atiende);
      dia.classList.toggle('is-festivo', Boolean(festivo));
      dia.classList.toggle('is-today', fecha === hoy);
      dia.setAttribute('aria-label', festivo ? `${largo(d)} · festivo: ${festivo}` : largo(d));
      const cabeza = $('.calendar__weekday-head', dia);
      cabeza.dataset.fecha = fecha;
      cabeza.setAttribute('aria-label', `Ver el día ${largo(d)}`);
      $('.calendar__weekday-name', dia).textContent = DIAS_CORTOS[d.getDay()];
      $('.calendar__weekday-num', dia).textContent = String(d.getDate());
      const cuerpo = $('.calendar__weekday-body', dia);
      if (festivo) cuerpo.append(marcaFestivo(festivo));
      cuerpo.append(...delDia.map((c) => tarjeta(c, true)));
      if (atiende) {
        const p = ui.clonar('tpl-cal-libres');
        p.textContent = `${plural(libres, 'franja')} libre${libres === 1 ? '' : 's'}`;
        cuerpo.append(p);
      } else if (!delDia.length && !festivo) cuerpo.append(vacio('Sin atención'));
      return dia;
    });
    cont.replaceChildren(...dias);
  }

  function vistaMes() {
    const cont = $('.calendar__month', calendario);
    if (!cont) return;
    const primero = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const hoy = iso(new Date());
    const filas = [ui.clonar('tpl-cal-mes-cabecera')];
    let d = lunesDe(primero);
    for (let semana = 0; semana < 6; semana++) {
      if (semana > 3 && d.getMonth() !== cursor.getMonth()) break;
      const fila = ui.clonar('tpl-cal-mes-fila');
      for (let i = 0; i < 7; i++, d = sumarDias(d, 1)) {
        const fecha = iso(d);
        const n = citasDelDia(fecha).filter((c) => c.estado_cita !== 'CANCELADA').length;
        const envoltura = ui.clonar('tpl-cal-mes-celda');
        const celda = $('.calendar__month-cell', envoltura);
        celda.classList.toggle('is-outside', d.getMonth() !== cursor.getMonth());
        celda.classList.toggle('is-today', fecha === hoy);
        const festivo = festivoDe(fecha);
        celda.classList.toggle('is-festivo', Boolean(festivo));
        celda.dataset.fecha = fecha;
        celda.setAttribute('aria-label', `${largo(d)}${festivo ? ` · festivo: ${festivo}` : ''}: ${plural(n, 'cita')}`);
        $('.calendar__month-num', celda).textContent = String(d.getDate());
        const cuenta = $('.calendar__month-count', celda);
        if (n) cuenta.textContent = plural(n, 'cita');
        else cuenta.remove();
        if (festivo) celda.append(marcaFestivo(festivo));
        fila.append(envoltura);
      }
      filas.push(fila);
    }
    cont.replaceChildren(...filas);
  }

  function vistaLista() {
    const cont = $('.calendar__list', calendario);
    if (!cont) return;
    const mes = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`;
    const delMes = citasFiltradas()
      .filter((c) => c.fecha_hora.startsWith(mes))
      .sort((a, b) => a.fecha_hora.localeCompare(b.fecha_hora));
    const dias = [...new Set(delMes.map((c) => c.fecha_hora.slice(0, 10)))];
    if (!dias.length) return cont.replaceChildren(vacio('No hay citas este mes.', { bloque: true }));
    cont.replaceChildren(
      ...dias.map((fecha) => {
        const items = delMes.filter((c) => c.fecha_hora.startsWith(fecha));
        const seccion = ui.rellenar(ui.clonar('tpl-cal-lista-dia'), { fecha: largo(deIso(fecha)), total: String(items.length) });
        $('.calendar__list-items', seccion).append(
          ...items.map((c) => {
            const li = ui.rellenar(ui.clonar('tpl-cal-lista-item'), { hora: fmt.hora(c.fecha_hora), paciente: c.paciente_nombre, motivo: c.motivo ?? c.servicio_nombre, odontologo: c.especialista_nombre });
            const boton = $('.calendar__list-item', li);
            boton.dataset.registro = JSON.stringify(c);
            boton.append(ui.badge(c.estado_cita));
            return li;
          }),
        );
        return seccion;
      }),
    );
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
    asegurarFestivos();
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
    navCal.prepend(ui.clonar('tpl-cal-navegacion'));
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
      aviso = ui.clonar('tpl-aviso-filtro');
      tabla.closest('.data-table')?.before(aviso);
    }
    ui.rellenar(aviso, { filtro: partes.join(' · ') });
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
        ui.poner(tr, 'Estado', ui.badge(c.estado_cita));
        const activa = ACTIVAS.includes(c.estado_cita);
        const de = `cita de ${c.paciente_nombre}`;
        $('.data-table__actions', tr).replaceChildren(
          ui.grupoAcciones(
            hrefHistoria && ui.enlaceIcono('file-text', `Ver historia clínica: ${de}`, hrefHistoria.replace(/#paciente-\d+/, `#paciente-${c.id_paciente}`)),
            ui.botonIcono('eye', `Ver detalle: ${de}`, { dialogOpen: 'dlg-cita' }),
            activa && c.estado_cita === 'PROGRAMADA' && $('#dlg-completar') && (ROL === 'ADMINISTRADOR' || (esDoctor && c.id_especialista === yo.id_especialista)) && ui.botonIcono('check-circle', `Marcar como completada: ${de}`, { dialogOpen: 'dlg-completar' }),
            activa && puedeCancelar && $('#dlg-cancelar') && ui.botonIcono('x', `Cancelar cita: ${de}`, { dialogOpen: 'dlg-cancelar' }, 'btn--danger'),
          ),
        );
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
      ui.datosLista(dlgCita, {
        'Fecha y hora': fmt.fechaHora(c.fecha_hora),
        Paciente: c.paciente_nombre,
        Odontólogo: c.especialista_nombre,
        Tratamiento: c.servicio_nombre,
        Motivo: c.motivo ?? '—',
        Estado: ui.badge(c.estado_cita),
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
      select.replaceChildren(ui.opcion('Selecciona una acción…', '', { disabled: true, selected: true }), ...opciones.map(([v, t]) => ui.opcion(t, v)));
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
    ui.abrirDialogo(idDialogo, { dialogMode: modo, registro });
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
      msg.replaceChildren(ui.rellenar(ui.clonar('tpl-mensaje-cita'), { paciente: c.paciente_nombre, fecha: fmt.fechaHora(c.fecha_hora), odontologo: c.especialista_nombre, base: msg.dataset.base }));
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
    const aviso = $('[data-festivo-aviso]', formAgendar);
    const inFecha = $('[name="fecha"]', formAgendar);
    const festivo = fecha && festivoDe(fecha);
    if (aviso) {
      aviso.hidden = !festivo;
      aviso.textContent = festivo ? `El ${fmt.fecha(fecha)} es festivo (${festivo}); elige otro día.` : '';
    }
    inFecha.setCustomValidity(festivo ? 'Es un día festivo: elige otro día.' : '');
    sel.disabled = Boolean(festivo);
    if (festivo) {
      ui.mensajeSelect(sel, 'No se atiende en festivos');
      return;
    }
    if (fecha) asegurarFestivos([Number(fecha.slice(0, 4))]);
    if (!fecha || !e) {
      ui.mensajeSelect(sel, !e ? 'Elige primero el odontólogo…' : 'Elige primero la fecha…');
      return;
    }
    const libres = franjas(e, fecha, excluir).filter((f) => !f.cita && !f.pasada);
    if (libres.length) sel.replaceChildren(ui.opcion('Seleccione la hora…', '', { disabled: true, selected: true }), ...libres.map((f) => ui.opcion(`${f.hora} – ${f.fin}`, f.hora)));
    else ui.mensajeSelect(sel, `${e.nombre} no tiene franjas libres el ${fmt.diaSemana(fecha).toLowerCase()} ${fmt.fecha(fecha)}`);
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
    if (franja) ui.abrirDialogo('dlg-agendar', { fecha: franja.dataset.fecha, hora: franja.dataset.hora, especialista: franja.dataset.especialista });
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
      selEsp.replaceChildren(...(esDoctor ? [] : [ui.opcion('Todos los odontólogos', 'ALL')]), ...propios.map((e) => ui.opcion(`${e.nombre}${e.estado === 'ACTIVO' ? '' : ' (inactivo)'}`, e.id_especialista)));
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
  }, ['citas']);
})();
