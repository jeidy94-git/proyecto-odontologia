import bcrypt from 'bcryptjs';
import { withTransaction } from '../config/db.js';
import { ApiError, forbidden, unauthorized } from '../utils/api-error.js';
import { validar, reglas, vacio } from '../utils/validators.js';
import { PASSWORD_RE } from './especialistas.service.js';
import { sesion as sesionDeUsuario } from './auth.service.js';
import * as usuarioRepo from '../repositories/usuario.repository.js';
import * as auditoria from '../repositories/auditoria.repository.js';

/**
 * Perfil propio («Mi perfil» del menú de usuario), para los cuatro roles.
 *
 * - Siempre es el usuario de la SESIÓN (el `sub` del token): la ruta no lleva id, así que no hay forma
 *   de apuntar a otra cuenta.
 * - Rol, estado, permisos e ids NO se cambian aquí: si llegan en el cuerpo, 403 (no se ignoran en
 *   silencio, para que quede claro que no se aplicó nada).
 * - El correo es el de inicio de sesión: cambiarlo, igual que la contraseña, exige la contraseña actual.
 * - Nombre, apellidos y teléfono viven en la ficha: `personal` (administrador, recepción, odontólogo)
 *   o `paciente`. Cuenta y ficha se guardan en UNA transacción; el paciente además guarda su correo
 *   en `paciente.email`, que queda igual al de la cuenta.
 */

const CAMPOS = ['nombres', 'apellidos', 'email', 'telefono', 'password_actual', 'password_nueva', 'password_confirmacion'];
const PROHIBIDOS = ['id_usuario', 'id_rol', 'rol', 'nombre_rol', 'estado', 'permisos', 'id_personal', 'id_paciente', 'id_especialista', 'cargo', 'password_hash'];

const MENSAJE_PASSWORD = 'Mín. 8 caracteres con mayúscula, minúscula, número y símbolo.';

/** Datos que muestra el formulario. `ficha` dice qué tabla tiene el nombre y si el teléfono es obligatorio. */
function aPerfil(row) {
  const esPaciente = Boolean(row.id_paciente);
  const conFicha = esPaciente || Boolean(row.id_personal);
  return {
    email: row.email,
    rol: row.rol,
    ficha: esPaciente ? 'paciente' : row.id_personal ? 'personal' : null,
    nombres: conFicha ? (esPaciente ? row.paciente_nombres : row.personal_nombres) : null,
    apellidos: conFicha ? (esPaciente ? row.paciente_apellidos : row.personal_apellidos) : null,
    telefono: conFicha ? (esPaciente ? row.paciente_telefono : row.personal_telefono) ?? '' : null,
    // Paciente (columna NOT NULL) y odontólogo (su formulario lo exige) no pueden dejarlo vacío.
    telefono_obligatorio: esPaciente || Boolean(row.id_especialista),
  };
}

/** GET /api/auth/perfil */
export async function obtener(sesion) {
  const row = await usuarioRepo.buscarPerfil(sesion.user.id_usuario);
  if (!row) throw unauthorized('La sesión no es válida. Ingresa de nuevo.', 'INVALID_TOKEN');
  return aPerfil(row);
}

/**
 * PUT /api/auth/perfil  { nombres, apellidos, email, telefono, password_actual?, password_nueva?, password_confirmacion? }
 * → 200 { perfil, usuario }  (`usuario` es el mismo objeto del login, para refrescar la sesión del navegador)
 * | 400 datos inválidos o contraseña actual incorrecta | 403 campos que no se pueden cambiar | 409 correo en uso
 */
