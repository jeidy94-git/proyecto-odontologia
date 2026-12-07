import { withTransaction } from '../config/db.js';
import { ApiError, noExiste, forbidden } from '../utils/api-error.js';
import { validar, reglas, pick, aId } from '../utils/validators.js';
import { PERMISOS, puede } from '../utils/permisos.js';
import * as novedadRepo from '../repositories/novedad.repository.js';
import * as auditoria from '../repositories/auditoria.repository.js';

/**
 * Novedades operativas (RF-NOV). Las registra el personal (REGISTRAR_NOVEDAD) a su nombre: el
 * id_personal sale de la SESIÓN, nunca del formulario. Todo el personal las ve; editar y eliminar
 * solo el autor, o quien tiene GESTIONAR_NOVEDADES.
 */

export const TIPOS = ['MANTENIMIENTO', 'INCIDENCIA_TECNICA', 'INVENTARIO', 'SOPORTE_SISTEMA', 'ADMINISTRATIVA'];

const REGLAS = {
  tipo_novedad: [reglas.requerido('Elige el tipo de novedad.'), reglas.texto(50), reglas.unoDe(TIPOS, 'Tipo de novedad no válido.')],
  descripcion: [
    reglas.requerido('Describe la novedad.'),
    reglas.texto(1000),
    (v) => (String(v).trim().length < 10 ? 'La descripción debe tener al menos 10 caracteres.' : null),
  ],
};

const gestiona = (sesion) => puede(sesion, PERMISOS.GESTIONAR_NOVEDADES);

/**
 * Todo el personal ve las novedades de todos (es la bitácora del consultorio: si alguien ya reportó
 * la falla de la lámpara, otro no la vuelve a reportar). ?mias=true → solo las propias.
 */
export async function listar(sesion, { tipo, mias } = {}) {
  const filtroTipo = TIPOS.includes(tipo) ? tipo : null;
  if (!gestiona(sesion) && !sesion.user.id_personal) throw forbidden();
  return novedadRepo.listar({ tipo: filtroTipo, idPersonal: mias === 'true' ? sesion.user.id_personal ?? 0 : null });
}

/** La novedad, si la sesión puede tocarla (autor o gestor). */
async function propia(sesion, idParam, conn) {
  const id = aId(idParam);
  const novedad = id && (await novedadRepo.buscarPorId(id, conn));
  if (!novedad) throw noExiste('La novedad');
  if (!gestiona(sesion) && novedad.id_personal !== sesion.user.id_personal) throw forbidden('Solo puedes modificar las novedades que registraste.');
  return novedad;
}

export async function crear(sesion, body = {}) {
  if (!sesion.user.id_personal) throw new ApiError(403, 'Solo el personal del centro registra novedades.', { code: 'FORBIDDEN' });
  const datos = pick(body, Object.keys(REGLAS));
  validar(datos, REGLAS);
  return withTransaction(async (conn) => {
    const id = await novedadRepo.crear(conn, { id_personal: sesion.user.id_personal, tipo_novedad: datos.tipo_novedad.trim(), descripcion: datos.descripcion.trim() });
    await auditoria.registrar({ idUsuario: sesion.user.id_usuario, accion: 'CREAR', tabla: 'novedad_operativa', detalles: `Novedad #${id} ${datos.tipo_novedad}` }, conn);
    return novedadRepo.buscarPorId(id, conn);
  });
}

export async function actualizar(sesion, idParam, body = {}) {
  const datos = pick(body, Object.keys(REGLAS));
  validar(datos, REGLAS);
  return withTransaction(async (conn) => {
    const novedad = await propia(sesion, idParam, conn);
    await novedadRepo.actualizar(conn, novedad.id_novedad, { tipo_novedad: datos.tipo_novedad.trim(), descripcion: datos.descripcion.trim() });
    await auditoria.registrar({ idUsuario: sesion.user.id_usuario, accion: 'ACTUALIZAR', tabla: 'novedad_operativa', detalles: `Novedad #${novedad.id_novedad}` }, conn);
    return novedadRepo.buscarPorId(novedad.id_novedad, conn);
  });
}

export async function eliminar(sesion, idParam) {
  return withTransaction(async (conn) => {
    const novedad = await propia(sesion, idParam, conn);
    await novedadRepo.eliminar(conn, novedad.id_novedad);
    await auditoria.registrar({ idUsuario: sesion.user.id_usuario, accion: 'ELIMINAR', tabla: 'novedad_operativa', detalles: `Novedad #${novedad.id_novedad} ${novedad.tipo_novedad}` }, conn);
    return { id_novedad: novedad.id_novedad };
  });
}
