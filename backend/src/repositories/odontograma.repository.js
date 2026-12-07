import { pool } from '../config/db.js';

/**
 * Repositorio de `odontograma`: cada fila es un hallazgo en UNA cara de UNA pieza de la historia del
 * paciente. `id_diente` es el número FDI (llave foránea a `diente`, catálogo B-11 de database/CAMBIOS.md).
 */

const SELECT_HALLAZGO = 'SELECT o.id_odontograma, o.id_historia, o.id_diente, o.cara_diente, o.diagnostico, o.estado_tratamiento, o.fecha_registro FROM odontograma o';

/** Hallazgos vigentes del paciente (los eliminados ya no están en la tabla), en el orden en que se registraron. */
export async function listarPorPaciente(idPaciente) {
  const [rows] = await pool.query(`${SELECT_HALLAZGO} JOIN historia_clinica h ON h.id_historia = o.id_historia WHERE h.id_paciente = ? ORDER BY o.id_odontograma`, [idPaciente]);
  return rows;
}

export async function buscarPorId(idOdontograma, db = pool) {
  const [rows] = await db.query(`${SELECT_HALLAZGO} WHERE o.id_odontograma = ?`, [idOdontograma]);
  return rows[0] ?? null;
}

/** Hallazgo que ya existe en esa pieza + cara de la historia (el que se reemplaza al guardar). */
export async function buscarEnCara(conn, idHistoria, idDiente, cara) {
  const [rows] = await conn.query('SELECT id_odontograma FROM odontograma WHERE id_historia = ? AND id_diente = ? AND cara_diente = ?', [idHistoria, idDiente, cara]);
  return rows[0] ?? null;
}

/** ¿La pieza está en el catálogo `diente`? (si no, el INSERT fallaría por la llave foránea) */
export async function existeDiente(idDiente, db = pool) {
  const [[row]] = await db.query('SELECT EXISTS(SELECT 1 FROM diente WHERE id_diente = ?) AS existe', [idDiente]);
  return Boolean(row.existe);
}

/** @returns {Promise<number>} id_odontograma nuevo */
export async function crear(conn, idHistoria, { id_diente, cara_diente, diagnostico, estado_tratamiento }) {
  const [result] = await conn.query('INSERT INTO odontograma (id_historia, id_diente, cara_diente, diagnostico, estado_tratamiento) VALUES (?, ?, ?, ?, ?)', [
    idHistoria,
    id_diente,
    cara_diente,
    diagnostico,
    estado_tratamiento,
  ]);
  return result.insertId;
}

/** Reemplaza el diagnóstico y el estado; la fecha pasa a ser la del cambio (como `nowSql()` en el mock). */
export async function actualizar(conn, idOdontograma, { diagnostico, estado_tratamiento }) {
  await conn.query('UPDATE odontograma SET diagnostico = ?, estado_tratamiento = ?, fecha_registro = NOW() WHERE id_odontograma = ?', [diagnostico, estado_tratamiento, idOdontograma]);
}

export async function eliminar(conn, idOdontograma) {
  await conn.query('DELETE FROM odontograma WHERE id_odontograma = ?', [idOdontograma]);
}

/** Paciente dueño del hallazgo, bloqueando el hallazgo hasta el fin de la transacción (para eliminarlo). */
export async function bloquearConPaciente(conn, idOdontograma) {
  const [rows] = await conn.query(
    'SELECT o.id_odontograma, o.id_diente, o.cara_diente, h.id_paciente FROM odontograma o JOIN historia_clinica h ON h.id_historia = o.id_historia WHERE o.id_odontograma = ? FOR UPDATE',
    [idOdontograma],
  );
  return rows[0] ?? null;
}
