import { withTransaction } from '../config/db.js';
import { ApiError, forbidden, noExiste } from '../utils/api-error.js';
import { PERMISOS, puede } from '../utils/permisos.js';
import { validar, reglas, pick, aId } from '../utils/validators.js';
import * as historiaRepo from '../repositories/historia.repository.js';
import * as pacienteRepo from '../repositories/paciente.repository.js';
import * as citaRepo from '../repositories/cita.repository.js';
import * as auditoria from '../repositories/auditoria.repository.js';

/**
 * Historia clínica (RF-PAC-04/05, HU-04, RN-01). Mismo contrato que el mock de
 * frontend/js/services/historias.service.js: mismas validaciones, mismos códigos de error y mismo formato.
 * `sesion` es { user, permisos } del usuario que hace la petición (lo deja verifyToken).
 *
 * Leer y escribir tienen reglas distintas:
 *   - LEER: el propio paciente, o el personal con VER_HISTORIA_CLINICA.
 *   - ESCRIBIR (RN-01): el administrador o el odontólogo ASIGNADO al paciente. Tener el permiso
 *     EDITAR_HISTORIA_CLINICA (lo revisa la ruta) no basta: un odontólogo no edita la historia de un
 *     paciente que nunca ha atendido.
 */

/* ------------------------------------------------------------------ */
/* Reglas compartidas con el odontograma                               */
/* ------------------------------------------------------------------ */

/** El id de la URL: '12' → 12. Un id con mal formato no puede existir: 404, igual que uno que no está. */
export function idPacienteDe(valor) {
  const id = aId(valor);
  if (!id) throw noExiste('El paciente');
  return id;
}

/** Leer: el propio paciente, o quien tenga VER_HISTORIA_CLINICA. */
export function assertPuedeLeer(sesion, idPaciente) {
  if (sesion.user.rol === 'PACIENTE') {
    if (sesion.user.id_paciente !== idPaciente) throw forbidden('Solo puedes consultar tu propia información.');
    return;
  }
  if (!puede(sesion, PERMISOS.VER_HISTORIA_CLINICA)) throw forbidden('No tienes permiso para ver historias clínicas.');
}

/**
 * RN-01: solo el ADMINISTRADOR o el odontólogo ASIGNADO escriben en la historia (y en el odontograma).
 * "Asignado" = tiene o tuvo al menos una cita no cancelada con el paciente. Se pregunta a la base en
 * cada petición: si mañana le agendan al paciente, ese mismo día el odontólogo ya puede atenderlo.
 * `db` permite hacer la consulta dentro de una transacción.
 */
export async function assertRN01(sesion, idPaciente, db) {
  if (sesion.user.rol === 'ADMINISTRADOR') return;
  const asignado = sesion.user.rol === 'ESPECIALISTA' && Boolean(sesion.user.id_especialista) && (await historiaRepo.especialistaAsignado(sesion.user.id_especialista, idPaciente, db));
  if (!asignado) throw forbidden('Solo el odontólogo asignado o el administrador pueden editar esta historia clínica (RN-01).');
}

/** La historia del paciente, o 404 con el mismo mensaje de `historiaDe` del mock. */
export const sinHistoria = () => new ApiError(404, 'El paciente no tiene historia clínica.', { code: 'NOT_FOUND' });

/* ------------------------------------------------------------------ */
/* Consultar                                                           */
/* ------------------------------------------------------------------ */

/** Historia + sus consultas (la más reciente primero), con la fecha y el odontólogo de cada cita. */
export async function obtener(sesion, idPacienteParam) {
  const idPaciente = idPacienteDe(idPacienteParam);
  assertPuedeLeer(sesion, idPaciente);
  if (!(await pacienteRepo.buscarPorId(idPaciente))) throw noExiste('El paciente');

  const historia = await historiaRepo.buscarPorPaciente(idPaciente);
  if (!historia) throw sinHistoria();
  return { ...historia, consultas: await historiaRepo.consultasDePaciente(idPaciente) };
}

/* ------------------------------------------------------------------ */
/* Antecedentes (RN-01)                                                */
/* ------------------------------------------------------------------ */

const CAMPOS_HISTORIA = ['antecedentes_medicos', 'alergias', 'observaciones'];
const REGLAS_HISTORIA = Object.fromEntries(CAMPOS_HISTORIA.map((campo) => [campo, [reglas.texto(2000)]]));

