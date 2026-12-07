import { sesionDe } from '../middlewares/auth.js';
import * as historiasService from '../services/historias.service.js';

/** Controlador de /api/historias (ver services/historias.service.js). */

/** GET /api/historias/:id_paciente → 200 historia + consultas | 403 | 404 */
export async function obtener(req, res) {
  res.json(await historiasService.obtener(sesionDe(req), req.params.id_paciente));
}

/** PUT /api/historias/:id_paciente { antecedentes_medicos, alergias, observaciones } → 200 historia | 400 | 403 RN-01 | 404 */
export async function actualizar(req, res) {
  res.json(await historiasService.actualizar(sesionDe(req), req.params.id_paciente, req.body ?? {}));
}

/** POST /api/historias/:id_paciente/consultas → 201 consulta | 400 | 403 RN-01 | 404 | 409 ya registrada o cita no editable */
export async function registrarConsulta(req, res) {
  res.status(201).json(await historiasService.registrarConsulta(sesionDe(req), req.params.id_paciente, req.body ?? {}));
}
