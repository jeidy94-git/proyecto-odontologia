import { pool } from '../config/db.js';

/**
 * Repositorio de `venta`, `pago_venta` (los abonos) y `metodo_pago`: solo SQL parametrizado (las reglas
 * están en services/ventas.service.js).
 *
 * `saldo_pendiente` y `estado_venta` son columnas GENERADAS de la base (B-06): se calculan solas a
 * partir de monto_total y monto_pagado. Por eso nadie las escribe: basta con mantener monto_pagado.
 */

// Mismas columnas y mismo nombre del paciente que `withNames` del mock (frontend/js/services/ventas.service.js).
const SELECT_BASE = `SELECT v.id_venta, v.id_paciente, v.monto_total, v.monto_pagado, v.modalidad_pago, v.numero_cuotas, v.estado_venta,
                             v.fecha_venta, v.saldo_pendiente, CONCAT(p.nombres, ' ', p.apellidos) AS paciente_nombre`;

/**
 * La base del equipo tiene `venta.id_servicio` (NOT NULL, FK a servicio); el script v2 no. Se consulta
 * information_schema UNA vez y se recuerda, para que el mismo código funcione con las dos bases.
 */
let columnaServicio = null;
export async function tieneServicio(db = pool) {
  if (columnaServicio === null) {
    const [[row]] = await db.query(
      "SELECT COUNT(*) AS n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'venta' AND COLUMN_NAME = 'id_servicio'",
    );
    columnaServicio = Number(row.n) > 0;
  }
  return columnaServicio;
}

async function selectVenta(db) {
  return (await tieneServicio(db))
    ? `${SELECT_BASE}, v.id_servicio, s.nombre_servicio AS servicio_nombre
         FROM venta v JOIN paciente p ON p.id_paciente = v.id_paciente LEFT JOIN servicio s ON s.id_servicio = v.id_servicio`
    : `${SELECT_BASE}, NULL AS id_servicio, NULL AS servicio_nombre FROM venta v JOIN paciente p ON p.id_paciente = v.id_paciente`;
}

/** Ventas, la más reciente primero. `idPaciente` y `estado` son filtros opcionales. */
export async function listar({ idPaciente = null, estado = null } = {}) {
  const [rows] = await pool.query(
    `${await selectVenta(pool)}
      WHERE (? IS NULL OR v.id_paciente = ?) AND (? IS NULL OR v.estado_venta = ?)
      ORDER BY v.fecha_venta DESC, v.id_venta DESC`,
    [idPaciente, idPaciente, estado, estado],
  );
  return rows;
}

export async function buscarPorId(idVenta, db = pool) {
  const [rows] = await db.query(`${await selectVenta(db)} WHERE v.id_venta = ?`, [idVenta]);
  return rows[0] ?? null;
}

/**
 * Lee la venta BLOQUEANDO su fila (FOR UPDATE) hasta el fin de la transacción. Todo abono pasa por
 * aquí: si dos cajeros abonan a la vez, el segundo espera y ve el saldo que dejó el primero.
 */
export async function bloquear(conn, idVenta) {
  const [rows] = await conn.query('SELECT id_venta, id_paciente, monto_total, monto_pagado, saldo_pendiente, estado_venta FROM venta WHERE id_venta = ? FOR UPDATE', [idVenta]);
  return rows[0] ?? null;
}

/** @returns {Promise<number>} id_venta nuevo */
export async function crear(conn, { id_paciente, id_servicio, monto_total, modalidad_pago, numero_cuotas }) {
  const [result] = (await tieneServicio(conn))
    ? await conn.query('INSERT INTO venta (id_paciente, id_servicio, monto_total, modalidad_pago, numero_cuotas) VALUES (?, ?, ?, ?, ?)', [id_paciente, id_servicio, monto_total, modalidad_pago, numero_cuotas])
    : await conn.query('INSERT INTO venta (id_paciente, monto_total, modalidad_pago, numero_cuotas) VALUES (?, ?, ?, ?)', [id_paciente, monto_total, modalidad_pago, numero_cuotas]);
  return result.insertId;
}

/* ---------- Abonos (pago_venta) ---------- */

