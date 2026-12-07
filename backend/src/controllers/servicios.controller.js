import { sesionDe } from '../middlewares/auth.js';
import * as serviciosService from '../services/servicios.service.js';

/** Controlador de /api/servicios y /api/tratamientos (ver services/servicios.service.js). */

/** GET /api/servicios?soloActivos=true → 200 [tratamientos]. El PACIENTE solo ve los activos. */
export async function listar(req, res) {
  const soloActivos = req.query.soloActivos === 'true' || req.user.rol === 'PACIENTE';
  res.json(await serviciosService.listar({ soloActivos }));
}

/** GET /api/tratamientos (pública) → 200 { success, count, data } solo activos (la landing no tiene sesión). */
export async function publicos(req, res) {
  const data = await serviciosService.listar({ soloActivos: true });
  res.json({ success: true, count: data.length, data });
}

/** GET /api/servicios/:id → 200 | 404 */
export async function obtener(req, res) {
  res.json(await serviciosService.obtener(req.params.id));
}

/** POST → 201 tratamiento + Location | 400 | 409 código repetido */
export async function crear(req, res) {
  const servicio = await serviciosService.crear(sesionDe(req), req.body ?? {});
  res.status(201).location(`/api/servicios/${servicio.id_servicio}`).json(servicio);
}

/** PUT /:id → 200 | 400 | 404 | 409 */
export async function actualizar(req, res) {
  res.json(await serviciosService.actualizar(sesionDe(req), req.params.id, req.body ?? {}));
}

/** PATCH /:id/estado { estado } → 200 | 400 | 404 */
export async function cambiarEstado(req, res) {
  res.json(await serviciosService.cambiarEstado(sesionDe(req), req.params.id, req.body ?? {}));
}

/** DELETE /:id → 200 { id_servicio } | 404 | 409 en uso */
export async function eliminar(req, res) {
  res.json(await serviciosService.eliminar(sesionDe(req), req.params.id));
}
