import { pool } from '../config/db.js';

/**
 * Repositorio de `especialista`, de su ficha en `personal`, de su cuenta en `usuario` y de su `horario`.
 * El estado de un odontólogo es el de su CUENTA (usuario.estado): la tabla especialista no tiene estado.
 */

const SELECT_ESPECIALISTA = `
  SELECT e.id_especialista, e.id_personal, e.especialidad, e.registro_medico,
         CONCAT(pe.nombres, ' ', pe.apellidos) AS nombre, pe.nombres, pe.apellidos, pe.telefono,
         pe.tipo_documento, pe.numero_documento, pe.cargo, u.id_usuario, u.email, u.estado
    FROM especialista e
    JOIN personal pe ON pe.id_personal = e.id_personal
    JOIN usuario u ON u.id_usuario = pe.id_usuario`;

/** Odontólogos con su ficha de personal y el estado de su cuenta. */
export async function listar() {
  const [rows] = await pool.query(`${SELECT_ESPECIALISTA} ORDER BY e.id_especialista`);
  return rows;
}

/** Odontólogo con su nombre y el estado de su cuenta (una cuenta INACTIVA no recibe citas). */
export async function buscarPorId(idEspecialista, db = pool) {
  const [rows] = await db.query(`${SELECT_ESPECIALISTA} WHERE e.id_especialista = ?`, [idEspecialista]);
  return rows[0] ?? null;
}

/* ---------- Horarios ---------- */

const SELECT_HORARIO = `SELECT id_horario, id_especialista, dia_semana, TIME_FORMAT(hora_inicio, '%H:%i') AS hora_inicio, TIME_FORMAT(hora_fin, '%H:%i') AS hora_fin FROM horario`;

/** Todos los rangos de atención (la agenda los agrupa por odontólogo). */
export async function horarios() {
  const [rows] = await pool.query(`${SELECT_HORARIO} ORDER BY id_especialista, FIELD(dia_semana, 'Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'), hora_inicio`);
  return rows;
}

export async function horariosDe(idEspecialista, db = pool) {
  const [rows] = await db.query(`${SELECT_HORARIO} WHERE id_especialista = ? ORDER BY FIELD(dia_semana, 'Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'), hora_inicio`, [
    idEspecialista,
  ]);
  return rows;
}

/**
 * Rangos de atención de un odontólogo en un día de la semana ('Lunes'…'Domingo', los valores del
 * CHECK chk_horario_dia), ordenados por hora de inicio.
 */
export async function horariosDelDia(idEspecialista, diaSemana, db = pool) {
  const [rows] = await db.query('SELECT hora_inicio, hora_fin FROM horario WHERE id_especialista = ? AND dia_semana = ? ORDER BY hora_inicio', [idEspecialista, diaSemana]);
  return rows;
}

/** ¿El rango [inicio, fin) se cruza con otro rango del mismo día? (dos rangos se cruzan si a < d y c < b) */
export async function horarioSeCruza(conn, idEspecialista, dia, inicio, fin) {
  const [[row]] = await conn.query('SELECT EXISTS(SELECT 1 FROM horario WHERE id_especialista = ? AND dia_semana = ? AND hora_inicio < ? AND ? < hora_fin) AS cruza', [
    idEspecialista,
    dia,
    fin,
    inicio,
  ]);
  return Boolean(row.cruza);
}

export async function crearHorario(conn, idEspecialista, { dia_semana, hora_inicio, hora_fin }) {
  const [result] = await conn.query('INSERT INTO horario (id_especialista, dia_semana, hora_inicio, hora_fin) VALUES (?, ?, ?, ?)', [idEspecialista, dia_semana, hora_inicio, hora_fin]);
  return result.insertId;
}

export async function buscarHorario(idHorario, db = pool) {
  const [rows] = await db.query(`${SELECT_HORARIO} WHERE id_horario = ?`, [idHorario]);
  return rows[0] ?? null;
}

