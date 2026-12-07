import { withTransaction } from '../config/db.js';
import { ApiError, noExiste } from '../utils/api-error.js';
import { validar, reglas, pick, aId } from '../utils/validators.js';
import { idPacienteDe, assertPuedeLeer, assertRN01, sinHistoria } from './historias.service.js';
import * as odontogramaRepo from '../repositories/odontograma.repository.js';
import * as historiaRepo from '../repositories/historia.repository.js';
import * as auditoria from '../repositories/auditoria.repository.js';

/**
 * Odontograma (RF-PAC-04, HU-04, RN-01). Mismo contrato que el mock de
 * frontend/js/services/odontograma.service.js. Leer sigue las reglas de la historia clínica; guardar y
 * eliminar exigen RN-01 (administrador u odontólogo asignado), igual que editar la historia.
 */

/** Piezas válidas en numeración FDI: permanentes 11–48 y temporales 51–85 (las mismas del frontend). */
const FDI_VALIDOS = new Set([
  ...[1, 2, 3, 4].flatMap((q) => Array.from({ length: 8 }, (_, i) => q * 10 + i + 1)),
  ...[5, 6, 7, 8].flatMap((q) => Array.from({ length: 5 }, (_, i) => q * 10 + i + 1)),
]);
export const CARAS = ['VESTIBULAR', 'LINGUAL', 'PALATINA', 'MESIAL', 'DISTAL', 'OCLUSAL', 'INCISAL'];
export const ESTADOS_TRATAMIENTO = ['PENDIENTE', 'EN_PROCESO', 'EN_OBSERVACION', 'REALIZADO', 'REEMPLAZO_REQUERIDO'];

const PIEZA_INVALIDA = 'Pieza dental no válida (numeración FDI).';

const REGLAS = {
  id_diente: [(v) => (FDI_VALIDOS.has(aId(v)) ? null : PIEZA_INVALIDA)],
  cara_diente: [(v) => (typeof v === 'string' && CARAS.includes(v) ? null : 'Cara del diente no válida.')],
  // 100 = el tamaño de odontograma.diagnostico (VARCHAR(100)): más largo, la base lo rechazaría.
  diagnostico: [reglas.requerido('Escribe el diagnóstico.'), reglas.texto(100)],
  estado_tratamiento: [(v) => (typeof v === 'string' && ESTADOS_TRATAMIENTO.includes(v) ? null : 'Estado de tratamiento no válido.')],
};

/** Hallazgos de la historia del paciente. */
export async function listar(sesion, idPacienteParam) {
  const idPaciente = idPacienteDe(idPacienteParam);
  assertPuedeLeer(sesion, idPaciente);
  if (!(await historiaRepo.buscarPorPaciente(idPaciente))) throw sinHistoria();
  return odontogramaRepo.listarPorPaciente(idPaciente);
}

/**
 * Crea o REEMPLAZA el hallazgo de esa pieza + cara (en una cara hay un solo diagnóstico vigente).
 * Devuelve { hallazgo, creado } para que el controlador responda 201 o 200.
 */
export async function guardarHallazgo(sesion, idPacienteParam, body = {}) {
  const idPaciente = idPacienteDe(idPacienteParam);
  await assertRN01(sesion, idPaciente);
  const datos = pick(body, ['id_diente', 'cara_diente', 'diagnostico', 'estado_tratamiento']);
  validar(datos, REGLAS);
  const hallazgo = { ...datos, id_diente: aId(datos.id_diente) };
  // Si la base aún no tiene el catálogo completo (falta B-11), un 400 claro en vez de un error de llave foránea.
  if (!(await odontogramaRepo.existeDiente(hallazgo.id_diente))) throw new ApiError(400, 'Revisa los datos marcados.', { code: 'VALIDATION', fields: { id_diente: PIEZA_INVALIDA } });

  return withTransaction(async (conn) => {
    // Bloquear la historia pone en fila a quien guarde en el mismo odontograma: sin esto, dos peticiones
    // simultáneas a la misma pieza + cara no encontrarían hallazgo y crearían DOS.
    const historia = await historiaRepo.bloquearPorPaciente(conn, idPaciente);
    if (!historia) throw sinHistoria();

    const existente = await odontogramaRepo.buscarEnCara(conn, historia.id_historia, hallazgo.id_diente, hallazgo.cara_diente);
    const id = existente ? existente.id_odontograma : await odontogramaRepo.crear(conn, historia.id_historia, hallazgo);
    if (existente) await odontogramaRepo.actualizar(conn, id, hallazgo);
    await auditoria.registrar(
      { idUsuario: sesion.user.id_usuario, accion: existente ? 'ACTUALIZAR' : 'CREAR', tabla: 'odontograma', detalles: `Pieza ${hallazgo.id_diente} ${hallazgo.cara_diente}: ${hallazgo.estado_tratamiento}` },
      conn,
    );
    return { hallazgo: await odontogramaRepo.buscarPorId(id, conn), creado: !existente };
  });
}

/** Elimina un hallazgo (RN-01 sobre el paciente dueño del hallazgo). */
export async function eliminarHallazgo(sesion, idParam) {
  const id = aId(idParam);
  if (!id) throw noExiste('El hallazgo');

  return withTransaction(async (conn) => {
    const registro = await odontogramaRepo.bloquearConPaciente(conn, id);
    if (!registro) throw noExiste('El hallazgo');
    await assertRN01(sesion, registro.id_paciente, conn);

    await odontogramaRepo.eliminar(conn, id);
    await auditoria.registrar({ idUsuario: sesion.user.id_usuario, accion: 'ELIMINAR', tabla: 'odontograma', detalles: `Hallazgo #${id} (pieza ${registro.id_diente})` }, conn);
    return { id_odontograma: id };
  });
}
