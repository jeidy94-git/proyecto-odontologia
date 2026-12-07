/* novedades.html (asistente y doctor) — /api/novedades
   Cada quien registra a SU nombre (el backend toma id_personal de la sesión) y solo puede
   editar o eliminar las propias; quien tiene GESTIONAR_NOVEDADES puede con todas. */
(() => {
  'use strict';
  const { api, ui, sesion } = window.DC;
  const { $, fmt, esc } = ui;
  const tabla = $('table');
  const yo = sesion.usuario();
  const gestiona = sesion.puede('GESTIONAR_NOVEDADES');

  async function cargar() {
    ui.estadoTabla(tabla, 'Cargando novedades…');
    let novedades;
    try {
      novedades = await api.get('/novedades');
    } catch (err) {
      ui.estadoTabla(tabla, err.message);
      throw err;
    }
    ui.estadoTabla(tabla);
    ui.filas(
      tabla,
      novedades,
      (tr, n) => {
        ui.poner(tr, 'Fecha', fmt.fechaHora(n.fecha_registro));
        ui.poner(tr, 'Tipo', fmt.titulo(n.tipo_novedad));
        ui.poner(tr, 'Descripción', n.descripcion);
        ui.poner(tr, 'Responsable', `<span>${esc(n.responsable)}<span class="cell-meta">${esc(n.cargo ?? '')}</span></span>`, true);
        const acciones = $('.data-table__actions', tr);
        const propia = n.id_personal === yo?.id_personal;
        acciones.innerHTML =
          propia || gestiona
            ? `<div class="data-table__action-group">${ui.botonIcono('edit', `Editar: novedad #${n.id_novedad}`, 'data-dialog-open="dlg-novedad" data-dialog-mode="editar" data-dialog-toast="toast-actualizado"')}${ui.botonIcono(
                'trash',
                `Eliminar: novedad #${n.id_novedad}`,
                'data-action="eliminar-novedad"',
                'btn--danger',
              )}</div>`
            : '<div class="data-table__action-group"></div>';
      },
      {
        key: (n) => n.id_novedad,
        filtro: (n) => n.tipo_novedad,
        buscar: (n) => fmt.buscar(n.descripcion, n.responsable, n.tipo_novedad),
      },
    );
  }

  ui.formulario($('form[data-form="novedad"]'), async (datos, { modo, registro }) => {
    if (modo === 'editar') {
      await api.put(`/novedades/${registro.id_novedad}`, datos);
      await cargar();
      return `La novedad #${registro.id_novedad} quedó actualizada.`;
    }
    const n = await api.post('/novedades', datos);
    await cargar();
    return `Novedad #${n.id_novedad} registrada a nombre de ${n.responsable}.`;
  });

  // Eliminar: confirmación nativa (la pantalla no trae diálogo propio para esto)
  document.addEventListener('click', async (event) => {
    const boton = event.target.closest('[data-action="eliminar-novedad"]');
    if (!boton) return;
    const n = ui.registro(boton);
    if (!window.confirm(`¿Eliminar la novedad #${n.id_novedad} (${fmt.titulo(n.tipo_novedad)})? Esta acción no se puede deshacer.`)) return;
    await ui.ocupado(boton, async () => {
      try {
        await api.del(`/novedades/${n.id_novedad}`);
        await cargar();
        ui.toast('toast-eliminado', `La novedad #${n.id_novedad} fue eliminada.`);
      } catch (err) {
        ui.error(err);
      }
    });
  });

  ui.iniciar(cargar);
})();
