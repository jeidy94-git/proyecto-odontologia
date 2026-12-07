import { pool } from '../config/db.js';

/** Repositorio de `novedad_operativa` (RF-NOV): incidencias que reporta el personal. */

const SELECT = `
  SELECT n.id_novedad, n.id_personal, n.tipo_novedad, n.descripcion, n.fecha_registro,
         CONCAT(pe.nombres, ' ', pe.apellidos) AS responsable, pe.cargo
    FROM novedad_operativa n
    JOIN personal pe ON pe.id_personal = n.id_personal`;

/** Todas (gestión) o solo las de una persona; las más recientes primero. */
export async function listar({ idPersonal = null, tipo = null } = {}) {
  const [rows] = await pool.query(`${SELECT} WHERE (? IS NULL OR n.id_personal = ?) AND (? IS NULL OR n.tipo_novedad = ?) ORDER BY n.fecha_registro DESC, n.id_novedad DESC`, [
    idPersonal,
    idPersonal,
    tipo,
    tipo,
  ]);
  return rows;
}

export async function buscarPorId(id, db = pool) {
  const [rows] = await db.query(`${SELECT} WHERE n.id_novedad = ?`, [id]);
  return rows[0] ?? null;
}

export async function crear(conn, { id_personal, tipo_novedad, descripcion }) {
  const [r] = await conn.query('INSERT INTO novedad_operativa (id_personal, tipo_novedad, descripcion) VALUES (?, ?, ?)', [id_personal, tipo_novedad, descripcion]);
  return r.insertId;
}

export async function actualizar(conn, id, { tipo_novedad, descripcion }) {
  await conn.query('UPDATE novedad_operativa SET tipo_novedad = ?, descripcion = ? WHERE id_novedad = ?', [tipo_novedad, descripcion, id]);
}

export async function eliminar(conn, id) {
  await conn.query('DELETE FROM novedad_operativa WHERE id_novedad = ?', [id]);
}
