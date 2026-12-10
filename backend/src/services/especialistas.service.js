import bcrypt from 'bcryptjs';
import { withTransaction } from '../config/db.js';
import { ApiError, noExiste } from '../utils/api-error.js';
import { validar, reglas, pick, aId } from '../utils/validators.js';
import { aMinutos } from './agenda.js';
import * as especialistaRepo from '../repositories/especialista.repository.js';
import * as auditoria from '../repositories/auditoria.repository.js';

/**
 * Odontólogos (RF-ESP). Leer: cualquier sesión (la agenda los necesita con sus horarios).
 * Crear, editar, activar/inactivar y gestionar horarios: GESTIONAR_ESPECIALISTAS (lo revisa la ruta).
 *
 * Un odontólogo son TRES filas: su cuenta (usuario, rol ESPECIALISTA), su ficha (personal) y sus datos
 * profesionales (especialista). Se crean juntas en una transacción: o quedan las tres o ninguna.
 */

const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const HORA_RE = /^([01]\d|2[0-3]):([0-5]\d)(:00)?$/;

/** Misma regla que el formulario: mín. 8 caracteres con mayúscula, minúscula, número y símbolo. */
export const PASSWORD_RE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,72}$/;

const REGLAS_EDITAR = {
  nombres: [reglas.requerido(), reglas.texto(100)],
  apellidos: [reglas.requerido(), reglas.texto(100)],
  telefono: [reglas.requerido(), reglas.texto(20), reglas.telefono()],
  especialidad: [reglas.requerido('Escribe la especialidad.'), reglas.texto(100)],
  registro_medico: [reglas.requerido('Escribe el registro médico.'), reglas.texto(50)],
};

const REGLAS_NUEVO = {
  ...REGLAS_EDITAR,
  tipo_documento: [reglas.requerido(), reglas.texto(10), reglas.unoDe(['CC', 'CE', 'PA', 'TI'], 'Tipo de documento no válido.')],
  numero_documento: [reglas.requerido(), reglas.texto(20), reglas.documento()],
  email: [reglas.requerido(), reglas.texto(100), reglas.email()],
  password: [reglas.requerido('Escribe una contraseña.'), reglas.patron(PASSWORD_RE, 'Mín. 8 caracteres con mayúscula, minúscula, número y símbolo.')],
};

function idDe(valor) {
  const id = aId(valor);
  if (!id) throw noExiste('El odontólogo');
  return id;
}

/** Odontólogos, cada uno con `horarios: [...]` (RN-02: de ahí salen las franjas de la agenda). */
/**
 * Equipo para la página pública (landing, sin sesión): SOLO nombre, especialidad y horario de los
 * odontólogos activos. Nada de documento, teléfono, correo ni registro médico.
 */
export async function publicos() {
  const activos = await listar({ soloActivos: true });
  return activos.map((e) => ({
    id_especialista: e.id_especialista,
    nombre: e.nombre,
    especialidad: e.especialidad,
    horarios: e.horarios.map(({ dia_semana, hora_inicio, hora_fin }) => ({ dia_semana, hora_inicio, hora_fin })),
  }));
}

export async function listar({ soloActivos } = {}) {
  const [lista, horarios] = await Promise.all([especialistaRepo.listar(), especialistaRepo.horarios()]);
  return lista
    .filter((e) => !(soloActivos === 'true' || soloActivos === true) || e.estado === 'ACTIVO')
    .map((e) => ({ ...e, horarios: horarios.filter((h) => h.id_especialista === e.id_especialista) }));
}

export async function obtener(idParam, db) {
  const id = idDe(idParam);
  const especialista = await especialistaRepo.buscarPorId(id, db);
  if (!especialista) throw noExiste('El odontólogo');
  return { ...especialista, horarios: await especialistaRepo.horariosDe(id, db) };
}

/** 409 con los campos repetidos (correo, documento o registro médico). */
async function assertSinDuplicados(datos, excluirEspecialista = 0) {
  const dup = await especialistaRepo.duplicados(datos, excluirEspecialista);
  const fields = {};
  if (dup.email) fields.email = 'Ese correo ya tiene una cuenta.';
  if (dup.documento) fields.numero_documento = 'Ya hay personal registrado con ese documento.';
  if (dup.registro) fields.registro_medico = 'Ese registro médico ya está registrado.';
  if (Object.keys(fields).length) throw new ApiError(409, 'Hay datos que ya están registrados.', { code: 'DUPLICATE', fields });
}

export async function crear(sesion, body = {}) {
  const datos = pick(body, Object.keys(REGLAS_NUEVO));
  validar(datos, REGLAS_NUEVO);
  datos.email = datos.email.toLowerCase();
  await assertSinDuplicados(datos);

  const idRol = await especialistaRepo.idRolEspecialista();
  if (!idRol) throw new ApiError(500, 'No existe el rol ESPECIALISTA en la base de datos.', { code: 'MISSING_ROLE' });
  // bcrypt costo 10: el mismo de los usuarios semilla (CHECK chk_usuario_password_bcrypt).
  const passwordHash = await bcrypt.hash(body.password, 10);

  return withTransaction(async (conn) => {
    const id = await especialistaRepo.crear(conn, { ...datos, idRol, passwordHash, cargo: datos.especialidad.slice(0, 50) });
    await auditoria.registrar({ idUsuario: sesion.user.id_usuario, accion: 'CREAR', tabla: 'especialista', detalles: `Odontólogo #${id} ${datos.nombres} ${datos.apellidos} (${datos.email})` }, conn);
    return obtener(id, conn);
  });
}