export async function actualizar(sesion, body = {}) {
  const intentados = PROHIBIDOS.filter((campo) => campo in body);
  if (intentados.length) {
    await auditoria.registrar({ idUsuario: sesion.user.id_usuario, accion: 'PERFIL_RECHAZADO', tabla: 'usuario', detalles: `Intentó cambiar desde su perfil: ${intentados.join(', ')}` });
    throw forbidden('Desde tu perfil no puedes cambiar el rol, el estado ni los datos de otra cuenta.');
  }

  // Se recortan espacios de todo menos de las contraseñas: un espacio también es parte de la clave.
  const datos = Object.fromEntries(CAMPOS.filter((c) => c in body).map((c) => [c, typeof body[c] === 'string' && !c.startsWith('password_') ? body[c].trim() : body[c]]));
  const actual = await usuarioRepo.buscarPerfil(sesion.user.id_usuario);
  if (!actual) throw unauthorized('La sesión no es válida. Ingresa de nuevo.', 'INVALID_TOKEN');
  const perfil = aPerfil(actual);
  const conFicha = perfil.ficha !== null;

  const reglasPerfil = {
    email: [reglas.requerido(), reglas.texto(100), reglas.email()],
    password_actual: [reglas.texto(128)],
    password_nueva: [reglas.texto(128), reglas.patron(PASSWORD_RE, MENSAJE_PASSWORD)],
    password_confirmacion: [reglas.texto(128)],
    ...(conFicha && {
      nombres: [reglas.requerido(), reglas.texto(100)],
      apellidos: [reglas.requerido(), reglas.texto(100)],
      telefono: [...(perfil.telefono_obligatorio ? [reglas.requerido()] : []), reglas.texto(20), reglas.telefono()],
    }),
  };
  validar(datos, reglasPerfil, (d, fields) => {
    const extra = {};
    if (!vacio(d.password_nueva) && !fields.password_nueva && d.password_confirmacion !== undefined && d.password_confirmacion !== d.password_nueva) extra.password_confirmacion = 'Las contraseñas no coinciden.';
    return extra;
  });

  const email = datos.email.toLowerCase();
  const cambiaCorreo = email !== actual.email.toLowerCase();
  const cambiaClave = !vacio(datos.password_nueva);
  if ((cambiaCorreo || cambiaClave) && vacio(datos.password_actual)) {
    throw new ApiError(400, 'Revisa los datos marcados.', { code: 'VALIDATION', fields: { password_actual: 'Escribe tu contraseña actual para cambiar el correo o la contraseña.' } });
  }
  if (cambiaCorreo && (await usuarioRepo.correoTomado(email, actual.id_usuario, actual.id_paciente))) {
    throw new ApiError(409, 'Hay datos que ya están registrados.', { code: 'DUPLICATE', fields: { email: 'Ese correo ya está registrado en otra cuenta.' } });
  }
  // Fuera de la transacción: bcrypt tarda ~70 ms y no debe alargar el bloqueo de la fila.
  const nuevoHash = cambiaClave ? await bcrypt.hash(datos.password_nueva, 10) : null;

  try {
    await withTransaction(async (conn) => {
      const fila = await usuarioRepo.bloquearPerfil(conn, actual.id_usuario);
      if (cambiaCorreo || cambiaClave) {
        // 400 y no 401: un 401 cerraría la sesión en el navegador por un simple error de tecleo.
        if (!(await bcrypt.compare(String(datos.password_actual), fila.password_hash))) {
          throw new ApiError(400, 'Revisa los datos marcados.', { code: 'WRONG_PASSWORD', fields: { password_actual: 'La contraseña actual no es correcta.' } });
        }
        if (cambiaClave && (await bcrypt.compare(datos.password_nueva, fila.password_hash))) {
          throw new ApiError(400, 'Revisa los datos marcados.', { code: 'VALIDATION', fields: { password_nueva: 'La nueva contraseña debe ser distinta de la actual.' } });
        }
      }

      const ficha = conFicha ? { nombres: datos.nombres, apellidos: datos.apellidos, telefono: vacio(datos.telefono) ? null : datos.telefono } : null;
      const cambios = [];
      if (cambiaCorreo) cambios.push('correo');
      if (cambiaClave) cambios.push('contraseña');
      if (ficha && ficha.nombres !== perfil.nombres) cambios.push('nombres');
      if (ficha && ficha.apellidos !== perfil.apellidos) cambios.push('apellidos');
      if (ficha && (ficha.telefono ?? '') !== (perfil.telefono ?? '')) cambios.push('teléfono');
      if (!cambios.length) return;

      await usuarioRepo.actualizarCuenta(conn, actual.id_usuario, { email, passwordHash: nuevoHash });
      if (fila.id_paciente) await usuarioRepo.actualizarFichaPaciente(conn, fila.id_paciente, { ...ficha, email });
      else if (fila.id_personal) await usuarioRepo.actualizarFichaPersonal(conn, fila.id_personal, ficha);
      // Qué cambió, nunca los valores de la contraseña.
      await auditoria.registrar({ idUsuario: actual.id_usuario, accion: 'ACTUALIZAR', tabla: 'usuario', detalles: `Perfil propio: ${cambios.join(', ')}` }, conn);
    });
  } catch (error) {
    if (error instanceof ApiError && error.code === 'WRONG_PASSWORD') {
      await auditoria.registrar({ idUsuario: actual.id_usuario, accion: 'PERFIL_CLAVE_FALLIDA', tabla: 'usuario', detalles: 'Contraseña actual incorrecta al editar el perfil' });
      error.code = 'VALIDATION';
    }
    // Dos cuentas toman el mismo correo a la vez: la llave UNIQUE solo deja pasar a una.
    if (error.code === 'ER_DUP_ENTRY') throw new ApiError(409, 'Hay datos que ya están registrados.', { code: 'DUPLICATE', fields: { email: 'Ese correo ya está registrado en otra cuenta.' } });
    throw error;
  }

  const { user, permisos } = await sesionDeUsuario(actual.id_usuario);
  return { perfil: await obtener({ user }), usuario: { ...user, permisos } };
}
