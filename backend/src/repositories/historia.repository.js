import { pool } from '../config/db.js';

/** Repositorio de `historia_clinica` y `consulta`: solo SQL parametrizado (RN-01 está en services/historias.service.js). */

const SELECT_HISTORIA = 'SELECT id_historia, id_paciente, antecedentes_medicos, alergias, observaciones, fecha_apertura FROM historia_clinica';

export async function buscarPorPaciente(idPaciente, db = pool) {
  const [rows] = await db.query(`${SELECT_HISTORIA} WHERE id_paciente = ?`, [idPaciente]);
  return rows[0] ?? null;
}

/**
 * Lee la historia BLOQUEANDO su fila (FOR UPDATE) hasta el fin de la transacción. Toda escritura en la
 * historia o en el odontograma del paciente pasa primero por aquí: dos odontólogos que guardan la misma
 * pieza a la vez quedan en fila, y el segundo ve el hallazgo del primero (no se duplica).
 */
export async function bloquearPorPaciente(conn, idPaciente) {
  const [rows] = await conn.query(`${SELECT_HISTORIA} WHERE id_paciente = ? FOR UPDATE`, [idPaciente]);
  return rows[0] ?? null;
}

/** Antecedentes, alergias y observaciones. `cambios` ya trae solo esas columnas (las elige el servicio). */
export async function actualizar(conn, idHistoria, cambios) {
  const columnas = Object.keys(cambios);
  if (!columnas.length) return;
  // Los nombres de columna salen de una lista fija del servicio; los valores van siempre como `?`.
  await conn.query(`UPDATE historia_clinica SET ${columnas.map((c) => `${c} = ?`).join(', ')} WHERE id_historia = ?`, [...columnas.map((c) => cambios[c]), idHistoria]);
}

/**
 * Consultas (evoluciones) del paciente, la más reciente primero, con la fecha y el odontólogo de su
 * cita: el mismo formato que `consultasDe` del mock (frontend/js/services/historias.service.js).
 */
export async function consultasDePaciente(idPaciente, db = pool) {
  const [rows] = await db.query(
    `SELECT q.id_consulta, q.id_cita, q.motivo_consulta, q.diagnostico, q.procedimiento_realizado, q.prescripcion_medica, q.fecha_consulta,
            c.fecha_hora AS fecha_cita, c.id_especialista, CONCAT(pe.nombres, ' ', pe.apellidos) AS especialista_nombre
       FROM consulta q
       JOIN cita c ON c.id_cita = q.id_cita
       JOIN especialista e ON e.id_especialista = c.id_especialista
       JOIN personal pe ON pe.id_personal = e.id_personal
      WHERE c.id_paciente = ?
      ORDER BY c.fecha_hora DESC, q.id_consulta DESC`,
    [idPaciente],
  );
  return rows;
}

export async function consultaPorCita(conn, idCita) {
  const [rows] = await conn.query('SELECT id_consulta FROM consulta WHERE id_cita = ?', [idCita]);
  return rows[0] ?? null;
}

/** @returns {Promise<number>} id_consulta nuevo */
export async function crearConsulta(conn, { id_cita, motivo_consulta, diagnostico, procedimiento_realizado, prescripcion_medica }) {
  const [result] = await conn.query(
    'INSERT INTO consulta (id_cita, motivo_consulta, diagnostico, procedimiento_realizado, prescripcion_medica) VALUES (?, ?, ?, ?, ?)',
    [id_cita, motivo_consulta, diagnostico, procedimiento_realizado, prescripcion_medica],
  );
  return result.insertId;
}

export async function buscarConsulta(idConsulta, db = pool) {
  const [rows] = await db.query(
    'SELECT id_consulta, id_cita, motivo_consulta, diagnostico, procedimiento_realizado, prescripcion_medica, fecha_consulta FROM consulta WHERE id_consulta = ?',
    [idConsulta],
  );
  return rows[0] ?? null;
}

/**
 * RN-01: ¿el odontólogo tiene o tuvo al menos una cita NO cancelada con el paciente? Eso es estar
 * "asignado" (la misma definición de `assertRN01` del mock). Una cita cancelada no cuenta: el
 * odontólogo nunca atendió al paciente.
 */
export async function especialistaAsignado(idEspecialista, idPaciente, db = pool) {
  const [[row]] = await db.query("SELECT EXISTS(SELECT 1 FROM cita WHERE id_especialista = ? AND id_paciente = ? AND estado_cita <> 'CANCELADA') AS asignado", [idEspecialista, idPaciente]);
  return Boolean(row.asignado);
}
