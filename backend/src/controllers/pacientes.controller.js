import { sesionDe } from '../middlewares/auth.js';
import * as pacientesService from '../services/pacientes.service.js';

/** Controlador de /api/pacientes (ver services/pacientes.service.js). */

/** GET /api/pacientes?q=texto → 200 [pacientes] */
export async function listar(req, res) {
  res.json(await pacientesService.listar(sesionDe(req), req.query));
}

/** GET /api/pacientes/:id_paciente → 200 paciente | 403 | 404 */
export async function obtener(req, res) {
  res.json(await pacientesService.obtener(sesionDe(req), req.params.id_paciente));
}

/** POST /api/pacientes →201 paciente + Location | 400 | 403 | 409 */
export async function crear(req, res) {
  const paciente = await pacientesService.crear(sesionDe(req), req.body);
  res.status(201).location(`/api/pacientes/${paciente.id_paciente}`).json(paciente);
}

/** PUT /api/pacientes/:id_paciente → 200 paciente | 400 | 403 | 404 | 409 */
export async function actualizar(req, res) {
  res.json(await pacientesService.actualizar(sesionDe(req), req.params.id_paciente, req.body ?? {}));
}

/** DELETE /api/pacientes/:id_paciente → 200 { id_paciente } | 403 | 404 | 409 tiene citas o ventas */
export async function eliminar(req, res) {
  res.json(await pacientesService.eliminar(sesionDe(req), req.params.id_paciente));
}
