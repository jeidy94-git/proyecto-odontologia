import { sesionDe } from '../middlewares/auth.js';
import * as rolesService from '../services/roles.service.js';

/** Controlador de /api/roles y /api/permisos (ver services/roles.service.js). */

/** GET /api/roles → 200 [{ id_rol, nombre, descripcion, estado, permisos[], usuarios[], protegido }] */
export async function listar(req, res) {
  res.json(await rolesService.listar());
}

/** GET /api/roles/:id → 200 | 404 */
export async function obtener(req, res) {
  res.json(await rolesService.obtener(req.params.id));
}

/** POST /api/roles { nombre, descripcion, permisos[] } → 201 rol + Location | 400 | 409 nombre repetido */
export async function crear(req, res) {
  const rol = await rolesService.crear(sesionDe(req), req.body ?? {});
  res.status(201).location(`/api/roles/${rol.id_rol}`).json(rol);
}

/** PUT /api/roles/:id { nombre, descripcion, permisos[] } → 200 | 400 | 404 | 409 | 422 rol del sistema */
export async function actualizar(req, res) {
  res.json(await rolesService.actualizar(sesionDe(req), req.params.id, req.body ?? {}));
}

/** PATCH /api/roles/:id/estado { estado } → 200 { rol, usuarios_inactivados } | 400 | 404 | 409 protegido */
export async function cambiarEstado(req, res) {
  res.json(await rolesService.cambiarEstado(sesionDe(req), req.params.id, req.body ?? {}));
}

/** GET /api/permisos → 200 [{ id_permiso, nombre_permiso, descripcion }] */
export async function permisos(req, res) {
  res.json(await rolesService.permisos());
}
