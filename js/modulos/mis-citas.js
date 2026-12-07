/* paciente/mis-citas.html — las citas del paciente (el backend solo le devuelve las suyas).
   GET /api/citas · PATCH /api/citas/:id/estado { estado: 'CANCELADA' }
   Reprogramar lleva a agendar.html?cita=N (PUT /api/citas/N). */
(() => {
  'use strict';
  const { api, ui, RAIZ } = window.DC;
  const { $, fmt, esc } = ui;
  const tabla = $('table');
  const fechaDe = (c) => new Date(String(c.fecha_hora).replace(' ', 'T'));

  async function cargar() {
    ui.estadoTabla(tabla, 'Cargando tus citas…');
    let citas;
    try {
      citas = await api.get('/citas');
    } catch (err) {
      ui.estadoTabla(tabla, err.message);
      throw err;
    }
    ui.estadoTabla(tabla);
    citas.sort((a, b) => fechaDe(b) - fechaDe(a));
    const ahora = new Date();
    ui.filas(
      tabla,
      citas,
      (tr, c) => {
        ui.poner(tr, 'Fecha y hora', fmt.fechaHora(c.fecha_hora));
        ui.poner(tr, 'Odontólogo', c.especialista_nombre);
        ui.poner(tr, 'Tratamiento', c.servicio_nombre);
        ui.poner(tr, 'Estado', ui.badge(c.estado_cita), true);
        const acc = $('.data-table__actions', tr);
        const activa = ['PROGRAMADA', 'PENDIENTE_CONFIRMACION'].includes(c.estado_cita) && fechaDe(c) > ahora;
        const cuando = `cita del ${fmt.fechaHora(c.fecha_hora)}`;
        acc.innerHTML = activa
          ? `<div class="data-table__action-group"><a class="btn btn--ghost btn--sm btn--icon-only" href="${RAIZ}pages/paciente/agendar.html?cita=${c.id_cita}" aria-label="${esc(`Reprogramar: ${cuando}`)}" title="${esc(`Reprogramar: ${cuando}`)}">${ui.icono('calendar')}</a>${ui.botonIcono(
              'x',
              `Cancelar: ${cuando}`,
              'data-action="cancelar-cita"',
              'btn--danger',
            )}</div>`
          : '<div class="data-table__action-group"></div>';
      },
      { key: (c) => c.id_cita, filtro: (c) => c.estado_cita, buscar: (c) => fmt.buscar(c.especialista_nombre, c.servicio_nombre) },
    );
  }

  document.addEventListener('click', async (event) => {
    const boton = event.target.closest('[data-action="cancelar-cita"]');
    if (!boton) return;
    const c = ui.registro(boton);
    if (!window.confirm(`¿Cancelar tu cita de ${c.servicio_nombre} del ${fmt.fechaHora(c.fecha_hora)}? La franja quedará libre para otro paciente.`)) return;
    await ui.ocupado(boton, async () => {
      try {
        await api.patch(`/citas/${c.id_cita}/estado`, { estado: 'CANCELADA' });
        await cargar();
        ui.toast('toast-cancelar', `Cancelaste tu cita del ${fmt.fechaHora(c.fecha_hora)}.`);
      } catch (err) {
        ui.error(err);
      }
    });
  });

  ui.iniciar(cargar);
})();