/** Abonos de la venta, del primero al último, con el nombre del método (como `pagosDe` del mock). */
export async function pagosDeVenta(idVenta, db = pool) {
  const [rows] = await db.query(
    `SELECT pv.id_pago, pv.id_venta, pv.id_metodo, pv.monto_abonado, pv.numero_cuota_actual, pv.fecha_pago, m.nombre_metodo AS metodo
       FROM pago_venta pv
       JOIN metodo_pago m ON m.id_metodo = pv.id_metodo
      WHERE pv.id_venta = ?
      ORDER BY pv.fecha_pago, pv.id_pago`,
    [idVenta],
  );
  return rows;
}

export async function contarPagos(conn, idVenta) {
  const [[row]] = await conn.query('SELECT COUNT(*) AS n FROM pago_venta WHERE id_venta = ?', [idVenta]);
  return row.n;
}

/** @returns {Promise<number>} id_pago nuevo */
export async function registrarPago(conn, { id_venta, id_metodo, monto_abonado, numero_cuota_actual }) {
  const [result] = await conn.query('INSERT INTO pago_venta (id_venta, id_metodo, monto_abonado, numero_cuota_actual) VALUES (?, ?, ?, ?)', [id_venta, id_metodo, monto_abonado, numero_cuota_actual]);
  return result.insertId;
}

/**
 * Suma el abono a lo pagado. La suma la hace la base (monto_pagado + ?), no JavaScript, y el CHECK
 * chk_venta_montos (monto_pagado <= monto_total) es la última barrera contra un sobrepago.
 */
export async function sumarPagado(conn, idVenta, monto) {
  await conn.query('UPDATE venta SET monto_pagado = monto_pagado + ? WHERE id_venta = ?', [monto, idVenta]);
}

export async function buscarPago(idPago, db = pool) {
  const [rows] = await db.query('SELECT id_pago, id_venta, id_metodo, monto_abonado, numero_cuota_actual, fecha_pago FROM pago_venta WHERE id_pago = ?', [idPago]);
  return rows[0] ?? null;
}

/* ---------- Métricas (RF-PAG-04) ---------- */

/**
 * Totales para los dashboards, calculados por la base con SUM/COUNT (no se traen todas las filas).
 * `idPaciente` limita a las ventas de un paciente; `hoy` es 'AAAA-MM-DD' (la fecha del consultorio).
 */
export async function resumen({ idPaciente = null, hoy }) {
  const [[totales]] = await pool.query(
    `SELECT COUNT(*) AS numero_ventas,
            IFNULL(SUM(monto_total), 0) AS total_facturado,
            IFNULL(SUM(monto_pagado), 0) AS total_recaudado,
            IFNULL(SUM(saldo_pendiente), 0) AS saldo_pendiente,
            IFNULL(SUM(estado_venta = 'PENDIENTE'), 0) AS ventas_pendientes
       FROM venta
      WHERE (? IS NULL OR id_paciente = ?)`,
    [idPaciente, idPaciente],
  );
  // Un rango [hoy, mañana) y no DATE(fecha_pago) = ?: sin una función sobre la columna, un índice en fecha_pago serviría.
  const [[hoyRow]] = await pool.query(
    `SELECT IFNULL(SUM(pv.monto_abonado), 0) AS recaudado_hoy
       FROM pago_venta pv
       JOIN venta v ON v.id_venta = pv.id_venta
      WHERE (? IS NULL OR v.id_paciente = ?) AND pv.fecha_pago >= ? AND pv.fecha_pago < ? + INTERVAL 1 DAY`,
    [idPaciente, idPaciente, hoy, hoy],
  );
  // SUM devuelve DECIMAL (número gracias a decimalNumbers); Number() deja enteros los conteos.
  return {
    ventas_pendientes: Number(totales.ventas_pendientes),
    saldo_pendiente: Number(totales.saldo_pendiente),
    recaudado_hoy: Number(hoyRow.recaudado_hoy),
    numero_ventas: Number(totales.numero_ventas),
    total_facturado: Number(totales.total_facturado),
    total_recaudado: Number(totales.total_recaudado),
  };
}

/* ---------- Métodos de pago ---------- */

export async function metodos() {
  const [rows] = await pool.query('SELECT id_metodo, nombre_metodo, descripcion FROM metodo_pago ORDER BY id_metodo');
  return rows;
}

export async function existeMetodo(idMetodo, db = pool) {
  const [[row]] = await db.query('SELECT EXISTS(SELECT 1 FROM metodo_pago WHERE id_metodo = ?) AS existe', [idMetodo]);
  return Boolean(row.existe);
}
