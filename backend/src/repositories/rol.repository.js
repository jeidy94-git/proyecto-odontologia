import { pool } from '../config/db.js';

/** Repositorio de `rol`, `permiso` y `rol_permiso` (HU-01, RN-03): solo SQL parametrizado. */

const SELECT_ROL = 'SELECT id_rol, nombre_rol, descripcion, estado FROM rol';

/** Nombre visible de cada usuario: su ficha de personal o de paciente; si no tiene, el correo. */
const SELECT_USUARIO = `
  SELECT u.id_usuario, u.id_rol, u.email, u.estado,
         COALESCE(CONCAT(pe.nombres, ' ', pe.apellidos), CONCAT(pa.nombres, ' ', pa.apellidos), u.email) AS nombre
    FROM usuario u
    LEFT JOIN personal pe ON pe.id_usuario = u.id_usuario
    LEFT JOIN paciente pa ON pa.id_usuario = u.id_usuario`;

export async function listar() {
  const [rows] = await pool.query(`${SELECT_ROL} ORDER BY id_rol`);
  return rows;
}

export async function buscarPorId(idRol, db = pool) {
  const [rows] = await db.query(`${SELECT_ROL} WHERE id_rol = ?`, [idRol]);
  return rows[0] ?? null;
}

/** Bloquea el rol hasta el fin de la transacción: dos cambios simultáneos al mismo rol van en fila. */
export async function bloquear(conn, idRol) {
  const [rows] = await conn.query(`${SELECT_ROL} WHERE id_rol = ? FOR UPDATE`, [idRol]);
  return rows[0] ?? null;
}

/** { id_rol: ['CREAR_CITA', …] } de todos los roles, o de uno solo. */
export async function permisosPorRol(idRol = null, db = pool) {
  const [rows] = await db.query(
    `SELECT rp.id_rol, p.nombre_permiso FROM rol_permiso rp JOIN permiso p ON p.id_permiso = rp.id_permiso
      WHERE (? IS NULL OR rp.id_rol = ?) ORDER BY p.id_permiso`,
    [idRol, idRol],
  );
  return rows;
}

/** Usuarios de todos los roles, o de uno solo, con su nombre visible. */
export async function usuariosPorRol(idRol = null, db = pool) {
  const [rows] = await db.query(`${SELECT_USUARIO} WHERE (? IS NULL OR u.id_rol = ?) ORDER BY nombre`, [idRol, idRol]);
  return rows;
}

/** Catálogo de permisos (las casillas del formulario). */
export async function permisos() {
  const [rows] = await pool.query('SELECT id_permiso, nombre_permiso, descripcion FROM permiso ORDER BY id_permiso');
  return rows;
}

/** ids de los permisos con esos nombres (los que no existen simplemente no aparecen). */
export async function idsDePermisos(nombres, db = pool) {
  if (!nombres.length) return [];
  const [rows] = await db.query('SELECT id_permiso, nombre_permiso FROM permiso WHERE nombre_permiso IN (?)', [nombres]);
  return rows;
}

/**
 * ¿Otro rol ya se llama así? La intercalación utf8mb4_general_ci de la columna ignora mayúsculas y
 * tildes: "Auxiliar" y "auxiliar" son el mismo nombre (y la llave UNIQUE de nombre_rol también lo cree así).
 */
export async function nombreTomado(nombre, excluirId = 0) {
  const [[row]] = await pool.query('SELECT EXISTS(SELECT 1 FROM rol WHERE nombre_rol = ? AND id_rol <> ?) AS tomado', [nombre, excluirId]);
  return Boolean(row.tomado);
}

/** @returns {Promise<number>} id_rol nuevo */
export async function crear(conn, { nombre, descripcion }) {
  const [result] = await conn.query('INSERT INTO rol (nombre_rol, descripcion) VALUES (?, ?)', [nombre, descripcion]);
  return result.insertId;
}

export async function actualizar(conn, idRol, { nombre, descripcion }) {
  await conn.query('UPDATE rol SET nombre_rol = ?, descripcion = ? WHERE id_rol = ?', [nombre, descripcion, idRol]);
}

/** Reemplaza la matriz del rol: borra sus permisos y vuelve a insertar los elegidos (misma transacción). */
export async function reemplazarPermisos(conn, idRol, idsPermiso) {
  await conn.query('DELETE FROM rol_permiso WHERE id_rol = ?', [idRol]);
  if (idsPermiso.length) await conn.query('INSERT INTO rol_permiso (id_rol, id_permiso) VALUES ?', [idsPermiso.map((id) => [idRol, id])]);
}

export async function cambiarEstado(conn, idRol, estado) {
  await conn.query('UPDATE rol SET estado = ? WHERE id_rol = ?', [estado, idRol]);
}

/** RN-03: inactiva en cascada los usuarios ACTIVOS del rol. Devuelve cuántos cambiaron. */
export async function inactivarUsuarios(conn, idRol) {
  const [result] = await conn.query("UPDATE usuario SET estado = 'INACTIVO' WHERE id_rol = ? AND estado = 'ACTIVO'", [idRol]);
  return result.affectedRows;
}
