/* novedades.html (asistente y doctor) — /api/novedades
   Cada quien registra a SU nombre (el backend toma id_personal de la sesión) y solo puede
   editar o eliminar las propias; quien tiene GESTIONAR_NOVEDADES puede con todas. */
(() => {
  'use strict';
  const { api, ui, sesion } = window.DC;
  const { $, fmt } = ui;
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
        ui.poner(tr, 'Responsable', ui.rellenar(ui.clonar('tpl-texto-meta'), { texto: n.responsable, meta: n.cargo ?? '' }));
        const puede = n.id_personal === yo?.id_personal || gestiona;
        $('.data-table__actions', tr).replaceChildren(
          ui.grupoAcciones(
            puede && ui.botonIcono('edit', `Editar: novedad #${n.id_novedad}`, { dialogOpen: 'dlg-novedad', dialogMode: 'editar', dialogToast: 'toast-actualizado' }),
            puede && ui.botonIcono('trash', `Eliminar: novedad #${n.id_novedad}`, { action: 'eliminar-novedad' }, 'btn--danger'),
          ),
        );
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
