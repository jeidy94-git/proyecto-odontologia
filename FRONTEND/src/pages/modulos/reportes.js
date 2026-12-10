/* admin/reportes.html — indicadores y gráficas con los datos reales.
   GET /api/citas · GET /api/ventas · GET /api/ventas/resumen
   Las gráficas son SVG sin librerías: cada pieza (guía, barra, categoría, enlace) se clona de
   organisms/reportes.html y aquí solo se ponen coordenadas y textos. Mismas clases (chart__bar,
   chart__value…), y cada una tiene su tabla equivalente ("Ver tabla") para lectores de pantalla.
   Cada barra enlaza a citas.html con el filtro (desde, hasta, id_servicio, id_especialista, estado). */
(() => {
  'use strict';
  const { api, ui, RAIZ } = window.DC;
  const { $$, fmt } = ui;
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const CORTO = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];
  const ESTADOS = { PENDIENTE_CONFIRMACION: 'Por confirmar', PROGRAMADA: 'Programada', COMPLETADA: 'Completada', CANCELADA: 'Cancelada' };
  const enlaceCitas = (params) => `${RAIZ}pages/admin/citas.html?${new URLSearchParams(params)}`;
  const pct = (n, total) => (total ? Math.round((n / total) * 100) : 0);

  /** Máximo "bonito" para el eje (múltiplo de 3 pasos redondos). */
  function ejeMax(max) {
    if (max <= 3) return 3;
    const paso = Math.ceil(max / 3);
    const mag = 10 ** Math.floor(Math.log10(paso));
    const redondo = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((m) => m >= paso);
    return redondo * 3;
  }

  /** Clona una pieza SVG de organisms/reportes.html (va envuelta en <svg>) y le pone atributos. */
  function pieza(id) {
    const nodos = [...ui.clonar(id).children];
    return { nodos, attr: (i, a) => Object.entries(a).forEach(([k, v]) => nodos[i].setAttribute(k, v)) };
  }

  /** Zona clicable de la barra: enlace a citas.html con su filtro, con title y aria-label. */
  function enlace(d, rect) {
    const [a] = pieza('tpl-graf-enlace').nodos;
    const texto = `${d.nombre}: ${d.valor} citas. Ver estas citas`;
    a.setAttribute('href', d.href);
    a.setAttribute('aria-label', texto);
    a.querySelector('title').textContent = texto;
    Object.entries(rect).forEach(([k, v]) => a.querySelector('rect').setAttribute(k, v));
    return a;
  }

  function texto(id, contenido, attrs) {
    const { nodos, attr } = pieza(id);
    attr(0, attrs);
    nodos[0].textContent = contenido;
    return nodos[0];
  }

  function barrasVerticales(svg, datos) {
    const [x0, x1, base, tope] = [40, 552, 230, 24];
    const max = ejeMax(Math.max(0, ...datos.map((d) => d.valor)));
    const ancho = (x1 - x0) / datos.length;
    const y = (v) => base - ((tope - base) * -v) / max;
    const hijos = [];
    for (let i = 0; i <= 3; i++) {
      const v = (max / 3) * i;
      const yy = Math.round(y(v)) + 0.5;
      const { nodos, attr } = pieza('tpl-graf-guia');
      attr(0, { x1: x0, x2: x1, y1: yy, y2: yy, class: i === 0 ? 'chart__baseline' : 'chart__grid' });
      attr(1, { y: yy + 4 });
      nodos[1].textContent = Math.round(v);
      hijos.push(...nodos);
    }
    datos.forEach((d, i) => {
      const cx = x0 + ancho * i + ancho / 2;
      if (d.valor > 0) {
        const yt = y(d.valor);
        const { nodos, attr } = pieza('tpl-graf-barra');
        attr(0, { d: `M${cx - 12},${base}V${yt + 4}Q${cx - 12},${yt} ${cx - 8},${yt}H${cx + 8}Q${cx + 12},${yt} ${cx + 12},${yt + 4}V${base}Z` });
        attr(1, { x: cx, y: yt - 7, 'text-anchor': 'middle' });
        nodos[1].textContent = d.valor;
        hijos.push(...nodos);
      }
      hijos.push(
        texto('tpl-graf-categoria', d.corto, { x: cx, y: 250, 'text-anchor': 'middle' }),
        enlace(d, { x: x0 + ancho * i, y: tope, width: ancho, height: base - tope }),
      );
    });
    svg.setAttribute('viewBox', '0 0 560 260');
    svg.replaceChildren(...hijos);
  }

  function barrasHorizontales(svg, datos) {
    const max = Math.max(1, ...datos.map((d) => d.valor));
    const hijos = [];
    datos.forEach((d, i) => {
      const y0 = i * 46;
      const w = (d.valor / max) * 476;
      hijos.push(texto('tpl-graf-categoria', d.nombre, { x: 0, y: y0 + 14 }));
      if (d.valor > 0) {
        const { nodos, attr } = pieza('tpl-graf-barra');
        attr(0, { d: `M0,${y0 + 22}H${Math.max(w - 4, 0)}Q${w},${y0 + 22} ${w},${y0 + 26}V${y0 + 34}Q${w},${y0 + 38} ${Math.max(w - 4, 0)},${y0 + 38}H0Z` });
        attr(1, { x: w + 8, y: y0 + 35 });
        nodos[1].textContent = d.valor;
        hijos.push(...nodos);
      } else hijos.push(texto('tpl-graf-valor', d.valor, { x: 8, y: y0 + 35 }));
      hijos.push(enlace(d, { x: 0, y: y0, width: 560, height: 46 }));
    });
    svg.setAttribute('viewBox', `0 0 560 ${Math.max(46, datos.length * 46)}`);
    svg.replaceChildren(...hijos);
  }

  function tabla(figura, datos) {
    const cuerpo = figura.querySelector('.chart__table tbody');
    if (!cuerpo) return;
    cuerpo.replaceChildren(
      ...datos.map((d) => {
        const tr = ui.clonar('tpl-graf-fila');
        const a = tr.querySelector('a');
        a.href = d.href;
        a.textContent = d.nombre;
        tr.querySelector('td').textContent = d.valor;
        return tr;
      }),
    );
  }

  function grafica(titulo, datos, vertical = false) {
    const figura = $$('figure.chart').find((f) => f.querySelector('.chart__title')?.textContent.trim() === titulo);
    if (!figura) return;
    const svg = figura.querySelector('.chart__svg');
    (vertical ? barrasVerticales : barrasHorizontales)(svg, datos);
    tabla(figura, datos);
  }

  async function cargar() {
    const [citas, ventas, resumen] = await Promise.all([api.get('/citas'), api.get('/ventas'), api.get('/ventas/resumen')]);
    const hoy = new Date();
    // Periodo: los últimos 6 meses, contando el actual
    const meses = Array.from({ length: 6 }, (_, i) => new Date(hoy.getFullYear(), hoy.getMonth() - 5 + i, 1));
    const desde = fmt.iso(meses[0]);
    const hasta = fmt.iso(new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0));
    const enPeriodo = citas.filter((c) => c.fecha_hora.slice(0, 10) >= desde && c.fecha_hora.slice(0, 10) <= hasta);
    const activas = enPeriodo.filter((c) => c.estado_cita !== 'CANCELADA');

    // KPI
    const hastaHoy = enPeriodo.filter((c) => new Date(c.fecha_hora.replace(' ', 'T')) <= hoy);
    const atendidas = enPeriodo.filter((c) => c.estado_cita === 'COMPLETADA').length;
    const canceladas = enPeriodo.filter((c) => c.estado_cita === 'CANCELADA').length;
    const facturado = ventas.filter((v) => v.fecha_venta.slice(0, 10) >= desde).reduce((s, v) => s + Number(v.monto_total), 0);
    const pista = (etiqueta, texto) => {
      const k = $$('.kpi').find((x) => x.querySelector('.kpi__label')?.textContent.trim() === etiqueta);
      const h = k?.querySelector('.kpi__hint');
      if (h) h.textContent = texto;
    };
    ui.kpi('Citas atendidas', atendidas);
    pista('Citas atendidas', `${pct(atendidas, hastaHoy.length)} % de las citas hasta hoy`);
    ui.kpi('Citas canceladas', canceladas);
    pista('Citas canceladas', `${pct(canceladas, hastaHoy.length)} % de las citas hasta hoy`);
    ui.kpi('Facturado en el periodo', fmt.dinero(facturado));
    ui.kpi('Saldo por cobrar', fmt.dinero(resumen.saldo_pendiente));
    pista('Saldo por cobrar', `${resumen.ventas_pendientes} ventas pendientes`);

    // Citas por mes (sin canceladas)
    grafica(
      'Citas por mes',
      meses.map((m, i) => {
        const clave = fmt.iso(m).slice(0, 7);
        const fin = fmt.iso(new Date(m.getFullYear(), m.getMonth() + 1, 0));
        const nombre = `${MESES[m.getMonth()][0].toUpperCase()}${MESES[m.getMonth()].slice(1)} de ${m.getFullYear()}${i === 5 ? ' (en curso)' : ''}`;
        return { nombre, corto: CORTO[m.getMonth()], valor: activas.filter((c) => c.fecha_hora.startsWith(clave)).length, href: enlaceCitas({ desde: `${clave}-01`, hasta: fin, activas: 1 }) };
      }),
      true,
    );

    const agrupar = (lista, clave, nombre) => {
      const mapa = new Map();
      for (const c of lista) {
        const k = c[clave];
        if (!mapa.has(k)) mapa.set(k, { id: k, nombre: nombre(c), valor: 0 });
        mapa.get(k).valor += 1;
      }
      return [...mapa.values()].sort((a, b) => b.valor - a.valor || a.nombre.localeCompare(b.nombre, 'es'));
    };
    grafica(
      'Tratamientos más solicitados',
      agrupar(activas, 'id_servicio', (c) => c.servicio_nombre).map((d) => ({ ...d, href: enlaceCitas({ id_servicio: d.id, desde, hasta, activas: 1 }) })),
    );
    grafica(
      'Citas por odontólogo',
      agrupar(activas, 'id_especialista', (c) => c.especialista_nombre).map((d) => ({ ...d, href: enlaceCitas({ id_especialista: d.id, desde, hasta, activas: 1 }) })),
    );
    grafica(
      'Citas por estado',
      Object.keys(ESTADOS)
        .map((e) => ({ nombre: ESTADOS[e], valor: enPeriodo.filter((c) => c.estado_cita === e).length, href: enlaceCitas({ estado: e, desde }) }))
        .filter((d) => d.valor > 0),
    );
    $$('.chart__subtitle').forEach((s) => {
      if (s.textContent.startsWith('Últimos 6 meses')) s.textContent = `Últimos 6 meses (${CORTO[meses[0].getMonth()]} – ${CORTO[hoy.getMonth()]} ${hoy.getFullYear()}) · sin canceladas · el mes en curso incluye citas agendadas`;
    });
  }

  ui.iniciar(cargar, ['reportes']);
})();
