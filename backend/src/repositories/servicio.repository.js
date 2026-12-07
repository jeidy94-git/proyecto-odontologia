import { pool } from '../config/db.js';

/** Repositorio de `servicio` (catálogo de tratamientos): solo SQL parametrizado. */

const COLUMNAS = 'id_servicio, codigo_servicio, nombre_servicio, descripcion, precio_base, estado';

/** Columnas que el cliente puede enviar al crear o editar (estado se cambia aparte). */
export const CAMPOS = ['codigo_servicio', 'nombre_servicio', 'descripcion', 'precio_base'];

export async function buscarPorId(idServicio, db = pool) {
  const [rows] = await db.query(`SELECT ${COLUMNAS} FROM servicio WHERE id_servicio = ?`, [idServicio]);
  return rows[0] ?? null;
}

/** Varios servicios por id (los tratamientos de una venta), con su precio y estado. */
export async function buscarVarios(ids) {
  if (!ids.length) return [];
  const [rows] = await pool.query('SELECT id_servicio, nombre_servicio, precio_base, estado FROM servicio WHERE id_servicio IN (?)', [ids]);
  return rows;
}

/** Catálogo completo o solo lo que se puede agendar (ACTIVO). */
export async function listar({ soloActivos = false } = {}) {
  const [rows] = await pool.query(`SELECT ${COLUMNAS} FROM servicio ${soloActivos ? "WHERE estado = 'ACTIVO'" : ''} ORDER BY id_servicio`);
  return rows;
}

/** ¿Otro servicio ya usa ese código? (`excluirId` = el que se está editando) */
export async function codigoTomado(codigo, excluirId = 0) {
  const [[row]] = await pool.query('SELECT EXISTS(SELECT 1 FROM servicio WHERE codigo_servicio = ? AND id_servicio <> ?) AS tomado', [codigo, excluirId]);
  return Boolean(row.tomado);
}

/** @returns {Promise<number>} id_servicio nuevo */
export async function crear(conn, datos) {
  const [result] = await conn.query('INSERT INTO servicio (codigo_servicio, nombre_servicio, descripcion, precio_base) VALUES (?, ?, ?, ?)', [
    datos.codigo_servicio,
    datos.nombre_servicio,
    datos.descripcion ?? null,
    datos.precio_base,
  ]);
  return result.insertId;
}

/** `cambios` trae solo columnas de CAMPOS (las elige el servicio); los valores van siempre como `?`. */
export async function actualizar(conn, idServicio, cambios) {
  const columnas = Object.keys(cambios);
  if (!columnas.length) return;
  await conn.query(`UPDATE servicio SET ${columnas.map((c) => `${c} = ?`).join(', ')} WHERE id_servicio = ?`, [...columnas.map((c) => cambios[c]), idServicio]);
}

export async function cambiarEstado(conn, idServicio, estado) {
  await conn.query('UPDATE servicio SET estado = ? WHERE id_servicio = ?', [estado, idServicio]);
}

/** ¿Hay citas o ventas con este tratamiento? (entonces no se borra: se inactiva) */
export async function enUso(idServicio, db = pool) {
  const [[row]] = await db.query(
    `SELECT (SELECT COUNT(*) FROM cita WHERE id_servicio = ?) AS citas,
            (SELECT COUNT(*) FROM consulta_servicio WHERE id_servicio = ?) AS consultas`,
    [idServicio, idServicio],
  ).catch(async (error) => {
    // Bases sin la tabla consulta_servicio (script v2 original): solo se cuentan las citas.
    if (error.code !== 'ER_NO_SUCH_TABLE') throw error;
    return db.query('SELECT (SELECT COUNT(*) FROM cita WHERE id_servicio = ?) AS citas, 0 AS consultas', [idServicio]);
  });
  return Number(row.citas) + Number(row.consultas);
}

export async function eliminar(conn, idServicio) {
  await conn.query('DELETE FROM servicio WHERE id_servicio = ?', [idServicio]);
}
