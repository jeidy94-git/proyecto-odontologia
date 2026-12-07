import { withTransaction } from '../config/db.js';
import { ApiError, noExiste } from '../utils/api-error.js';
import { validar, reglas, aId } from '../utils/validators.js';
import * as usuarioRepo from '../repositories/usuario.repository.js';
import * as auditoria from '../repositories/auditoria.repository.js';

/**
 * Cuentas de usuario (GESTIONAR_USUARIOS). Sirve sobre todo para REACTIVAR una a una las cuentas que
 * quedaron inactivas al inactivar su rol (RN-03). No se puede activar una cuenta cuyo rol está inactivo,
 * ni inactivar la propia (quedaría fuera de la sesión).
 */

export async function listar({ id_rol } = {}) {
  return usuarioRepo.listar({ idRol: aId(id_rol) });
}

export async function cambiarEstado(sesion, idParam, body = {}) {
  const id = aId(idParam);
  if (!id) throw noExiste('El usuario');
  validar(body, { estado: [reglas.requerido('Indica el estado.'), reglas.texto(20), reglas.unoDe(['ACTIVO', 'INACTIVO'], 'Estado no válido.')] });
  const estado = body.estado.trim();
  if (id === sesion.user.id_usuario && estado === 'INACTIVO') throw new ApiError(409, 'No puedes inactivar tu propia cuenta.', { code: 'OWN_ACCOUNT' });

  return withTransaction(async (conn) => {
    const [[usuario]] = await conn.query(
      'SELECT u.id_usuario, u.email, u.estado, r.nombre_rol, r.estado AS rol_estado FROM usuario u JOIN rol r ON r.id_rol = u.id_rol WHERE u.id_usuario = ? FOR UPDATE',
      [id],
    );
    if (!usuario) throw noExiste('El usuario');
    if (estado === 'ACTIVO' && usuario.rol_estado !== 'ACTIVO') {
      throw new ApiError(409, `El rol ${usuario.nombre_rol} está inactivo: actívalo primero.`, { code: 'ROLE_INACTIVE' });
    }
    await usuarioRepo.cambiarEstado(conn, id, estado);
    await auditoria.registrar({ idUsuario: sesion.user.id_usuario, accion: `USUARIO_${estado}`, tabla: 'usuario', detalles: `Usuario #${id} ${usuario.email}: ${usuario.estado} → ${estado}` }, conn);
    return { ...usuario, estado };
  });
}
