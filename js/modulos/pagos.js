/* pagos.html (admin y asistente) y mis-pagos.html (paciente) — ventas y abonos
   GET /api/ventas · GET /api/ventas/resumen · GET /api/ventas/:id (con abonos)
   POST /api/ventas · POST /api/ventas/:id/abonos · GET /api/metodos-pago
   El HTML traía dos diálogos por venta (dlg-detalle-N y dlg-abono-N): se deja uno de cada
   (#dlg-detalle y #dlg-abono) y se llena con la venta de la fila al abrirlo.
   Paciente: ve solo sus ventas (lo filtra el backend) y paga en línea (pago simulado) con
   POST /api/ventas/:id/pago-en-linea desde #dlg-pagar. */
(() => {
  'use strict';
  const { api, ui } = window.DC;
  const { $, $$, fmt, esc } = ui;
  const tabla = $('.data-table table') ?? $('table');
  const trm = Number($('[data-trm]')?.dataset.trm) || 0; // TRM de referencia que trae la tarjeta de USD
  const usd = (cop) => (trm ? `US$ ${(Number(cop) / trm).toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '—');
  const METODO = (m) => fmt.titulo(String(m ?? '').replace(/_/g, ' '));
  let metodos = [];

  /** Deja un solo diálogo por tipo: el primero, con id fijo. */
  function unificar(prefijo, id) {
    const todos = $$(`dialog[id^="${prefijo}"]`);
    const d = todos[0];
    todos.slice(1).forEach((x) => x.remove());
    if (!d) return null;
    d.id = id;
    $$('[data-dialog-close]', d).forEach((b) => (b.dataset.dialogClose = id));
    return d;
  }
  const dlgDetalle = unificar('dlg-detalle-', 'dlg-detalle');
  const dlgAbono = unificar('dlg-abono-', 'dlg-abono');
  const dlgPagar = unificar('dlg-pagar-', 'dlg-pagar');
  const plantillaAbono = dlgDetalle && $('.item-list__item', dlgDetalle)?.cloneNode(true);

  const modalidad = (v) => (v.modalidad_pago === 'CREDITO' ? `Crédito (${v.numero_cuotas})` : 'Contado');

  async function cargar() {
    ui.estadoTabla(tabla, 'Cargando ventas…');
    let ventas, resumen;
    try {
      [ventas, resumen] = await Promise.all([api.get('/ventas'), api.get('/ventas/resumen')]);
    } catch (err) {
      ui.estadoTabla(tabla, err.message);
      throw err;
    }
    ui.estadoTabla(tabla);
    ui.filas(
      tabla,
      ventas,
      (tr, v) => {
        ui.poner(tr, 'N.º', v.id_venta);
        ui.poner(tr, 'Paciente', v.paciente_nombre);
        ui.poner(tr, 'Tratamiento', v.servicio_nombre ?? '—');
        ui.poner(tr, 'Fecha', fmt.fecha(v.fecha_venta));
        ui.poner(tr, 'Modalidad', modalidad(v));
        ui.poner(tr, 'Total', fmt.dinero(v.monto_total));
        ui.poner(tr, 'Saldo', fmt.dinero(v.saldo_pendiente));
        ui.poner(tr, 'Estado', ui.badge(v.estado_venta), true);
        ui.poner(
          tr,
          'Pago',
          v.estado_venta === 'PENDIENTE' && dlgPagar
            ? `<button type="button" class="btn btn--primary btn--sm" aria-label="Pagar en línea la venta #${v.id_venta}" data-dialog-open="dlg-pagar">Pagar en línea</button>`
            : '<span class="cell-meta">—</span>',
          true,
        );
        const acc = $('.data-table__actions', tr);
        acc.innerHTML = `<div class="data-table__action-group">${ui.botonIcono('eye', `Ver detalle y abonos: venta #${v.id_venta}`, 'data-dialog-open="dlg-detalle"')}${
          v.estado_venta === 'PENDIENTE' && dlgAbono ? ui.botonIcono('dollar', `Registrar abono: venta #${v.id_venta}`, 'data-dialog-open="dlg-abono"') : ''
        }</div>`;
      },
      { key: (v) => v.id_venta, filtro: (v) => v.estado_venta, buscar: (v) => fmt.buscar(v.paciente_nombre, v.servicio_nombre, String(v.id_venta)) },
    );
    ui.kpi('Saldo por cobrar', fmt.dinero(resumen.saldo_pendiente));
    ui.kpi('Ventas pendientes', resumen.ventas_pendientes);
    ui.kpi('Recaudado hoy', fmt.dinero(resumen.recaudado_hoy));
    ui.kpi('Saldo pendiente', fmt.dinero(resumen.saldo_pendiente));
    ui.kpi('Abonado hoy', fmt.dinero(resumen.recaudado_hoy));
    const tarjetaUsd = $('.trm');
    if (tarjetaUsd) {
      ui.datosLista(tarjetaUsd, {
        'Saldo por cobrar': usd(resumen.saldo_pendiente),
        'Saldo pendiente': usd(resumen.saldo_pendiente),
        'Recaudado hoy': usd(resumen.recaudado_hoy),
        'Abonado hoy': usd(resumen.recaudado_hoy),
      });
    }
  }

  /* ---- Detalle (comprobante) con los abonos de la base ---- */
  dlgDetalle?.addEventListener('dc:abrir', async () => {
    const base = dlgDetalle._registro;
    if (!base) return;
    $('.modal-form__title', dlgDetalle).textContent = `Comprobante · venta #${base.id_venta}`;
    const lista = $('.item-list', dlgDetalle);
    lista.innerHTML = '<li class="item-list__item"><span class="item-list__meta">Cargando abonos…</span></li>';
    try {
      const v = await api.get(`/ventas/${base.id_venta}`);
      $('.modal-form__description', dlgDetalle).textContent = v.servicio_nombre ?? '';
      ui.datosLista(dlgDetalle, {
        Tratamiento: esc(v.servicio_nombre ?? '—'),
        Paciente: esc(v.paciente_nombre),
        Fecha: esc(fmt.fecha(v.fecha_venta)),
        Modalidad: v.modalidad_pago === 'CREDITO' ? `Crédito · ${v.numero_cuotas} cuotas` : 'Contado',
        'Valor total': fmt.dinero(v.monto_total),
        'Equivale a': trm ? `${usd(v.monto_total)} (TRM ${fmt.dinero(trm)})` : '—',
        Pagado: fmt.dinero(v.monto_pagado),
        Saldo: fmt.dinero(v.saldo_pendiente),
        Estado: ui.badge(v.estado_venta),
      });
      lista.innerHTML = '';
      if (!v.pagos.length) lista.innerHTML = '<li class="item-list__item"><span class="item-list__meta">Aún no tiene abonos.</span></li>';
      for (const p of v.pagos) {
        const li = plantillaAbono.cloneNode(true);
        $('.item-list__title', li).textContent = fmt.dinero(p.monto_abonado);
        $('.item-list__meta', li).textContent = `Cuota ${p.numero_cuota_actual} · ${METODO(p.metodo).toLowerCase()}`;
        $('.item-list__aside', li).textContent = fmt.fechaHora(p.fecha_pago);
        lista.append(li);
      }
    } catch (err) {
      ui.errores(dlgDetalle, err);
    }
  });

  // "Descargar comprobante": imprime solo el diálogo (css: .modal-form--printable) → Guardar como PDF
  document.addEventListener('click', (event) => {
    if (event.target.closest('[data-action="imprimir"]')) window.print();
  });

  /* ---- Abono ---- */
  dlgAbono?.addEventListener('dc:abrir', () => {
    const v = dlgAbono._registro;
    if (!v) return;
    $('.modal-form__title', dlgAbono).textContent = `Registrar abono · venta #${v.id_venta}`;
    $('.modal-form__description', dlgAbono).textContent = `${v.servicio_nombre ?? ''} · ${v.paciente_nombre}`;
    ui.datosLista(dlgAbono, {
      Tratamiento: esc(v.servicio_nombre ?? '—'),
      Paciente: esc(v.paciente_nombre),
      'Valor total': fmt.dinero(v.monto_total),
      Pagado: fmt.dinero(v.monto_pagado),
      'Saldo pendiente': fmt.dinero(v.saldo_pendiente),
    });
    const monto = $('[name="monto_abonado"]', dlgAbono);
    monto.max = String(Math.round(v.saldo_pendiente));
    // Crédito: se sugiere el valor de una cuota (sin pasarse del saldo); contado: el saldo completo.
    monto.value = String(v.modalidad_pago === 'CREDITO' ? Math.min(Math.round(v.monto_total / v.numero_cuotas), Math.round(v.saldo_pendiente)) : Math.round(v.saldo_pendiente));
  });

  ui.formulario(dlgAbono && $('form', dlgAbono), async (datos, { registro }) => {
    const r = await api.post(`/ventas/${registro.id_venta}/abonos`, { monto_abonado: Number(datos.monto_abonado), id_metodo: Number(datos.id_metodo) });
    await cargar();
    const v = r.venta ?? r;
    return v.estado_venta === 'PAGADO'
      ? `Abono registrado. La venta #${v.id_venta} quedó pagada.`
      : `Abono de ${fmt.dinero(datos.monto_abonado)} registrado. Saldo de la venta #${v.id_venta}: ${fmt.dinero(v.saldo_pendiente)}.`;
  });

  /* ---- Pago en línea del paciente (simulado) ---- */
  dlgPagar?.addEventListener('dc:abrir', () => {
    const v = dlgPagar._registro;
    if (!v) return;
    $('.modal-form__description', dlgPagar).textContent = `${v.servicio_nombre ?? ''} · venta #${v.id_venta}`;
    ui.datosLista(dlgPagar, {
      Tratamiento: esc(v.servicio_nombre ?? '—'),
      'Valor total': fmt.dinero(v.monto_total),
      Pagado: fmt.dinero(v.monto_pagado),
      'Saldo pendiente': fmt.dinero(v.saldo_pendiente),
    });
    const saldo = Math.round(v.saldo_pendiente);
    const cuota = v.modalidad_pago === 'CREDITO' ? Math.min(Math.round(v.monto_total / v.numero_cuotas), saldo) : saldo;
    const monto = $('[name="monto_abonado"]', dlgPagar);
    monto.max = String(saldo);
    monto.value = String(cuota);
    const pista = $('.field__hint', monto.closest('.field'));
    if (pista) pista.textContent = v.modalidad_pago === 'CREDITO' ? `Crédito a ${v.numero_cuotas} cuotas: se sugiere una cuota (${fmt.dinero(cuota)}).` : 'Pago de contado: el saldo completo.';
    const total = $('[data-action="pagar-totalidad"]', dlgPagar);
    if (total) {
      total.dataset.id = String(saldo);
      $('.btn__label', total).textContent = `Pagar totalidad del saldo (${fmt.dinero(saldo)})`;
    }
  });
  dlgPagar?.addEventListener('click', (event) => {
    const total = event.target.closest('[data-action="pagar-totalidad"]');
    if (total) $('[name="monto_abonado"]', dlgPagar).value = total.dataset.id;
  });
  ui.formulario(dlgPagar && $('form', dlgPagar), async (datos, { registro }) => {
    const r = await api.post(`/ventas/${registro.id_venta}/pago-en-linea`, { monto_abonado: Number(datos.monto_abonado), id_metodo: Number(datos.id_metodo) });
    await cargar();
    const v = r.venta ?? r;
    return v.estado_venta === 'PAGADO'
      ? `Pago de ${fmt.dinero(datos.monto_abonado)} registrado. ¡Tu tratamiento quedó pagado!`
      : `Pago de ${fmt.dinero(datos.monto_abonado)} registrado. Te queda un saldo de ${fmt.dinero(v.saldo_pendiente)}.`;
  });

  /* ---- Nueva venta ---- */
  const formVenta = $('form[data-form="venta"]');
  if (formVenta) {
    const selServ = $('[name="id_servicio"]', formVenta);
    const selMod = $('[name="modalidad_pago"]', formVenta);
    const cuotas = $('[name="numero_cuotas"]', formVenta);
    const mostrarCuotas = () => {
      const credito = selMod.value === 'CREDITO';
      cuotas.closest('.field').classList.toggle('is-oculta', !credito);
      cuotas.required = credito;
    };
    selMod.addEventListener('change', mostrarCuotas);
    formVenta.addEventListener('reset', () => setTimeout(mostrarCuotas));
    selServ.addEventListener('change', () => {
      const precio = selServ.selectedOptions[0]?.dataset.precio;
      if (precio) $('[name="monto_total"]', formVenta).value = precio;
    });

    ui.formulario(formVenta, async (datos) => {
      const v = await api.post('/ventas', {
        id_paciente: Number(datos.id_paciente),
        id_servicio: Number(datos.id_servicio),
        monto_total: Number(datos.monto_total),
        modalidad_pago: datos.modalidad_pago,
        ...(datos.modalidad_pago === 'CREDITO' && { numero_cuotas: Number(datos.numero_cuotas) }),
      });
      await cargar();
      return `Venta #${v.id_venta} registrada para ${v.paciente_nombre}: ${fmt.dinero(v.monto_total)} (${modalidad(v).toLowerCase()}).`;
    });
  }

  async function prepararFormularios() {
    const [pacientes, servicios, mets] = await Promise.all([formVenta ? api.get('/pacientes') : [], formVenta ? api.get('/servicios') : [], api.get('/metodos-pago')]);
    metodos = mets;
    if (formVenta) {
      ui.opciones(
        $('[name="id_paciente"]', formVenta),
        pacientes.sort((a, b) => `${a.nombres} ${a.apellidos}`.localeCompare(`${b.nombres} ${b.apellidos}`, 'es')),
        { valor: (p) => p.id_paciente, texto: (p) => `${p.nombres} ${p.apellidos} · ${p.tipo_documento} ${p.numero_documento}` },
      );
      const sel = $('[name="id_servicio"]', formVenta);
      ui.opciones(sel, servicios.filter((s) => s.estado === 'ACTIVO'), { valor: (s) => s.id_servicio, texto: (s) => `${s.nombre_servicio} · ${fmt.dinero(s.precio_base)}` });
      servicios.forEach((s) => {
        const o = $(`option[value="${s.id_servicio}"]`, sel);
        if (o) o.dataset.precio = String(s.precio_base);
      });
    }
    if (dlgAbono) ui.opciones($('[name="id_metodo"]', dlgAbono), metodos, { valor: (m) => m.id_metodo, texto: (m) => METODO(m.nombre_metodo) });
    // En línea no hay efectivo (eso se paga en la caja)
    if (dlgPagar) ui.opciones($('[name="id_metodo"]', dlgPagar), metodos.filter((m) => m.nombre_metodo !== 'EFECTIVO'), { valor: (m) => m.id_metodo, texto: (m) => METODO(m.nombre_metodo) });
  }

  /* ---- Conversor COP → USD (con la TRM de la tarjeta) ---- */
  document.addEventListener('input', (event) => {
    if (!event.target.matches('[data-action="convertir-usd"]')) return;
    const out = $('.trm__result');
    if (out) out.textContent = usd(Number(event.target.value) || 0);
  });

  ui.iniciar(async () => {
    await cargar();
    await prepararFormularios();
  });
})();
