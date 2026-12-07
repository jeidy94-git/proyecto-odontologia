import { sesionDe } from '../middlewares/auth.js';
import * as citasService from '../services/citas.service.js';
import * as solicitudesService from '../services/solicitudes.service.js';

/** Controlador de /api/citas (las reglas están en services/citas.service.js). */

/** GET /api/citas?desde&hasta&id_especialista&id_paciente&estado → 200 [citas con nombres] */
export async function listar(req, res) {
  res.json(await citasService.listar(sesionDe(req), req.query));
}

/** GET /api/citas/:id → 200 cita | 403 | 404 */
export async function obtener(req, res) {
  res.json(await citasService.obtener(sesionDe(req), req.params.id));
}

/** GET /api/citas/ocupacion?desde&hasta → 200 [{ id_especialista, fecha_hora, estado_cita }] */
export async function ocupacion(req, res) {
  res.json(await citasService.ocupacion(req.query));
}

/** POST /api/citas → 201 cita + Location | 400 | 404 | 409 franja ocupada | 422 RN-02 */
export async function agendar(req, res) {
  const cita = await citasService.agendar(sesionDe(req), req.body ?? {});
  res.status(201).location(`/api/citas/${cita.id_cita}`).json(cita);
}

/** PUT /api/citas/:id { id_especialista, id_servicio, fecha_hora | fecha+hora, motivo } → 200 | 400 | 403 | 404 | 409 | 422 */
export async function reprogramar(req, res) {
  res.json(await citasService.reprogramar(sesionDe(req), req.params.id, req.body ?? {}));
}

/** PATCH /api/citas/:id/estado { estado } → 200 cita | 400 | 403 | 404 | 409 transición no permitida */
export async function cambiarEstado(req, res) {
  res.json(await citasService.cambiarEstado(sesionDe(req), req.params.id, req.body ?? {}));
}

/** POST /api/citas/solicitud-web { nombre, telefono, fecha, especialidad, sede } (pública) → 201 | 400 */
export async function solicitudWeb(req, res) {
  const solicitud = await solicitudesService.registrar(req.body ?? {});
  res.status(201).json({
    success: true,
    message: `Recibimos tu solicitud n.º ${solicitud.id_solicitud} para ${solicitud.especialidad} el ${solicitud.fecha} en ${solicitud.sede}. Te llamaremos para confirmar el horario.`,
    data: solicitud,
  });
}

/** GET /api/citas/solicitudes-web?estado= (recepción) → 200 [solicitudes] */
export async function solicitudesWeb(req, res) {
  res.json(await solicitudesService.listar(req.query));
}

/** PATCH /api/citas/solicitudes-web/:id/estado { estado } → 200 | 400 | 404 */
export async function estadoSolicitudWeb(req, res) {
  res.json(await solicitudesService.cambiarEstado(sesionDe(req), req.params.id, req.body ?? {}));
}
