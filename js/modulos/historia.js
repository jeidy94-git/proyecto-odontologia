/* historia.html (admin y doctor) y mi-historia.html (paciente) — ficha clínica del paciente.
   GET /api/pacientes/:id · GET /api/historias/:id (con consultas) · GET /api/odontograma/:id
   GET /api/citas?id_paciente= · PUT /api/historias/:id · POST /api/historias/:id/consultas
   POST /api/odontograma/:id · DELETE /api/odontograma/hallazgos/:id · PATCH /api/citas/:id/estado

   El HTML traía una ficha estática por paciente (#paciente-N). Se deja UNA como plantilla y se llena
   con el paciente de la URL (historia.html#paciente-N o ?id=N); el paciente ve siempre la suya.
   Escribir lo decide el backend (RN-01); aquí solo se ocultan los controles a quien no puede. */
(() => {
  'use strict';
  const { api, ui, sesion } = window.DC;
  const { $, $$, fmt, esc } = ui;
  const yo = sesion.usuario() ?? {};
  const esPaciente = yo.rol === 'PACIENTE';

  const ESTADOS_HALLAZGO = { PENDIENTE: 'Pendiente', EN_PROCESO: 'En proceso', EN_OBSERVACION: 'En observación', REALIZADO: 'Realizado', REEMPLAZO_REQUERIDO: 'Reemplazo requerido' };
  const POR_TRATAR = ['PENDIENTE', 'EN_PROCESO', 'REEMPLAZO_REQUERIDO'];

  /* ---- Una sola ficha como plantilla ---- */
  const fichas = $$('.ficha[data-paciente]:not([data-paciente=""])');
  // Se prefiere la ficha más completa: con formulario de consulta, filas de citas y consultas escritas.
  const puntaje = (f) => ($('[data-dialog-open*="dlg-consulta"]', f) ? 4 : 0) + ($('tbody tr[data-key]', f) ? 2 : 0) + ($('.timeline__item', f) ? 1 : 0) + ($('.odontogram__findings li', f) ? 1 : 0);
  const ficha = [...fichas].sort((a, b) => puntaje(b) - puntaje(a))[0];
  const vacia = $('.ficha[data-paciente=""]');
  if (!ficha) return;
  const prefijo = `p${ficha.dataset.paciente}-`;
  fichas.forEach((f) => f !== ficha && f.remove());
  // Diálogos propios de las otras fichas (pN-dlg-…): fuera
  $$('dialog[id]').forEach((d) => /^p\d+-/.test(d.id) && !d.id.startsWith(prefijo) && d.remove());
  ficha.classList.remove('is-active');

  const panel = (nombre) => $(`[id$="-panel-${nombre}"]`, ficha);
  const contador = (nombre, n) => {
    const c = $(`[id$="-tab-${nombre}"] .tabs__count`, ficha);
    if (c) c.textContent = String(n);
  };

  const dlgHistoria = $$('dialog[id]').find((d) => d.id.startsWith(prefijo) && $('form[data-form="historia"]', d));
  const dlgConsulta = $$('dialog[id]').find((d) => d.id.startsWith(prefijo) && $('form[data-form="consulta"]', d));
  const formHallazgo = $('form[data-form="hallazgo"]', ficha);
  const editor = $('.odontogram__editor', ficha);

  // Fila plantilla de la tabla de citas (si la ficha elegida no tenía, se crea una)
  const tablaCitas = $('table', panel('citas') ?? ficha);
  if (tablaCitas && !$('tbody tr[data-key]', tablaCitas)) {
    $('tbody', tablaCitas).insertAdjacentHTML(
      'afterbegin',
      '<tr data-key="0"><td data-label="Fecha y hora"></td><td data-label="Odontólogo"></td><td data-label="Tratamiento"></td><td data-label="Estado"></td><td class="is-right data-table__actions"></td></tr>',
    );
  }

  /* ---- Estado de la pantalla ---- */
  let idPaciente = null;
  let paciente = null;
  let historia = null;
  let hallazgos = [];
  let citas = [];
  let puedeEditar = false;
  let seleccion = null; // { fdi, cara }

  function idDeLaUrl() {
    if (esPaciente) return yo.id_paciente ?? null;
    const m = location.hash.match(/paciente-(\d+)/) ?? location.search.match(/[?&]id=(\d+)/);
    return m ? Number(m[1]) : null;
  }

  function mostrarVacia(mensaje) {
    ficha.classList.remove('is-active');
    if (vacia) {
      vacia.style.display = 'block';
      if (mensaje) $('.detail-alert p', vacia).textContent = mensaje;
    }
  }

  function edad(fecha) {
    if (!fecha) return '—';
    const n = new Date(`${String(fecha).slice(0, 10)}T00:00:00`);
    const hoy = new Date();
    let anios = hoy.getFullYear() - n.getFullYear();
    if (hoy.getMonth() < n.getMonth() || (hoy.getMonth() === n.getMonth() && hoy.getDate() < n.getDate())) anios -= 1;
    return `${anios} años`;
  }

  const textoONada = (t) => (t && String(t).trim() ? esc(t) : '—');

  /* ---- Encabezado, alertas y datos ---- */
  function pintarEncabezado() {
    const nombre = `${paciente.nombres} ${paciente.apellidos}`;
    document.title = document.title.replace(/^[^·|–-]*/, `${nombre} `);
    const miga = $('.breadcrumbs__current', ficha);
    if (miga && !esPaciente) miga.textContent = nombre;
    const avatar = $('.detail__identity .avatar', ficha);
    if (avatar) {
      avatar.className = avatar.className.replace(/avatar--tone-\d+/, `avatar--tone-${paciente.id_paciente % 6}`);
      avatar.title = nombre;
      avatar.setAttribute('aria-label', nombre);
      $('span', avatar).textContent = fmt.iniciales(nombre);
    }
    $('.detail__title', ficha).textContent = nombre;
    const badges = $('.detail__badges', ficha);
    if (badges) badges.innerHTML = '';
    $('.detail__subtitle', ficha).textContent = `Paciente desde ${fmt.fecha(paciente.fecha_registro)} · Historia clínica #${historia.id_historia}`;
    const meta = {
      Documento: `${paciente.tipo_documento} ${paciente.numero_documento}`,
      Edad: edad(paciente.fecha_nacimiento),
      Teléfono: paciente.telefono ?? '—',
      Correo: paciente.email ?? '—',
    };
    $$('.detail__meta-item', ficha).forEach((item) => {
      const k = $('dt', item)?.textContent.trim();
      if (k in meta) $('dd', item).textContent = meta[k];
    });

    // Resumen (tarjetas de la derecha del encabezado)
    const ahora = new Date();
    const fechaDe = (c) => new Date(String(c.fecha_hora).replace(' ', 'T'));
    const proxima = citas.filter((c) => ['PROGRAMADA', 'PENDIENTE_CONFIRMACION'].includes(c.estado_cita) && fechaDe(c) >= ahora).sort((a, b) => fechaDe(a) - fechaDe(b))[0];
    const completadas = citas.filter((c) => c.estado_cita === 'COMPLETADA').sort((a, b) => fechaDe(b) - fechaDe(a));
    const porTratar = hallazgos.filter((h) => POR_TRATAR.includes(h.estado_tratamiento)).length;
    const stats = {
      'Próxima cita': proxima ? esc(fmt.fechaHora(proxima.fecha_hora)) : 'Sin citas',
      'Última visita': completadas[0] ? esc(fmt.fecha(completadas[0].fecha_hora)) : '—',
      'Citas completadas': String(completadas.length),
      'Hallazgos por tratar': `${porTratar}<span class="detail__stat-hint">${hallazgos.length} registrados en el odontograma</span>`,
    };
    $$('.detail__stat', ficha).forEach((s) => {
      const k = $('.detail__stat-label', s)?.textContent.trim();
      if (k in stats) $('.detail__stat-value', s).innerHTML = stats[k];
    });

    // Alertas: alergias y, para el odontólogo no asignado, "solo lectura" (RN-01)
    const alertas = $('.detail__alerts', ficha);
    if (alertas) {
      const html = [];
      const alergias = String(historia.alergias ?? '').trim();
      if (alergias && !/^(ningun|no refiere|niega|sin alergia)/i.test(alergias)) {
        html.push(`<div class="detail-alert detail-alert--danger" role="alert"><span class="detail-alert__icon" aria-hidden="true">${ui.icono('alert-triangle')}</span><p class="detail-alert__body"><strong>Alergias:</strong> ${esc(alergias)}</p></div>`);
      }
      if (!esPaciente && !puedeEditar) {
        const motivo = yo.rol === 'ESPECIALISTA' ? 'No tienes citas con este paciente, así que no puedes editar su historia (RN-01).' : 'Tu rol puede consultar la historia, pero no editarla.';
        html.push(`<div class="detail-alert detail-alert--info"><span class="detail-alert__icon" aria-hidden="true">${ui.icono('info')}</span><p class="detail-alert__body"><strong>Solo lectura.</strong> ${motivo}</p></div>`);
      }
      alertas.innerHTML = html.join('');
      alertas.hidden = html.length === 0;
    }

    // Pestaña "Datos personales"
    const datos = panel('datos');
    if (datos) {
      ui.datosLista(datos, {
        Nombres: esc(paciente.nombres),
        Apellidos: esc(paciente.apellidos),
        Documento: esc(`${paciente.tipo_documento} ${paciente.numero_documento}`),
        'Fecha de nacimiento': paciente.fecha_nacimiento ? esc(fmt.fechaLarga(paciente.fecha_nacimiento)) : '—',
        Género: paciente.genero ? esc(fmt.titulo(paciente.genero)) : '—',
        Teléfono: textoONada(paciente.telefono),
        'Correo electrónico': textoONada(paciente.email),
        Departamento: textoONada(paciente.departamento),
        Municipio: paciente.municipio ? esc(`${paciente.municipio}${paciente.departamento ? `, ${paciente.departamento}` : ''}`) : '—',
        Dirección: textoONada(paciente.direccion),
        'EPS / aseguradora': textoONada(paciente.eps_aseguradora),
      });
    }

    // Tarjeta "Historia clínica" (columna lateral)
    const tarjeta = $$('.detail__aside .card', ficha).find((c) => /Historia clínica/.test($('.card__title', c)?.textContent ?? ''));
    if (tarjeta) {
      ui.datosLista(tarjeta, {
        'Antecedentes médicos': textoONada(historia.antecedentes_medicos),
        Alergias: textoONada(historia.alergias),
        Observaciones: textoONada(historia.observaciones),
        Apertura: esc(fmt.fecha(historia.fecha_apertura)),
      });
      const editar = dlgHistoria && $(`[data-dialog-open="${dlgHistoria.id}"]`, tarjeta);
      if (editar) editar.hidden = !puedeEditar;
    }
  }

  /* ---- Odontograma ---- */
  const hallazgoEn = (fdi, cara) => hallazgos.find((h) => h.id_diente === fdi && h.cara_diente === cara);

  function pintarOdontograma() {
    $$('.tooth', ficha).forEach((t) => t.classList.toggle('tooth--readonly', !puedeEditar));
    $$('.tooth__face', ficha).forEach((f) => {
      f.removeAttribute('data-estado');
      f.classList.remove('is-selected');
      f.removeAttribute('tabindex');
    });
    for (const h of hallazgos) {
      const cara = $(`.tooth[data-fdi="${h.id_diente}"] .tooth__face[data-face="${h.cara_diente}"]`, ficha);
      if (cara) cara.dataset.estado = h.estado_tratamiento;
    }
    if (puedeEditar) $$('.tooth__face', ficha).forEach((f) => (f.tabIndex = 0));
    if (seleccion) $(`.tooth[data-fdi="${seleccion.fdi}"] .tooth__face[data-face="${seleccion.cara}"]`, ficha)?.classList.add('is-selected');

    // Conteo por estado
    $$('.odontogram__summary .odontogram__count', ficha).forEach((c) => {
      const estado = $('.tooth-legend__swatch', c)?.dataset.estado;
      const strong = $('strong', c);
      if (estado && strong) strong.textContent = String(hallazgos.filter((h) => h.estado_tratamiento === estado).length);
    });

    // Lista de hallazgos
    const titulo = $('.odontogram__all-title', ficha);
    if (titulo) titulo.textContent = `Hallazgos registrados (${hallazgos.length})`;
    let lista = $('.odontogram__findings', ficha);
    if (!lista && $('.odontogram__all', ficha)) {
      lista = document.createElement('ul');
      lista.className = 'odontogram__findings';
      lista.setAttribute('role', 'list');
      $('.odontogram__all', ficha).append(lista);
    }
    if (lista) {
      $('.odontogram__all', ficha)?.querySelectorAll('.item-list__empty').forEach((p) => p.remove());
      const orden = [...hallazgos].sort((a, b) => a.id_diente - b.id_diente || a.cara_diente.localeCompare(b.cara_diente));
      lista.innerHTML = orden.length
        ? orden
            .map(
              (h) => `<li><div class="odontogram__finding"${puedeEditar ? ` tabindex="0" role="button" data-action="ver-hallazgo" data-fdi="${h.id_diente}" data-cara="${h.cara_diente}"` : ''}>
            <span class="odontogram__finding-swatch" data-estado="${h.estado_tratamiento}" aria-hidden="true"></span><span class="odontogram__finding-body"><strong>${h.id_diente} · ${esc(fmt.titulo(h.cara_diente))}</strong><span>${esc(h.diagnostico)}</span><span class="odontogram__finding-meta">${ESTADOS_HALLAZGO[h.estado_tratamiento] ?? h.estado_tratamiento} · ${esc(fmt.fecha(h.fecha_registro))}</span></span></div></li>`,
            )
            .join('')
        : '<li><p class="item-list__empty">Sin hallazgos registrados.</p></li>';
    }
    contador('odontograma', hallazgos.length);
    const hint = $('.odontogram__hint', ficha);
    if (hint) hint.hidden = !puedeEditar;
  }

  function seleccionar(fdi, cara) {
    if (!puedeEditar || !editor || !formHallazgo) return;
    seleccion = { fdi, cara };
    $$('.tooth__face.is-selected', ficha).forEach((f) => f.classList.remove('is-selected'));
    $(`.tooth[data-fdi="${fdi}"] .tooth__face[data-face="${cara}"]`, ficha)?.classList.add('is-selected');
    editor.classList.remove('is-oculta');
    const existente = hallazgoEn(fdi, cara);
    $('.odontogram__selected-name', editor).textContent = `Pieza ${fdi}`;
    $('.odontogram__selected-face', editor).textContent = `Cara ${fmt.titulo(cara).toLowerCase()}${existente ? ' · ya tiene un hallazgo (se reemplaza)' : ''}`;
    ui.limpiarErrores(formHallazgo);
    formHallazgo.elements.id_diente.value = String(fdi);
    formHallazgo.elements.cara_diente.value = cara;
    formHallazgo.elements.estado_tratamiento.value = existente?.estado_tratamiento ?? '';
    formHallazgo.elements.diagnostico.value = existente?.diagnostico ?? '';
    // Botón "Quitar hallazgo" solo si esa cara ya tiene uno
    let quitar = $('[data-action="quitar-hallazgo"]', formHallazgo);
    if (!quitar) {
      $('.odontogram__form-actions', formHallazgo).insertAdjacentHTML(
        'beforeend',
        '<button type="button" class="btn btn--outline btn--sm" data-api data-action="quitar-hallazgo"><span class="btn__label">Quitar hallazgo</span></button>',
      );
      quitar = $('[data-action="quitar-hallazgo"]', formHallazgo);
    }
    quitar.hidden = !existente;
    quitar.dataset.id = existente?.id_odontograma ?? '';
    formHallazgo.elements.estado_tratamiento.focus();
  }

  ficha.addEventListener('click', async (event) => {
    const cara = event.target.closest('.tooth__face');
    if (cara && ficha.contains(cara)) {
      seleccionar(Number(cara.closest('.tooth').dataset.fdi), cara.dataset.face);
      return;
    }
    const item = event.target.closest('[data-action="ver-hallazgo"]');
    if (item) {
      seleccionar(Number(item.dataset.fdi), item.dataset.cara);
      return;
    }
    const quitar = event.target.closest('[data-action="quitar-hallazgo"]');
    if (quitar?.dataset.id) {
      await ui.ocupado(quitar, async () => {
        try {
          await api.del(`/odontograma/hallazgos/${quitar.dataset.id}`);
          hallazgos = await api.get(`/odontograma/${idPaciente}`);
          seleccionar(seleccion.fdi, seleccion.cara);
          pintarOdontograma();
          pintarEncabezado();
          ui.toast('toast-hallazgo', `Se quitó el hallazgo de la pieza ${seleccion.fdi} (${fmt.titulo(seleccion.cara).toLowerCase()}).`);
        } catch (err) {
          ui.errores(formHallazgo, err);
        }
      });
    }
  });
  ficha.addEventListener('keydown', (event) => {
    if ((event.key === 'Enter' || event.key === ' ') && event.target.matches('.tooth__face, [data-action="ver-hallazgo"]')) {
      event.preventDefault();
      event.target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    }
  });

  ui.formulario(formHallazgo, async (datos) => {
    const existia = Boolean(hallazgoEn(Number(datos.id_diente), datos.cara_diente)); // el backend reemplaza el de esa cara
    const r = await api.post(`/odontograma/${idPaciente}`, {
      id_diente: Number(datos.id_diente),
      cara_diente: datos.cara_diente,
      estado_tratamiento: datos.estado_tratamiento,
      diagnostico: datos.diagnostico,
    });
    hallazgos = await api.get(`/odontograma/${idPaciente}`);
    pintarOdontograma();
    pintarEncabezado();
    seleccionar(seleccion.fdi, seleccion.cara);
    const h = r.hallazgo ?? r;
    ui.toast('toast-hallazgo', `Hallazgo ${existia ? 'actualizado' : 'registrado'}: pieza ${h.id_diente} · ${fmt.titulo(h.cara_diente).toLowerCase()} (${ESTADOS_HALLAZGO[h.estado_tratamiento]}).`);
    return false; // el formulario está en el panel, no en un diálogo
  });

  /* ---- Consultas ---- */
  function pintarConsultas() {
    const p = panel('consultas');
    if (!p) return;
    const cont = $('.stack', p) ?? p;
    $$('.timeline, .item-list__empty', cont).forEach((x) => x.remove());
    const consultas = historia.consultas ?? [];
    if (!consultas.length) cont.insertAdjacentHTML('beforeend', '<p class="item-list__empty">Aún no hay consultas registradas.</p>');
    else {
      cont.insertAdjacentHTML(
        'beforeend',
        `<ol class="timeline" role="list">${consultas
          .map(
            (c) => `<li class="timeline__item"><p class="timeline__date">${esc(fmt.fechaLarga(c.fecha_cita ?? c.fecha_consulta))} · ${esc(fmt.hora(c.fecha_cita ?? c.fecha_consulta))} · ${esc(c.especialista_nombre ?? '')}</p>
          <h3 class="timeline__title">${esc(c.motivo_consulta)}</h3>
          <dl class="data-list"><div><dt class="data-list__label">Diagnóstico</dt><dd class="data-list__value">${esc(c.diagnostico)}</dd></div>
          <div><dt class="data-list__label">Procedimiento</dt><dd class="data-list__value">${esc(c.procedimiento_realizado)}</dd></div>
          ${c.prescripcion_medica ? `<div><dt class="data-list__label">Prescripción</dt><dd class="data-list__value">${esc(c.prescripcion_medica)}</dd></div>` : ''}</dl></li>`,
          )
          .join('')}</ol>`,
      );
    }
    contador('consultas', consultas.length);

    // "Registrar consulta": citas del paciente que se pueden atender (programadas; el odontólogo, solo las suyas)
    const conConsulta = new Set(consultas.map((c) => c.id_cita));
    const atendibles = citas.filter(
      (c) => c.estado_cita === 'PROGRAMADA' && !conConsulta.has(c.id_cita) && (yo.rol !== 'ESPECIALISTA' || c.id_especialista === yo.id_especialista),
    );
    const boton = dlgConsulta && $(`[data-dialog-open="${dlgConsulta.id}"]`, ficha);
    if (boton) {
      boton.hidden = !puedeEditar || atendibles.length === 0;
      if (dlgConsulta) {
        ui.opciones($('[name="id_cita"]', dlgConsulta), atendibles, {
          valor: (c) => c.id_cita,
          texto: (c) => `${fmt.fechaHora(c.fecha_hora)} · ${c.servicio_nombre}`,
        });
        const sel = $('[name="id_cita"]', dlgConsulta);
        if (atendibles.length) sel.value = String(atendibles[0].id_cita);
      }
    }
  }

  dlgConsulta?.addEventListener('dc:abrir', () => {
    const sel = $('[name="id_cita"]', dlgConsulta);
    const c = citas.find((x) => String(x.id_cita) === sel.value);
    const motivo = $('[name="motivo_consulta"]', dlgConsulta);
    if (c && motivo && !motivo.value) motivo.value = c.motivo ?? c.servicio_nombre ?? '';
  });

  ui.formulario(dlgConsulta && $('form', dlgConsulta), async (datos) => {
    await api.post(`/historias/${idPaciente}/consultas`, { ...datos, id_cita: Number(datos.id_cita) });
    await cargar();
    return 'Consulta registrada. La cita quedó completada.';
  });

  /* ---- Editar historia (antecedentes, alergias, observaciones) ---- */
  dlgHistoria?.addEventListener('dc:abrir', () => {
    const form = $('form', dlgHistoria);
    ui.limpiarErrores(form);
    for (const k of ['antecedentes_medicos', 'alergias', 'observaciones']) if (form.elements[k]) form.elements[k].value = historia?.[k] ?? '';
  });
  ui.formulario(dlgHistoria && $('form', dlgHistoria), async (datos) => {
    await api.put(`/historias/${idPaciente}`, datos);
    await cargar();
    return `Se actualizó la historia clínica de ${paciente.nombres} ${paciente.apellidos}.`;
  });

  /* ---- Citas del paciente ---- */
  function pintarCitas() {
    if (!tablaCitas) return;
    const puedeCancelar = sesion.puede('CANCELAR_CITA');
    ui.filas(
      tablaCitas,
      citas,
      (tr, c) => {
        ui.poner(tr, 'Fecha y hora', fmt.fechaHora(c.fecha_hora));
        ui.poner(tr, 'Odontólogo', c.especialista_nombre);
        ui.poner(tr, 'Tratamiento', c.servicio_nombre);
        ui.poner(tr, 'Estado', ui.badge(c.estado_cita), true);
        const acc = $('.data-table__actions', tr);
        if (!acc) return;
        const cuando = `cita del ${fmt.fechaHora(c.fecha_hora)}`;
        const completa = c.estado_cita === 'PROGRAMADA' && $('#dlg-completar') && (yo.rol === 'ADMINISTRADOR' || (yo.rol === 'ESPECIALISTA' && c.id_especialista === yo.id_especialista));
        const cancela = ['PROGRAMADA', 'PENDIENTE_CONFIRMACION'].includes(c.estado_cita) && $('#dlg-cancelar') && puedeCancelar && !esPaciente;
        acc.innerHTML = `<div class="data-table__action-group">${completa ? ui.botonIcono('check', `Marcar como completada: ${cuando}`, 'data-dialog-open="dlg-completar"') : ''}${
          cancela ? ui.botonIcono('x', `Cancelar cita: ${cuando}`, 'data-dialog-open="dlg-cancelar"', 'btn--danger') : ''
        }</div>`;
      },
      { key: (c) => c.id_cita, filtro: (c) => c.estado_cita, buscar: (c) => fmt.buscar(c.especialista_nombre, c.servicio_nombre) },
    );
    contador('citas', citas.length);
  }

  const cambiarEstado = (estado, texto) => async ({ registro }) => {
    await api.patch(`/citas/${registro.id_cita}/estado`, { estado });
    await cargar();
    return texto(registro);
  };
  ui.accion($('#dlg-completar [data-toast]'), cambiarEstado('COMPLETADA', (c) => `La cita del ${fmt.fechaHora(c.fecha_hora)} quedó completada.`));
  ui.accion($('#dlg-cancelar [data-toast]'), cambiarEstado('CANCELADA', (c) => `La cita del ${fmt.fechaHora(c.fecha_hora)} fue cancelada y la franja quedó libre.`));

  /* ---- Carga ---- */
  async function cargar() {
    idPaciente = idDeLaUrl();
    if (!idPaciente) {
      mostrarVacia(esPaciente ? 'Tu cuenta no está vinculada a un paciente.' : null);
      return;
    }
    try {
      [paciente, historia, hallazgos, citas] = await Promise.all([
        api.get(`/pacientes/${idPaciente}`),
        api.get(`/historias/${idPaciente}`),
        api.get(`/odontograma/${idPaciente}`),
        api.get('/citas', { id_paciente: idPaciente }),
      ]);
    } catch (err) {
      mostrarVacia(err.status === 404 ? `${err.message} Abre la ficha desde la lista de pacientes o desde la agenda.` : err.message);
      return;
    }
    citas = citas.filter((c) => c.id_paciente === idPaciente);
    // RN-01 (igual que el backend): admin, o el odontólogo con alguna cita no cancelada con el paciente
    puedeEditar =
      !esPaciente &&
      sesion.puede('EDITAR_HISTORIA_CLINICA') &&
      (yo.rol === 'ADMINISTRADOR' || (yo.rol === 'ESPECIALISTA' && citas.some((c) => c.id_especialista === yo.id_especialista && c.estado_cita !== 'CANCELADA')));

    ficha.id = `paciente-${idPaciente}`;
    ficha.dataset.paciente = String(idPaciente);
    ficha.classList.add('is-active');
    if (vacia) vacia.style.display = 'none';
    pintarEncabezado();
    pintarOdontograma();
    pintarConsultas();
    pintarCitas();
    if (!puedeEditar) editor?.classList.add('is-oculta');
  }

  window.addEventListener('hashchange', () => {
    seleccion = null;
    editor?.classList.add('is-oculta');
    cargar();
  });

  ui.iniciar(cargar);
})();
