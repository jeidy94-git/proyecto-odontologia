import { withTransaction } from '../config/db.js';
import { ApiError, noExiste } from '../utils/api-error.js';
import { validar, reglas, aId, vacio } from '../utils/validators.js';
import * as rolRepo from '../repositories/rol.repository.js';
import * as auditoria from '../repositories/auditoria.repository.js';

/**
 * Roles y permisos (HU-01: RF-ROL-01, 02, 06, 07; RN-03). Todo exige GESTIONAR_USUARIOS (lo revisa la ruta).
 *
 * Reglas:
 *   - El nombre es obligatorio, máximo 40 caracteres y no se repite (sin distinguir mayúsculas ni tildes).
 *   - Un rol tiene al menos un permiso, y solo permisos que existan en la tabla `permiso`.
 *   - ADMINISTRADOR está protegido: no se inactiva ni pierde permisos (si no, nadie podría volver a
 *     entrar a esta pantalla).
 *   - Los 4 roles del sistema conservan su nombre: el código los reconoce por él (p. ej. el PACIENTE
 *     solo ve sus citas). Su descripción y sus permisos sí se pueden cambiar.
 *   - RN-03: al INACTIVAR un rol se inactivan también sus usuarios activos, en la MISMA transacción
 *     (o cambian los dos o ninguno). Al reactivarlo, los usuarios siguen inactivos hasta activarlos uno a uno.
 */

const PROTEGIDO = 'ADMINISTRADOR';
const SISTEMA = ['ADMINISTRADOR', 'RECEPCIONISTA', 'ESPECIALISTA', 'PACIENTE'];
const ESTADOS = ['ACTIVO', 'INACTIVO'];

const normalizarNombre = (texto) => String(texto).trim().replace(/\s+/g, ' ');

/** Rol en el formato de pages/admin/roles.html (data-registro): nombre, permisos[], usuarios[], protegido. */
function formato(rol, permisos, usuarios) {
  return {
    id_rol: rol.id_rol,
    nombre: rol.nombre_rol,
    descripcion: rol.descripcion ?? '',
    estado: rol.estado,
    permisos,
    usuarios: usuarios.map(({ id_usuario, nombre, email, estado }) => ({ id_usuario, nombre, email, estado })),
    protegido: rol.nombre_rol === PROTEGIDO,
    sistema: SISTEMA.includes(rol.nombre_rol),
  };
}

function idDe(valor) {
  const id = aId(valor);
  if (!id) throw noExiste('El rol');
  return id;
}

export async function listar() {
  const [roles, permisos, usuarios] = await Promise.all([rolRepo.listar(), rolRepo.permisosPorRol(), rolRepo.usuariosPorRol()]);
  return roles.map((rol) =>
    formato(
      rol,
      permisos.filter((p) => p.id_rol === rol.id_rol).map((p) => p.nombre_permiso),
      usuarios.filter((u) => u.id_rol === rol.id_rol),
    ),
  );
}

export async function obtener(idParam, db) {
  const id = idDe(idParam);
  const rol = await rolRepo.buscarPorId(id, db);
  if (!rol) throw noExiste('El rol');
  const [permisos, usuarios] = await Promise.all([rolRepo.permisosPorRol(id, db), rolRepo.usuariosPorRol(id, db)]);
  return formato(
    rol,
    permisos.map((p) => p.nombre_permiso),
    usuarios,
  );
}

export const permisos = () => rolRepo.permisos();

/** Valida { nombre, descripcion, permisos[] } y devuelve los datos limpios + los ids de los permisos. */
async function validarDatos(body, idActual = 0) {
  const nombres = Array.isArray(body.permisos) ? [...new Set(body.permisos.filter((p) => typeof p === 'string').map((p) => p.trim()))] : null;
  validar(body, { nombre: [reglas.requerido('Escribe el nombre del rol.'), reglas.texto(40)], descripcion: [reglas.texto(255)] }, () =>
    !nombres || !nombres.length ? { permisos: 'Selecciona al menos un permiso.' } : {},
  );
  const encontrados = await rolRepo.idsDePermisos(nombres);
  if (encontrados.length !== nombres.length) throw new ApiError(400, 'Revisa los datos marcados.', { code: 'VALIDATION', fields: { permisos: 'Hay permisos que no existen.' } });

  const nombre = normalizarNombre(body.nombre);
  if (await rolRepo.nombreTomado(nombre, idActual)) {
    throw new ApiError(409, `Ya existe un rol llamado "${nombre}". Usa otro nombre.`, { code: 'DUPLICATE', fields: { nombre: `Ya existe un rol llamado "${nombre}".` } });
  }
  return { nombre, descripcion: vacio(body.descripcion) ? null : body.descripcion.trim(), idsPermiso: encontrados.map((p) => p.id_permiso), nombresPermiso: nombres };
}

