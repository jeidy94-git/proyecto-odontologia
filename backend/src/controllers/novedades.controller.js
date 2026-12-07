import { sesionDe } from '../middlewares/auth.js';
import * as novedadesService from '../services/novedades.service.js';

/** Controlador de /api/novedades (ver services/novedades.service.js). */

/** GET /api/novedades?tipo= → 200 [novedades] (todas con GESTIONAR_NOVEDADES; si no, las propias) */
export async function listar(req, res) {
  res.json(await novedadesService.listar(sesionDe(req), req.query));
}

/** POST { tipo_novedad, descripcion } → 201 | 400 | 403 */
export async function crear(req, res) {
  const novedad = await novedadesService.crear(sesionDe(req), req.body ?? {});
  res.status(201).location(`/api/novedades/${novedad.id_novedad}`).json(novedad);
}

/** PUT /:id → 200 | 400 | 403 | 404 */
export async function actualizar(req, res) {
  res.json(await novedadesService.actualizar(sesionDe(req), req.params.id, req.body ?? {}));
}

/** DELETE /:id → 200 { id_novedad } | 403 | 404 */
export async function eliminar(req, res) {
  res.json(await novedadesService.eliminar(sesionDe(req), req.params.id));
}
