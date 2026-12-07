import { sesionDe } from '../middlewares/auth.js';
import * as odontogramaService from '../services/odontograma.service.js';

/** Controlador de /api/odontograma (ver services/odontograma.service.js). */

/** GET /api/odontograma/:id_paciente → 200 [hallazgos] | 403 | 404 */
export async function listar(req, res) {
  res.json(await odontogramaService.listar(sesionDe(req), req.params.id_paciente));
}

/** POST /api/odontograma/:id_paciente { id_diente, cara_diente, diagnostico, estado_tratamiento } → 201 creado | 200 reemplazado | 400 | 403 RN-01 | 404 */
export async function guardar(req, res) {
  const { hallazgo, creado } = await odontogramaService.guardarHallazgo(sesionDe(req), req.params.id_paciente, req.body ?? {});
  res.status(creado ? 201 : 200).json(hallazgo);
}

/** DELETE /api/odontograma/hallazgos/:id → 200 { id_odontograma } | 403 RN-01 | 404 */
export async function eliminar(req, res) {
  res.json(await odontogramaService.eliminarHallazgo(sesionDe(req), req.params.id));
}