/** Antecedentes médicos, alergias y observaciones. Solo cambia lo que llega; lo demás se ignora. */
export async function actualizar(sesion, idPacienteParam, body = {}) {
  const idPaciente = idPacienteDe(idPacienteParam);
  await assertRN01(sesion, idPaciente);
  const cambios = pick(body, CAMPOS_HISTORIA);
  validar(cambios, REGLAS_HISTORIA);

  return withTransaction(async (conn) => {
    const historia = await historiaRepo.bloquearPorPaciente(conn, idPaciente);
    if (!historia) throw sinHistoria();
    await historiaRepo.actualizar(conn, historia.id_historia, cambios);
    await auditoria.registrar({ idUsuario: sesion.user.id_usuario, accion: 'ACTUALIZAR', tabla: 'historia_clinica', detalles: `Historia #${historia.id_historia}: ${Object.keys(cambios).join(', ')}` }, conn);
    return { ...(await historiaRepo.buscarPorPaciente(idPaciente, conn)), consultas: await historiaRepo.consultasDePaciente(idPaciente, conn) };
  });
}

/* ------------------------------------------------------------------ */
/* Registrar consulta / evolución (RN-01)                              */
/* ------------------------------------------------------------------ */

const CAMPOS_CONSULTA = ['id_cita', 'motivo_consulta', 'diagnostico', 'procedimiento_realizado', 'prescripcion_medica'];

const REGLAS_CONSULTA = {
  id_cita: [reglas.requerido(), reglas.id()],
  motivo_consulta: [reglas.requerido(), reglas.texto(255)],
  diagnostico: [reglas.requerido('Escribe el diagnóstico.'), reglas.texto(2000)],
  procedimiento_realizado: [reglas.requerido('Describe el procedimiento realizado.'), reglas.texto(2000)],
  prescripcion_medica: [reglas.texto(2000)],
};

/** Una consulta se registra sobre una cita que se está atendiendo (o ya se completó sin su nota). */
const ESTADOS_CON_CONSULTA = ['PROGRAMADA', 'COMPLETADA'];

/**
 * Registra la atención de una cita del paciente y la deja COMPLETADA, todo en una transacción:
 * la consulta, el cambio de estado de la cita y la auditoría se guardan juntos o no se guarda nada.
 *
 * RN-01 aquí es doble: el odontólogo debe estar asignado al paciente Y ser el de ESA cita (no se
 * registra la evolución de una cita que atendió un colega). El administrador puede siempre.
 */
export async function registrarConsulta(sesion, idPacienteParam, body = {}) {
  const idPaciente = idPacienteDe(idPacienteParam);
  const datos = pick(body, CAMPOS_CONSULTA);
  validar(datos, REGLAS_CONSULTA);
  const consulta = { ...datos, id_cita: aId(datos.id_cita), prescripcion_medica: datos.prescripcion_medica || null };

  return withTransaction(async (conn) => {
    // La cita queda bloqueada: dos registros simultáneos de la misma cita no pasan los dos la revisión.
    const cita = await citaRepo.bloquearParaEstado(conn, consulta.id_cita);
    if (!cita) throw noExiste('La cita');
    if (cita.id_paciente !== idPaciente) throw new ApiError(400, 'Revisa los datos marcados.', { code: 'VALIDATION', fields: { id_cita: 'La cita no es de este paciente.' } });

    await assertRN01(sesion, idPaciente, conn);
    if (sesion.user.rol === 'ESPECIALISTA' && cita.id_especialista !== sesion.user.id_especialista) throw forbidden('Solo el odontólogo de la cita puede registrar la consulta.');
    if (await historiaRepo.consultaPorCita(conn, cita.id_cita)) throw new ApiError(409, 'Esa cita ya tiene una consulta registrada.', { code: 'DUPLICATE' });
    if (!ESTADOS_CON_CONSULTA.includes(cita.estado_cita)) throw new ApiError(409, 'La cita debe estar programada para registrar la consulta.', { code: 'NOT_EDITABLE' });

    const id = await historiaRepo.crearConsulta(conn, consulta);
    const completo = cita.estado_cita === 'PROGRAMADA';
    if (completo) await citaRepo.actualizarEstado(conn, cita.id_cita, 'COMPLETADA');
    await auditoria.registrar(
      { idUsuario: sesion.user.id_usuario, accion: 'CREAR', tabla: 'consulta', detalles: `Consulta #${id} de la cita #${cita.id_cita}${completo ? ' (cita PROGRAMADA → COMPLETADA)' : ''}` },
      conn,
    );
    return historiaRepo.buscarConsulta(id, conn);
  });
}
