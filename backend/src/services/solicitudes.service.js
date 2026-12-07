import { ApiError, noExiste } from '../utils/api-error.js';
import { validar, reglas, aId, hoyIso, esFechaReal } from '../utils/validators.js';
import * as solicitudRepo from '../repositories/solicitud.repository.js';
import * as auditoria from '../repositories/auditoria.repository.js';

/**
 * Solicitud de valoración desde la landing (pública, sin token). Solo registra los datos de contacto en
 * `solicitud_web`: no ocupa franjas ni aplica RN-02, porque aún no hay odontólogo ni hora. Recepción
 * confirma por teléfono y agenda la cita real en POST /api/citas.
 */

/** Las opciones de los <select> del modal "Agendar valoración" de index.html. */
export const ESPECIALIDADES = ['Valoración general', 'Ortodoncia', 'Estética dental', 'Implantología', 'Endodoncia', 'Periodoncia', 'Odontopediatría'];
export const SEDES = ['Bogotá · Chapinero', 'Bogotá · Usaquén', 'Medellín · El Poblado', 'Cali · Granada', 'Barranquilla · Alto Prado'];
const ESTADOS = ['PENDIENTE_LLAMADA', 'AGENDADA', 'DESCARTADA'];

const REGLAS = {
  nombre: [reglas.requerido('Escribe tu nombre.'), reglas.texto(100), (v) => (String(v).trim().length < 3 ? 'El nombre debe tener entre 3 y 100 caracteres.' : null)],
  telefono: [reglas.requerido('Escribe tu teléfono.'), reglas.texto(20), (v) => (/^\+?\d{7,15}$/.test(String(v).replace(/[\s()-]/g, '')) ? null : 'El teléfono debe tener entre 7 y 15 dígitos.')],
  fecha: [
    reglas.requerido('Elige una fecha.'),
    (v) => (typeof v === 'string' && esFechaReal(v.trim()) ? null : 'La fecha no es válida (AAAA-MM-DD).'),
    (v) => (v.trim() < hoyIso() ? 'La fecha preferida no puede ser anterior a hoy.' : null),
  ],
  especialidad: [reglas.requerido('Selecciona una especialidad.'), reglas.texto(50), reglas.unoDe(ESPECIALIDADES, 'Selecciona una especialidad de la lista.')],
  sede: [reglas.requerido('Selecciona una sede.'), reglas.texto(50), reglas.unoDe(SEDES, 'Selecciona una sede de la lista.')],
};

/** { nombre, telefono, fecha, especialidad, sede } → solicitud guardada | 400 */
export async function registrar(body = {}) {
  const datos = Object.fromEntries(Object.keys(REGLAS).map((campo) => [campo, typeof body[campo] === 'string' ? body[campo].trim() : body[campo]]));
  try {
    validar(datos, REGLAS);
  } catch (error) {
    throw new ApiError(400, 'Revisa los datos de la solicitud.', { code: 'VALIDATION', fields: error.fields });
  }
  const id = await solicitudRepo.crear(datos);
  await auditoria.registrar({ accion: 'SOLICITUD_WEB', tabla: 'solicitud_web', detalles: `Solicitud #${id} (${datos.especialidad}, ${datos.sede})` });
  return solicitudRepo.buscarPorId(id);
}

/** Recepción: listado de solicitudes (?estado=PENDIENTE_LLAMADA). */
export async function listar({ estado } = {}) {
  validar({ estado }, { estado: [reglas.texto(20), reglas.unoDe(ESTADOS, 'Estado no válido.')] });
  return solicitudRepo.listar({ estado: estado || null });
}

/** Recepción marca la solicitud como AGENDADA (ya creó la cita) o DESCARTADA. */
export async function cambiarEstado(sesion, idParam, body = {}) {
  const id = aId(idParam);
  validar(body, { estado: [reglas.requerido('Indica el estado.'), reglas.texto(20), reglas.unoDe(ESTADOS, 'Estado no válido.')] });
  if (!id || !(await solicitudRepo.cambiarEstado(id, body.estado.trim()))) throw noExiste('La solicitud');
  await auditoria.registrar({ idUsuario: sesion.user.id_usuario, accion: `SOLICITUD_${body.estado.trim()}`, tabla: 'solicitud_web', detalles: `Solicitud #${id}` });
  return solicitudRepo.buscarPorId(id);
}