/** POST → rol nuevo (ACTIVO, sin usuarios). */
export async function crear(sesion, body = {}) {
  const datos = await validarDatos(body);
  return withTransaction(async (conn) => {
    const id = await rolRepo.crear(conn, datos);
    await rolRepo.reemplazarPermisos(conn, id, datos.idsPermiso);
    await auditoria.registrar({ idUsuario: sesion.user.id_usuario, accion: 'CREAR', tabla: 'rol', detalles: `Rol #${id} ${datos.nombre}: ${datos.nombresPermiso.join(', ')}` }, conn);
    return obtener(id, conn);
  });
}

/** PUT /:id → nombre, descripción y matriz de permisos. */
export async function actualizar(sesion, idParam, body = {}) {
  const id = idDe(idParam);
  const datos = await validarDatos(body, id);

  return withTransaction(async (conn) => {
    const rol = await rolRepo.bloquear(conn, id);
    if (!rol) throw noExiste('El rol');
    if (SISTEMA.includes(rol.nombre_rol) && datos.nombre.toUpperCase() !== rol.nombre_rol) {
      throw new ApiError(422, `El rol ${rol.nombre_rol} es del sistema: su nombre no se puede cambiar (sí su descripción y sus permisos).`, {
        code: 'SYSTEM_ROLE',
        fields: { nombre: 'El nombre de un rol del sistema no se cambia.' },
      });
    }
    await rolRepo.actualizar(conn, id, { nombre: SISTEMA.includes(rol.nombre_rol) ? rol.nombre_rol : datos.nombre, descripcion: datos.descripcion });
    // El Administrador conserva TODOS sus permisos: se ignora lo que llegue.
    if (rol.nombre_rol !== PROTEGIDO) await rolRepo.reemplazarPermisos(conn, id, datos.idsPermiso);
    await auditoria.registrar(
      { idUsuario: sesion.user.id_usuario, accion: 'ACTUALIZAR', tabla: 'rol', detalles: `Rol #${id} ${datos.nombre}${rol.nombre_rol === PROTEGIDO ? '' : `: ${datos.nombresPermiso.join(', ')}`}` },
      conn,
    );
    return obtener(id, conn);
  });
}

/**
 * PATCH /:id/estado { estado } → { rol, usuarios_inactivados }.
 * Inactivar: también los usuarios activos del rol (RN-03), en una sola transacción.
 */
export async function cambiarEstado(sesion, idParam, body = {}) {
  const id = idDe(idParam);
  validar(body, { estado: [reglas.requerido('Indica el estado.'), reglas.texto(20), reglas.unoDe(ESTADOS, 'Estado no válido.')] });
  const estado = body.estado.trim();

  return withTransaction(async (conn) => {
    const rol = await rolRepo.bloquear(conn, id);
    if (!rol) throw noExiste('El rol');
    if (estado === 'INACTIVO') {
      if (rol.nombre_rol === PROTEGIDO) throw new ApiError(409, 'El rol Administrador no se puede inactivar.', { code: 'PROTECTED_ROLE' });
      if (rol.nombre_rol === sesion.user.rol) throw new ApiError(409, 'No puedes inactivar el rol con el que tienes la sesión abierta.', { code: 'OWN_ROLE' });
    }
    if (rol.estado === estado) return { rol: await obtener(id, conn), usuarios_inactivados: 0 };

    await rolRepo.cambiarEstado(conn, id, estado);
    const afectados = estado === 'INACTIVO' ? await rolRepo.inactivarUsuarios(conn, id) : 0;
    await auditoria.registrar(
      { idUsuario: sesion.user.id_usuario, accion: `ROL_${estado}`, tabla: 'rol', detalles: `Rol #${id} ${rol.nombre_rol}: ${rol.estado} → ${estado}${afectados ? ` (${afectados} usuario(s) inactivado(s))` : ''}` },
      conn,
    );
    return { rol: await obtener(id, conn), usuarios_inactivados: afectados };
  });
}
