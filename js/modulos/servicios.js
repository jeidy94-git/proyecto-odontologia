/* admin/servicios.html — Tratamientos: GET/POST/PUT/PATCH estado/DELETE /api/servicios */
(() => {
  'use strict';
  const { api, ui } = window.DC;
  const { $, fmt, esc } = ui;
  const tabla = $('table');
  let servicios = [];

  function pintar() {
    ui.filas(
      tabla,
      servicios,
      (tr, s) => {
        ui.poner(tr, 'Código', s.codigo_servicio);
        ui.poner(tr, 'Tratamiento', s.nombre_servicio);
        ui.poner(tr, 'Descripción', s.descripcion || '—');
        ui.poner(tr, 'Precio base', fmt.dinero(s.precio_base));
        ui.poner(tr, 'Estado', ui.badge(s.estado), true);
        const btnEstado = $('[data-action="inactivar"]', tr);
        if (btnEstado) {
          btnEstado.dataset.id = s.id_servicio;
          const accion = s.estado === 'ACTIVO' ? 'Inactivar' : 'Activar';
          btnEstado.title = btnEstado.ariaLabel = `${accion}: ${s.nombre_servicio}`;
        }
        tr.querySelectorAll('[data-dialog-open]').forEach((b) => {
          b.title = b.ariaLabel = `${b.dataset.dialogOpen === 'dlg-eliminar' ? 'Eliminar' : 'Editar'}: ${s.nombre_servicio}`;
        });
      },
      {
        key: (s) => s.id_servicio,
        filtro: (s) => s.estado,
        buscar: (s) => fmt.buscar(s.codigo_servicio, s.nombre_servicio, s.descripcion),
      },
    );
  }

  async function cargar() {
    ui.estadoTabla(tabla, 'Cargando tratamientos…');
    try {
      servicios = await api.get('/servicios');
      ui.estadoTabla(tabla);
      pintar();
    } catch (err) {
      ui.estadoTabla(tabla, err.message);
      throw err;
    }
  }

  // Crear / editar (el mismo formulario; el modo lo pone navigation.js)
  ui.formulario($('form[data-form="servicio"]'), async (datos, { modo, registro }) => {
    const cuerpo = { ...datos, codigo_servicio: datos.codigo_servicio.toUpperCase(), precio_base: Number(datos.precio_base) };
    if (modo === 'editar') await api.put(`/servicios/${registro.id_servicio}`, cuerpo);
    else await api.post('/servicios', cuerpo);
    await cargar();
  });

  // Activar / inactivar (botón de la fila, sin diálogo)
  document.addEventListener('click', async (event) => {
    const boton = event.target.closest('[data-action="inactivar"]');
    if (!boton) return;
    const s = ui.registro(boton);
    await ui.ocupado(boton, async () => {
      try {
        const nuevo = s.estado === 'ACTIVO' ? 'INACTIVO' : 'ACTIVO';
        await api.patch(`/servicios/${s.id_servicio}/estado`, { estado: nuevo });
        await cargar();
        ui.toast('toast-estado', `${s.nombre_servicio} quedó ${nuevo === 'ACTIVO' ? 'activo' : 'inactivo'}.`);
      } catch (err) {
        ui.error(err);
      }
    });
  });

  // Eliminar (el diálogo se abre desde la fila: dialog._registro es ese tratamiento)
  const dlgEliminar = $('#dlg-eliminar');
  dlgEliminar?.addEventListener('dc:abrir', () => {
    const s = dlgEliminar._registro;
    const msg = $('.dialog__message', dlgEliminar);
    if (s && msg) msg.innerHTML = `¿Eliminar el tratamiento <strong>${esc(s.nombre_servicio)}</strong>? Si ya se usó en citas o ventas no se podrá eliminar; en ese caso, inactívalo.`;
  });
  ui.accion($('#dlg-eliminar [data-toast]'), async ({ registro }) => {
    await api.del(`/servicios/${registro.id_servicio}`);
    await cargar();
  });

  ui.iniciar(cargar);
})();
