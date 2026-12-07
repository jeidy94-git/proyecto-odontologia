import { pool } from '../config/db.js';

/**
 * Repositorio de `solicitud_web` (B-12 de database/CAMBIOS.md): las solicitudes de valoración que llegan
 * desde el modal "Agendar valoración" de la landing, sin sesión.
 */

const COLUMNAS = "id_solicitud, nombre, telefono, DATE_FORMAT(fecha_preferida, '%Y-%m-%d') AS fecha, especialidad, sede, estado, fecha_creacion";

/** @returns {Promise<number>} id_solicitud nuevo */
export async function crear({ nombre, telefono, fecha, especialidad, sede }) {
  const [result] = await pool.query('INSERT INTO solicitud_web (nombre, telefono, fecha_preferida, especialidad, sede) VALUES (?, ?, ?, ?, ?)', [
    nombre,
    telefono,
    fecha,
    especialidad,
    sede,
  ]);
  return result.insertId;
}

export async function buscarPorId(id) {
  const [rows] = await pool.query(`SELECT ${COLUMNAS} FROM solicitud_web WHERE id_solicitud = ?`, [id]);
  return rows[0] ?? null;
}

/** Para recepción: las más recientes primero; `estado` opcional. */
export async function listar({ estado = null } = {}) {
  const [rows] = await pool.query(`SELECT ${COLUMNAS} FROM solicitud_web WHERE (? IS NULL OR estado = ?) ORDER BY fecha_creacion DESC, id_solicitud DESC`, [estado, estado]);
  return rows;
}

export async function cambiarEstado(id, estado) {
  const [result] = await pool.query('UPDATE solicitud_web SET estado = ? WHERE id_solicitud = ?', [estado, id]);
  return result.affectedRows > 0;
}
