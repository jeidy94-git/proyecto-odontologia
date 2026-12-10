import { pool } from '../config/db.js';

/**
 * Repositorio de `usuario` (con su rol, su ficha de personal o de paciente y sus permisos).
 * Un repositorio SOLO habla con la base: no valida, no decide permisos y no arma respuestas
 * (eso es de services/auth.service.js).
 */

/** Cuenta para el login, incluido el hash. Solo esta consulta y `bloquearPerfil` (cambio de contraseña) leen `password_hash`. */
export async function buscarPorEmail(email) {
  const [rows] = await pool.query(
    `SELECT u.id_usuario, u.password_hash, u.estado, r.estado AS rol_estado
       FROM usuario u
       JOIN rol r ON r.id_rol = u.id_rol
      WHERE u.email = ?`,
    [email],
  );
  return rows[0] ?? null;
}

/**
 * Datos de la sesión de un usuario: cuenta, rol, ficha (personal o paciente) y los permisos de su
 * rol, leídos de `rol_permiso` (la matriz corregida en B-03). Devuelve la fila tal cual o null.
 */
export async function buscarSesion(idUsuario) {
  const [rows] = await pool.query(
    `SELECT u.id_usuario, u.email, u.estado, r.nombre_rol AS rol, r.estado AS rol_estado,
            pe.id_personal, pe.nombres AS personal_nombres, pe.apellidos AS personal_apellidos, pe.cargo,
            es.id_especialista,
            pa.id_paciente, pa.nombres AS paciente_nombres, pa.apellidos AS paciente_apellidos,
            (SELECT GROUP_CONCAT(p.nombre_permiso ORDER BY p.nombre_permiso)
               FROM rol_permiso rp
               JOIN permiso p ON p.id_permiso = rp.id_permiso
              WHERE rp.id_rol = u.id_rol) AS permisos
       FROM usuario u
       JOIN rol r ON r.id_rol = u.id_rol
       LEFT JOIN personal pe ON pe.id_usuario = u.id_usuario
       LEFT JOIN especialista es ON es.id_personal = pe.id_personal
       LEFT JOIN paciente pa ON pa.id_usuario = u.id_usuario
      WHERE u.id_usuario = ?`,
    [idUsuario],
  );
  return rows[0] ?? null;
}

/* ---------- Administración de cuentas (GESTIONAR_USUARIOS) ---------- */

/** Cuentas con su rol y nombre visible (ficha de personal o de paciente). Nunca devuelve el hash. */
export async function listar({ idRol = null } = {}) {
  const [rows] = await pool.query(
    `SELECT u.id_usuario, u.email, u.estado, u.id_rol, r.nombre_rol AS rol, r.estado AS rol_estado,
            COALESCE(CONCAT(pe.nombres, ' ', pe.apellidos), CONCAT(pa.nombres, ' ', pa.apellidos), u.email) AS nombre
       FROM usuario u
       JOIN rol r ON r.id_rol = u.id_rol
       LEFT JOIN personal pe ON pe.id_usuario = u.id_usuario
       LEFT JOIN paciente pa ON pa.id_usuario = u.id_usuario
      WHERE (? IS NULL OR u.id_rol = ?)
      ORDER BY r.id_rol, nombre`,
    [idRol, idRol],
  );
  return rows;
}

export async function cambiarEstado(conn, idUsuario, estado) {
  await conn.query('UPDATE usuario SET estado = ? WHERE id_usuario = ?', [estado, idUsuario]);
}

/* ---------- Perfil propio (GET/PUT /api/auth/perfil) ---------- */

const SQL_PERFIL = `
  SELECT u.id_usuario, u.email, r.nombre_rol AS rol,
         pe.id_personal, pe.nombres AS personal_nombres, pe.apellidos AS personal_apellidos, pe.telefono AS personal_telefono, pe.cargo,
         es.id_especialista,
         pa.id_paciente, pa.nombres AS paciente_nombres, pa.apellidos AS paciente_apellidos, pa.telefono AS paciente_telefono
    FROM usuario u
    JOIN rol r ON r.id_rol = u.id_rol
    LEFT JOIN personal pe ON pe.id_usuario = u.id_usuario
    LEFT JOIN especialista es ON es.id_personal = pe.id_personal
    LEFT JOIN paciente pa ON pa.id_usuario = u.id_usuario
   WHERE u.id_usuario = ?`;

/** Cuenta y ficha (personal o paciente) del usuario, sin el hash. */
export async function buscarPerfil(idUsuario, db = pool) {
  const [rows] = await db.query(SQL_PERFIL, [idUsuario]);
  return rows[0] ?? null;
}

/**
 * Lo mismo con el hash, bloqueando la cuenta hasta el fin de la transacción (SELECT … FOR UPDATE):
 * dos guardados simultáneos del mismo perfil se revisan en fila.
 */
export async function bloquearPerfil(conn, idUsuario) {
  const [[cuenta]] = await conn.query('SELECT password_hash FROM usuario WHERE id_usuario = ? FOR UPDATE', [idUsuario]);
  if (!cuenta) return null;
  return { ...(await buscarPerfil(idUsuario, conn)), password_hash: cuenta.password_hash };
}

/** ¿El correo ya es de OTRA cuenta (usuario) o de OTRO paciente (paciente.email)? */
export async function correoTomado(email, idUsuario, idPaciente, db = pool) {
  const [[row]] = await db.query(
    `SELECT EXISTS(SELECT 1 FROM usuario WHERE email = ? AND id_usuario <> ?) AS usuario,
            EXISTS(SELECT 1 FROM paciente WHERE email = ? AND id_paciente <> ?) AS paciente`,
    [email, idUsuario, email, idPaciente ?? 0],
  );
  return Boolean(row.usuario || row.paciente);
}

export async function actualizarCuenta(conn, idUsuario, { email, passwordHash = null }) {
  await conn.query('UPDATE usuario SET email = ?, password_hash = COALESCE(?, password_hash) WHERE id_usuario = ?', [email, passwordHash, idUsuario]);
}

export async function actualizarFichaPersonal(conn, idPersonal, { nombres, apellidos, telefono }) {
  await conn.query('UPDATE personal SET nombres = ?, apellidos = ?, telefono = ? WHERE id_personal = ?', [nombres, apellidos, telefono, idPersonal]);
}

/** El paciente guarda también su correo: se mantiene igual al de la cuenta. */
export async function actualizarFichaPaciente(conn, idPaciente, { nombres, apellidos, telefono, email }) {
  await conn.query('UPDATE paciente SET nombres = ?, apellidos = ?, telefono = ?, email = ? WHERE id_paciente = ?', [nombres, apellidos, telefono, email, idPaciente]);
}
