/* admin/especialistas.html — /api/especialistas (alta, edición, activar/inactivar y horarios RN-02).
   El HTML traía un diálogo de horarios por odontólogo (dlg-horarios-N): se deja UNO como plantilla
   (#dlg-horarios) y se llena con los horarios reales del odontólogo de la fila al abrirlo. */
(() => {
  'use strict';
  const { api, ui } = window.DC;
  const { $, $$, fmt, esc } = ui;
  const tabla = $('table');
  let especialistas = [];

  /* ---- Un solo diálogo de horarios ---- */
  const dialogosHorario = $$('dialog[id^="dlg-horarios-"]');
  const dlgHorarios = dialogosHorario[0];
  dialogosHorario.slice(1).forEach((d) => d.remove());
  let plantillaItem = null;
  if (dlgHorarios) {
    dlgHorarios.id = 'dlg-horarios';
    $$('[data-dialog-close]', dlgHorarios).forEach((b) => (b.dataset.dialogClose = 'dlg-horarios'));
    const primero = $('.item-list__item', dlgHorarios);
    plantillaItem = primero?.cloneNode(true);
  }

  const horaCorta = (h) => String(h ?? '').slice(0, 5);
  const resumenHorario = (hs) => (hs.length ? hs.map((h) => `${h.dia_semana} ${horaCorta(h.hora_inicio)}–${horaCorta(h.hora_fin)}`).join(' · ') : 'Sin horario');

  function pintar() {
    ui.filas(
      tabla,
      especialistas,
      (tr, e) => {
        const td = ui.celda(tr, 'Especialista');
        const avatar = $('.avatar', td);
        if (avatar) {
          avatar.className = avatar.className.replace(/avatar--tone-\d+/, `avatar--tone-${e.id_especialista % 6}`);
          avatar.title = e.nombre;
          avatar.setAttribute('aria-label', e.nombre);
          $('span', avatar).textContent = fmt.iniciales(`${e.nombres} ${e.apellidos}`.replace(/^Dra?\.\s*/, ''));
        }
        const nombre = $('.cell-person > span:not(.avatar)', td);
        if (nombre) nombre.textContent = e.nombre;
        ui.poner(tr, 'Especialidad', e.especialidad);
        ui.poner(tr, 'Registro', e.registro_medico);
        ui.poner(tr, 'Celular', e.telefono);
        ui.poner(tr, 'Horario', resumenHorario(e.horarios));
        ui.poner(tr, 'Estado', ui.badge(e.estado), true);
        $$('[data-dialog-open]', tr).forEach((b) => {
          if (b.dataset.dialogOpen.startsWith('dlg-horarios')) {
            b.dataset.dialogOpen = 'dlg-horarios';
            b.title = b.ariaLabel = `Horarios: ${e.nombre}`;
          } else if (b.dataset.dialogOpen === 'dlg-inactivar') {
            b.title = b.ariaLabel = `${e.estado === 'ACTIVO' ? 'Inactivar' : 'Activar'}: ${e.nombre}`;
            b.classList.toggle('btn--danger', e.estado === 'ACTIVO');
            b.classList.toggle('btn--ghost', e.estado !== 'ACTIVO');
          } else b.title = b.ariaLabel = `Editar: ${e.nombre}`;
        });
        // El formulario de edición usa data-dialog-mode="editar" para precargarse (ui.js).
        const editar = $('[data-dialog-open="dlg-especialista-editar"]', tr);
        if (editar) editar.dataset.dialogMode = 'editar';
      },
      {
        key: (e) => e.id_especialista,
        filtro: (e) => e.estado,
        buscar: (e) => fmt.buscar(e.nombre, e.especialidad, e.registro_medico, e.email),
      },
    );
  }

  async function cargar() {
    ui.estadoTabla(tabla, 'Cargando especialistas…');
    try {
      especialistas = await api.get('/especialistas');
    } catch (err) {
      ui.estadoTabla(tabla, err.message);
      throw err;
    }
    ui.estadoTabla(tabla);
    pintar();
  }

  /* ---- Alta y edición ---- */
  ui.formulario($('form[data-form="especialista-nuevo"]'), async (datos) => {
    const e = await api.post('/especialistas', datos);
    await cargar();
    return `${e.nombre} quedó registrado. Ya puede ingresar con ${e.email}. Agrégale su horario de atención.`;
  });

  ui.formulario($('form[data-form="especialista-editar"]'), async (datos, { registro }) => {
    const e = await api.put(`/especialistas/${registro.id_especialista}`, datos);
    await cargar();
    return `Se actualizaron los datos de ${e.nombre}.`;
  });

  /* ---- Activar / inactivar ---- */
  const dlgEstado = $('#dlg-inactivar');
  const btnEstado = dlgEstado && $('[data-toast]', dlgEstado);
  dlgEstado?.addEventListener('dc:abrir', () => {
    const e = dlgEstado._registro;
    if (!e) return;
    const activo = e.estado === 'ACTIVO';
    $('.dialog__title', dlgEstado).textContent = activo ? 'Inactivar especialista' : 'Activar especialista';
    $('.dialog__message', dlgEstado).innerHTML = activo
      ? `<strong>${esc(e.nombre)}</strong> no podrá ingresar ni aparecerá para agendar citas nuevas. Sus citas e historias se conservan.`
      : `<strong>${esc(e.nombre)}</strong> podrá volver a ingresar y recibir citas en su horario.`;
    $('.btn__label', btnEstado).textContent = activo ? 'Inactivar' : 'Activar';
    btnEstado.classList.toggle('btn--danger', activo);
    btnEstado.classList.toggle('btn--primary', !activo);
  });
  ui.accion(btnEstado, async ({ registro }) => {
    const nuevo = registro.estado === 'ACTIVO' ? 'INACTIVO' : 'ACTIVO';
    const e = await api.patch(`/especialistas/${registro.id_especialista}/estado`, { estado: nuevo });
    await cargar();
    return `${e.nombre} quedó ${nuevo === 'ACTIVO' ? 'activo' : 'inactivo'}.`;
  });

  /* ---- Horarios ---- */
  function pintarHorarios(e) {
    if (!dlgHorarios) return;
    $('.modal-form__title', dlgHorarios).textContent = `Horario de ${e.nombre}`;
    const lista = $('.item-list', dlgHorarios);
    lista.setAttribute('aria-label', `Horarios de ${e.nombre}`);
    lista.innerHTML = '';
    if (!e.horarios.length) {
      const li = document.createElement('li');
      li.className = 'item-list__item';
      li.innerHTML = '<span class="item-list__main"><span class="item-list__meta">Aún no tiene horario: no se le pueden agendar citas.</span></span>';
      lista.append(li);
    }
    for (const h of e.horarios) {
      const li = plantillaItem.cloneNode(true);
      li.dataset.key = h.id_horario;
      $('.item-list__title', li).textContent = h.dia_semana;
      $('.item-list__meta', li).textContent = `${horaCorta(h.hora_inicio)} – ${horaCorta(h.hora_fin)}`;
      $('[data-action="quitar-horario"]', li).dataset.id = h.id_horario;
      lista.append(li);
    }
  }

  dlgHorarios?.addEventListener('dc:abrir', () => {
    const e = dlgHorarios._registro;
    if (e) pintarHorarios(especialistas.find((x) => x.id_especialista === e.id_especialista) ?? e);
    $('form', dlgHorarios).reset();
  });

  /** Tras agregar o quitar: recarga la tabla y vuelve a pintar el diálogo con lo que quedó en la base. */
  async function refrescarHorarios(idEspecialista) {
    await cargar();
    const e = especialistas.find((x) => x.id_especialista === idEspecialista);
    if (e) {
      dlgHorarios._registro = e;
      pintarHorarios(e);
    }
  }

  const formHorario = dlgHorarios && $('form', dlgHorarios);
  ui.formulario(formHorario, async (datos) => {
    const e = dlgHorarios._registro;
    const r = await api.post(`/especialistas/${e.id_especialista}/horarios`, datos);
    await refrescarHorarios(e.id_especialista);
    formHorario.reset();
    ui.toast('toast-horario', `Se agregó ${r.horario.dia_semana} ${r.horario.hora_inicio}–${r.horario.hora_fin} al horario de ${e.nombre}.`);
    return false; // el diálogo sigue abierto para seguir editando el horario
  });

  dlgHorarios?.addEventListener('click', async (event) => {
    const boton = event.target.closest('[data-action="quitar-horario"]');
    if (!boton) return;
    const e = dlgHorarios._registro;
    await ui.ocupado(boton, async () => {
      try {
        await api.del(`/especialistas/horarios/${boton.dataset.id}`);
        await refrescarHorarios(e.id_especialista);
        ui.toast('toast-horario-quitado');
      } catch (err) {
        ui.errores(dlgHorarios, err);
      }
    });
  });

  ui.iniciar(cargar);
})();
