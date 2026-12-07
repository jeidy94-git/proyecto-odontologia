import { sesionDe } from '../middlewares/auth.js';
import * as usuariosService from '../services/usuarios.service.js';

/** GET /api/usuarios?id_rol= → 200 [cuentas sin contraseña] */
export async function listar(req, res) {
  res.json(await usuariosService.listar(req.query));
}

/** PATCH /api/usuarios/:id/estado { estado } → 200 | 400 | 404 | 409 */
export async function cambiarEstado(req, res) {
  res.json(await usuariosService.cambiarEstado(sesionDe(req), req.params.id, req.body ?? {}));
}