export async function eliminarHorario(conn, idHorario) {
  await conn.query('DELETE FROM horario WHERE id_horario = ?', [idHorario]);
}

/* ---------- Alta, edición y estado ---------- */

/** id del rol ESPECIALISTA (los odontólogos nuevos reciben ese rol). */
export async function idRolEspecialista(db = pool) {
  const [[row]] = await db.query("SELECT id_rol FROM rol WHERE nombre_rol = 'ESPECIALISTA'");
  return row?.id_rol ?? null;
}

/** ¿Qué datos únicos ya están tomados? → { email, documento, registro } */
export async function duplicados({ email, numero_documento, registro_medico }, excluirEspecialista = 0) {
  const [[row]] = await pool.query(
    `SELECT EXISTS(SELECT 1 FROM usuario WHERE ? IS NOT NULL AND email = ?) AS email,
            EXISTS(SELECT 1 FROM personal WHERE ? IS NOT NULL AND numero_documento = ?) AS documento,
            EXISTS(SELECT 1 FROM especialista WHERE registro_medico = ? AND id_especialista <> ?) AS registro`,
    [email ?? null, email ?? null, numero_documento ?? null, numero_documento ?? null, registro_medico, excluirEspecialista],
  );
  return { email: Boolean(row.email), documento: Boolean(row.documento), registro: Boolean(row.registro) };
}

/**
 * Crea la cuenta, la ficha de personal y el especialista. Las tres filas dependen una de otra
 * (usuario → personal → especialista): el servicio lo llama dentro de una transacción.
 * @returns {Promise<number>} id_especialista nuevo
 */
export async function crear(conn, { idRol, email, passwordHash, tipo_documento, numero_documento, nombres, apellidos, cargo, telefono, especialidad, registro_medico }) {
  const [u] = await conn.query('INSERT INTO usuario (id_rol, email, password_hash) VALUES (?, ?, ?)', [idRol, email, passwordHash]);
  const [p] = await conn.query('INSERT INTO personal (id_usuario, tipo_documento, numero_documento, nombres, apellidos, cargo, telefono) VALUES (?, ?, ?, ?, ?, ?, ?)', [
    u.insertId,
    tipo_documento,
    numero_documento,
    nombres,
    apellidos,
    cargo,
    telefono,
  ]);
  const [e] = await conn.query('INSERT INTO especialista (id_personal, especialidad, registro_medico) VALUES (?, ?, ?)', [p.insertId, especialidad, registro_medico]);
  return e.insertId;
}

/** Datos editables: nombre y teléfono (personal) y especialidad y registro (especialista). */
export async function actualizar(conn, idEspecialista, { nombres, apellidos, telefono, especialidad, registro_medico }) {
  await conn.query(
    `UPDATE especialista e JOIN personal pe ON pe.id_personal = e.id_personal
        SET pe.nombres = ?, pe.apellidos = ?, pe.telefono = ?, e.especialidad = ?, e.registro_medico = ?
      WHERE e.id_especialista = ?`,
    [nombres, apellidos, telefono, especialidad, registro_medico, idEspecialista],
  );
}

/** Activa o inactiva la CUENTA del odontólogo (sin cuenta activa no inicia sesión ni recibe citas). */
export async function cambiarEstado(conn, idEspecialista, estado) {
  await conn.query(
    `UPDATE usuario u JOIN personal pe ON pe.id_usuario = u.id_usuario JOIN especialista e ON e.id_personal = pe.id_personal
        SET u.estado = ? WHERE e.id_especialista = ?`,
    [estado, idEspecialista],
  );
}

/**
 * Bloquea la fila del odontólogo hasta el fin de la transacción (SELECT … FOR UPDATE): si otra
 * petición quiere agendar con el MISMO odontólogo, espera aquí a que esta termine. Así dos personas
 * no pueden tomar la misma franja al mismo tiempo.
 */
export async function bloquear(conn, idEspecialista) {
  await conn.query('SELECT id_especialista FROM especialista WHERE id_especialista = ? FOR UPDATE', [idEspecialista]);
}
