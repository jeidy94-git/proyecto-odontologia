import { sesionDe } from '../middlewares/auth.js';
import * as especialistasService from '../services/especialistas.service.js';

/** Controlador de /api/especialistas (ver services/especialistas.service.js). */

/** GET /api/especialistas?soloActivos=true → 200 [odontólogos con horarios] */
/** GET /api/equipo (público) → [{ id_especialista, nombre, especialidad, horarios }] de los activos */
export async function publicos(req, res) {
  res.json(await especialistasService.publicos());
}

export async function listar(req, res) {
  // El paciente solo ve odontólogos activos (con los inactivos no puede agendar).
  const soloActivos = req.query.soloActivos === 'true' || req.user.rol === 'PACIENTE';
  res.json(await especialistasService.listar({ soloActivos }));
}

/** GET /api/especialistas/:id → 200 | 404 */
export async function obtener(req, res) {
  res.json(await especialistasService.obtener(req.params.id));
}

/** POST → 201 odontólogo + Location | 400 | 409 correo, documento o registro repetido */
export async function crear(req, res) {
  const especialista = await especialistasService.crear(sesionDe(req), req.body ?? {});
  res.status(201).location(`/api/especialistas/${especialista.id_especialista}`).json(especialista);
}

/** PUT /:id → 200 | 400 | 404 | 409 */
export async function actualizar(req, res) {
  res.json(await especialistasService.actualizar(sesionDe(req), req.params.id, req.body ?? {}));
}

/** PATCH /:id/estado { estado } → 200 | 400 | 404 */
export async function cambiarEstado(req, res) {
  res.json(await especialistasService.cambiarEstado(sesionDe(req), req.params.id, req.body ?? {}));
}

/** POST /:id/horarios { dia_semana, hora_inicio, hora_fin } → 201 { horario, especialista } | 400 | 404 | 409 cruce */
export async function agregarHorario(req, res) {
  res.status(201).json(await especialistasService.agregarHorario(sesionDe(req), req.params.id, req.body ?? {}));
}

/** DELETE /horarios/:id_horario → 200 { id_horario, especialista } | 404 */
export async function quitarHorario(req, res) {
  res.json(await especialistasService.quitarHorario(sesionDe(req), req.params.id_horario));
}
