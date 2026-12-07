/* paciente/agendar.html — el paciente solicita (o reprograma) una cita.
   GET /api/tratamientos · GET /api/especialistas (con horarios) · GET /api/citas/ocupacion
   POST /api/citas → queda PENDIENTE_CONFIRMACION hasta que recepción la confirme.
   agendar.html?cita=N → reprograma la cita N con PUT /api/citas/N (vuelve a quedar por confirmar).
   Las horas que se ofrecen son las del horario del odontólogo ese día menos las ocupadas; aun así,
   la regla RN-02 la vuelve a revisar el backend dentro de una transacción. */
(() => {
  'use strict';
  const { api, ui, RAIZ } = window.DC;
  const { $, $$, fmt, esc } = ui;
  const form = $('form[data-form="agendar"]');
  if (!form) return;
  const selHora = form.elements.hora;
  const inFecha = form.elements.fecha;
  const idReprogramar = Number(new URLSearchParams(location.search).get('cita')) || null;
  let especialistas = [];
  let citaActual = null;

  const hoyIso = () => fmt.iso(new Date());
  const minutos = (h) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
  const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const valorRadio = (nombre) => $(`[name="${nombre}"]:checked`, form)?.value ?? '';

  function radios(fieldset, nombre, items, { valor, texto, extra = () => '' }) {
    $$('label.check', fieldset).forEach((l) => l.remove());
    fieldset.insertAdjacentHTML(
      'beforeend',
      items
        .map(
          (x, i) =>
            `<label class="check check--radio"><input type="radio" class="check__input" name="${nombre}" value="${valor(x)}"${i === 0 ? ' required' : ''} ${extra(x)} /><span class="check__box" aria-hidden="true"></span><span class="check__label">${esc(texto(x))}</span></label>`,
        )
        .join(''),
    );
  }

  /** Horas libres del odontólogo elegido en la fecha elegida (franjas de 30 min). */
  async function pintarHoras() {
    const fecha = inFecha.value;
    const esp = especialistas.find((e) => String(e.id_especialista) === valorRadio('id_especialista'));
    const opcion = (texto) => `<option value="" disabled selected>${esc(texto)}</option>`;
    if (!fecha || !esp) {
      selHora.innerHTML = opcion('Elige primero la fecha y el odontólogo…');
      return;
    }
    const dia = fmt.diaSemana(new Date(`${fecha}T00:00:00`));
    const rangos = esp.horarios.filter((h) => h.dia_semana === dia);
    if (!rangos.length) {
      selHora.innerHTML = opcion(`${esp.nombre} no atiende los ${dia.toLowerCase()}`);
      return;
    }
    selHora.innerHTML = opcion('Buscando horas libres…');
    let ocupadas = [];
    try {
      ocupadas = await api.get('/citas/ocupacion', { desde: fecha, hasta: fecha });
    } catch (err) {
      selHora.innerHTML = opcion(err.message);
      return;
    }
    const tomadas = new Set(
      ocupadas
        .filter((o) => o.id_especialista === esp.id_especialista && !(citaActual && citaActual.fecha_hora.slice(0, 16) === String(o.fecha_hora).slice(0, 16) && citaActual.id_especialista === o.id_especialista))
        .map((o) => String(o.fecha_hora).slice(11, 16)),
    );
    const ahora = new Date();
    const minAhora = fecha === hoyIso() ? ahora.getHours() * 60 + ahora.getMinutes() : -1;
    const libres = [];
    for (const r of rangos) for (let m = minutos(r.hora_inicio); m + 30 <= minutos(r.hora_fin); m += 30) if (m > minAhora && !tomadas.has(hhmm(m))) libres.push(hhmm(m));
    libres.sort();
    selHora.innerHTML = libres.length
      ? `<option value="" disabled selected>Seleccione la hora…</option>${libres.map((h) => `<option value="${h}">${h}</option>`).join('')}`
      : opcion(`${esp.nombre} no tiene horas libres ese día`);
  }

  form.addEventListener('change', (event) => {
    if (event.target === inFecha || event.target.name === 'id_especialista') pintarHoras();
  });

  ui.formulario(form, async (datos) => {
    const cuerpo = { id_especialista: Number(datos.id_especialista), id_servicio: Number(datos.id_servicio), fecha: datos.fecha, hora: datos.hora, motivo: datos.motivo || undefined };
    if (idReprogramar) {
      const c = await api.put(`/citas/${idReprogramar}`, cuerpo);
      setTimeout(() => location.assign(`${RAIZ}pages/paciente/mis-citas.html`), 1800);
      return `Tu cita quedó para el ${fmt.fechaHora(c.fecha_hora)} y está pendiente de que recepción la confirme.`;
    }
    const c = await api.post('/citas', cuerpo);
    form.reset();
    selHora.innerHTML = '<option value="" disabled selected>Elige primero la fecha y el odontólogo…</option>';
    return `Solicitud enviada: ${c.servicio_nombre} con ${c.especialista_nombre} el ${fmt.fechaHora(c.fecha_hora)}. Recepción te confirmará la cita.`;
  });

  ui.iniciar(async () => {
    inFecha.min = hoyIso();
    const [servicios, esps] = await Promise.all([api.get('/tratamientos', undefined, { publica: true }), api.get('/especialistas')]);
    especialistas = esps.filter((e) => e.estado === 'ACTIVO' && e.horarios.length);
    const [fsServ, fsEsp] = $$('fieldset.agendar__opciones', form);
    radios(fsServ, 'id_servicio', servicios.filter((s) => s.estado === 'ACTIVO'), {
      valor: (s) => s.id_servicio,
      texto: (s) => `${s.nombre_servicio} · ${fmt.dinero(s.precio_base)}`.replace(/ /g, ' '),
      extra: (s) => `data-nombre="${esc(s.nombre_servicio)}"`,
    });
    radios(fsEsp, 'id_especialista', especialistas, { valor: (e) => e.id_especialista, texto: (e) => `${e.nombre} · ${e.especialidad}` });
    selHora.innerHTML = '<option value="" disabled selected>Elige primero la fecha y el odontólogo…</option>';

    if (idReprogramar) {
      citaActual = await api.get(`/citas/${idReprogramar}`);
      const titulo = $('.page-header__title');
      if (titulo) titulo.textContent = 'Reprogramar cita';
      const tarjeta = $('.card__title', form.closest('.card') ?? document);
      if (tarjeta) tarjeta.textContent = `Reprogramar: ${citaActual.servicio_nombre} del ${fmt.fechaHora(citaActual.fecha_hora)}`;
      $('[type="submit"] .btn__label', form).textContent = 'Reprogramar cita';
      inFecha.value = citaActual.fecha_hora.slice(0, 10) >= hoyIso() ? citaActual.fecha_hora.slice(0, 10) : hoyIso();
      const marcar = (n, v) => {
        const r = $(`[name="${n}"][value="${v}"]`, form);
        if (r) r.checked = true;
      };
      marcar('id_servicio', citaActual.id_servicio);
      marcar('id_especialista', citaActual.id_especialista);
      if (form.elements.motivo) form.elements.motivo.value = citaActual.motivo ?? '';
      await pintarHoras();
    }
  });
})();