export async function actualizar(sesion, idParam, body = {}) {
  const id = idDe(idParam);
  const datos = pick(body, Object.keys(REGLAS_EDITAR));
  validar(datos, REGLAS_EDITAR);
  if (!(await especialistaRepo.buscarPorId(id))) throw noExiste('El odontólogo');
  await assertSinDuplicados({ registro_medico: datos.registro_medico }, id);

  return withTransaction(async (conn) => {
    await especialistaRepo.actualizar(conn, id, datos);
    await auditoria.registrar({ idUsuario: sesion.user.id_usuario, accion: 'ACTUALIZAR', tabla: 'especialista', detalles: `Odontólogo #${id}` }, conn);
    return obtener(id, conn);
  });
}

/** PATCH /:id/estado { estado } → activa o inactiva la cuenta del odontólogo. */
export async function cambiarEstado(sesion, idParam, body = {}) {
  const id = idDe(idParam);
  validar(body, { estado: [reglas.requerido('Indica el estado.'), reglas.texto(20), reglas.unoDe(['ACTIVO', 'INACTIVO'], 'Estado no válido.')] });
  const estado = body.estado.trim();

  return withTransaction(async (conn) => {
    const actual = await especialistaRepo.buscarPorId(id, conn);
    if (!actual) throw noExiste('El odontólogo');
    await especialistaRepo.cambiarEstado(conn, id, estado);
    await auditoria.registrar({ idUsuario: sesion.user.id_usuario, accion: `ESPECIALISTA_${estado}`, tabla: 'usuario', detalles: `Odontólogo #${id}: ${actual.estado} → ${estado}` }, conn);
    return obtener(id, conn);
  });
}

/* ---------- Horarios (RN-02) ---------- */

const REGLAS_HORARIO = {
  dia_semana: [reglas.requerido('Elige el día.'), reglas.texto(15), reglas.unoDe(DIAS, 'Día no válido.')],
  hora_inicio: [reglas.requerido('Elige la hora de inicio.'), reglas.patron(HORA_RE, 'Hora no válida (HH:MM).')],
  hora_fin: [reglas.requerido('Elige la hora de fin.'), reglas.patron(HORA_RE, 'Hora no válida (HH:MM).')],
};

/**
 * Agrega un rango de atención. Reglas: inicio < fin, en franjas de 30 minutos (:00 o :30) y sin
 * cruzarse con otro rango del mismo día (la agenda no sabría a cuál pertenece una franja).
 */
export async function agregarHorario(sesion, idParam, body = {}) {
  const id = idDe(idParam);
  const datos = pick(body, Object.keys(REGLAS_HORARIO));
  validar(datos, REGLAS_HORARIO, (d, fields) => {
    if (fields.hora_inicio || fields.hora_fin) return {};
    const [a, b] = [aMinutos(d.hora_inicio), aMinutos(d.hora_fin)];
    if (a % 30 || b % 30) return { hora_inicio: 'Usa horas en punto o y media (franjas de 30 minutos).' };
    return a < b ? {} : { hora_fin: 'La hora de fin debe ser posterior a la de inicio.' };
  });
  const horario = { dia_semana: datos.dia_semana, hora_inicio: datos.hora_inicio.slice(0, 5), hora_fin: datos.hora_fin.slice(0, 5) };

  return withTransaction(async (conn) => {
    if (!(await especialistaRepo.buscarPorId(id, conn))) throw noExiste('El odontólogo');
    await especialistaRepo.bloquear(conn, id); // dos administradores agregando a la vez quedan en fila
    if (await especialistaRepo.horarioSeCruza(conn, id, horario.dia_semana, horario.hora_inicio, horario.hora_fin)) {
      throw new ApiError(409, 'Ese rango se cruza con otro horario del mismo día.', { code: 'OVERLAP', fields: { hora_inicio: 'Se cruza con otro rango de ese día.' } });
    }
    const idHorario = await especialistaRepo.crearHorario(conn, id, horario);
    await auditoria.registrar(
      { idUsuario: sesion.user.id_usuario, accion: 'CREAR', tabla: 'horario', detalles: `Odontólogo #${id}: ${horario.dia_semana} ${horario.hora_inicio}–${horario.hora_fin}` },
      conn,
    );
    return { horario: await especialistaRepo.buscarHorario(idHorario, conn), especialista: await obtener(id, conn) };
  });
}

/** Quita un rango. Las citas ya agendadas en él se conservan (solo deja de ofrecerse para nuevas citas). */
export async function quitarHorario(sesion, idHorarioParam) {
  const idHorario = aId(idHorarioParam);
  if (!idHorario) throw noExiste('El horario');
  return withTransaction(async (conn) => {
    const horario = await especialistaRepo.buscarHorario(idHorario, conn);
    if (!horario) throw noExiste('El horario');
    await especialistaRepo.eliminarHorario(conn, idHorario);
    await auditoria.registrar(
      { idUsuario: sesion.user.id_usuario, accion: 'ELIMINAR', tabla: 'horario', detalles: `Odontólogo #${horario.id_especialista}: ${horario.dia_semana} ${horario.hora_inicio}–${horario.hora_fin}` },
      conn,
    );
    return { id_horario: idHorario, especialista: await obtener(horario.id_especialista, conn) };
  });
}

