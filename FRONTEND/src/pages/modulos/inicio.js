/* Pantallas de inicio de los cuatro roles: indicadores (KPI) y "Próximas citas".
   admin/dashboard · asistente/inicio · doctor/dashboard · paciente/inicio
   GET /api/citas (el backend ya filtra por rol) · GET /api/ventas/resumen · GET /api/pacientes */
(() => {
  'use strict';
  const { api, ui, sesion } = window.DC;
  const { $, fmt } = ui;
  const yo = sesion.usuario() ?? {};

  const fechaDe = (c) => new Date(String(c.fecha_hora).replace(' ', 'T'));
  const mismoDia = (a, b) => a.toDateString() === b.toDateString();
  const ACTIVAS = ['PROGRAMADA', 'PENDIENTE_CONFIRMACION'];

  function pintarProximas(citas) {
    const tarjeta = $('#proximas-title')?.closest('.card');
    if (!tarjeta) return;
    const ahora = new Date();
    const proximas = citas
      .filter((c) => ACTIVAS.includes(c.estado_cita) && fechaDe(c) >= ahora)
      .sort((a, b) => fechaDe(a) - fechaDe(b));
    $('.card__subtitle', tarjeta).textContent = `${proximas.length} en total`;
    tarjeta.querySelectorAll('.item-list, .item-list__empty').forEach((x) => x.remove());
    if (!proximas.length) {
      tarjeta.append(ui.parrafoVacio('No hay citas próximas.'));
      return;
    }
    // Quién aparece en cada fila depende de quién mira: el paciente ve al odontólogo; el resto, al paciente.
    const persona = (c) => (yo.rol === 'PACIENTE' ? c.especialista_nombre : yo.rol === 'ESPECIALISTA' ? c.paciente_nombre : `${c.paciente_nombre} · ${c.especialista_nombre}`);
    const lista = ui.clonar('tpl-lista');
    lista.append(...proximas.slice(0, 8).map((c) => ui.itemLista({ titulo: fmt.fechaHora(c.fecha_hora), meta: `${c.servicio_nombre} · ${persona(c)}`, aside: ui.badge(c.estado_cita) })));
    tarjeta.append(lista);
  }

  /* ---- Solicitudes desde la web (landing) para recepción y administración ----
     GET /api/citas/solicitudes-web · PATCH /api/citas/solicitudes-web/:id/estado { estado }
     El HTML no traía esta tarjeta: se agrega debajo de "Próximas citas". */
  async function pintarSolicitudesWeb() {
    if (!sesion.puede('GESTIONAR_PACIENTES')) return;
    const proximas = $('#proximas-title')?.closest('.card');
    if (!proximas) return;
    let tarjeta = $('#solicitudes-web');
    if (!tarjeta) {
      tarjeta = ui.clonar('tpl-tarjeta-solicitudes');
      proximas.after(tarjeta);
      tarjeta.addEventListener('click', async (event) => {
        const boton = event.target.closest('[data-solicitud]');
        if (!boton) return;
        await ui.ocupado(boton, async () => {
          try {
            await api.patch(`/citas/solicitudes-web/${boton.dataset.solicitud}/estado`, { estado: boton.dataset.estado });
            await pintarSolicitudesWeb();
          } catch (err) {
            ui.error(err);
          }
        });
      });
    }
    const pendientes = (await api.get('/citas/solicitudes-web')).filter((s) => s.estado === 'PENDIENTE_LLAMADA');
    $('.card__subtitle', tarjeta).textContent = `${pendientes.length} por llamar`;
    const contenido = $('.card__contenido', tarjeta);
    if (!pendientes.length) {
      contenido.replaceChildren(ui.parrafoVacio('No hay solicitudes pendientes de llamada.'));
      return;
    }
    const lista = ui.clonar('tpl-lista');
    lista.append(
      ...pendientes.map((s) => {
        const li = ui.rellenar(ui.clonar('tpl-solicitud-web'), {
          nombre: s.nombre,
          telefono: s.telefono,
          meta: `${s.especialidad} · ${s.sede} · prefiere el ${fmt.fecha(s.fecha)} · recibida ${fmt.fechaHora(s.fecha_creacion)}`,
        });
        $('a.link', li).href = `tel:${s.telefono}`;
        li.querySelectorAll('[data-solicitud]').forEach((b) => (b.dataset.solicitud = s.id_solicitud));
        return li;
      }),
    );
    contenido.replaceChildren(lista);
  }

  async function cargar() {
    const hoy = new Date();
    const resumen = yo.rol === 'ESPECIALISTA' ? null : api.get('/ventas/resumen').catch(() => null);
    const pacientes = yo.rol === 'ADMINISTRADOR' ? api.get('/pacientes').catch(() => []) : null;
    let citas = await api.get('/citas', yo.rol === 'ESPECIALISTA' ? { id_especialista: yo.id_especialista } : undefined);
    if (yo.rol === 'ESPECIALISTA') citas = citas.filter((c) => c.id_especialista === yo.id_especialista);

    const deHoy = citas.filter((c) => mismoDia(fechaDe(c), hoy) && c.estado_cita !== 'CANCELADA').length;
    const porConfirmar = citas.filter((c) => c.estado_cita === 'PENDIENTE_CONFIRMACION').length;

    if (yo.rol === 'ADMINISTRADOR' || yo.rol === 'RECEPCIONISTA') {
      ui.kpi('Citas de hoy', deHoy);
      ui.kpi('Por confirmar', porConfirmar);
      const r = await resumen;
      if (r) {
        ui.kpi('Saldo por cobrar', fmt.dinero(r.saldo_pendiente));
        ui.kpi('Pagos pendientes', r.ventas_pendientes);
        ui.kpi('Recaudado hoy', fmt.dinero(r.recaudado_hoy));
      }
      if (pacientes) ui.kpi('Pacientes registrados', (await pacientes).length);
    } else if (yo.rol === 'ESPECIALISTA') {
      const en7 = new Date(hoy.getTime() + 7 * 864e5);
      ui.kpi('Mi agenda hoy', deHoy);
      ui.kpi('Próximos 7 días', citas.filter((c) => ACTIVAS.includes(c.estado_cita) && fechaDe(c) >= hoy && fechaDe(c) <= en7).length);
      ui.kpi('Atendidos este mes', citas.filter((c) => c.estado_cita === 'COMPLETADA' && fechaDe(c).getMonth() === hoy.getMonth() && fechaDe(c).getFullYear() === hoy.getFullYear()).length);
    } else if (yo.rol === 'PACIENTE') {
      const proxima = citas.filter((c) => ACTIVAS.includes(c.estado_cita) && fechaDe(c) >= hoy).sort((a, b) => fechaDe(a) - fechaDe(b))[0];
      ui.kpi('Próxima cita', proxima ? fmt.fechaHora(proxima.fecha_hora) : 'Sin citas');
      ui.kpi('Citas completadas', citas.filter((c) => c.estado_cita === 'COMPLETADA').length);
      const r = await resumen;
      if (r) ui.kpi('Saldo pendiente', fmt.dinero(r.saldo_pendiente));
    }
    pintarProximas(citas);
    await pintarSolicitudesWeb();
  }

  ui.iniciar(cargar, ['inicio']);
})();
