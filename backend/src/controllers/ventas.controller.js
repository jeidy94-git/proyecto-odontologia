import { sesionDe } from '../middlewares/auth.js';
import * as ventasService from '../services/ventas.service.js';

/** Controlador de /api/ventas (ver services/ventas.service.js). */

/** GET /api/ventas?id_paciente=&estado= → 200 [ventas] | 400 | 403 */
export async function listar(req, res) {
  res.json(await ventasService.listar(sesionDe(req), req.query));
}

/** GET /api/ventas/resumen → 200 { ventas_pendientes, saldo_pendiente, recaudado_hoy, numero_ventas, total_facturado, total_recaudado } | 403 */
export async function resumen(req, res) {
  res.json(await ventasService.resumen(sesionDe(req)));
}

/** GET /api/ventas/:id_venta → 200 venta + pagos | 403 | 404 */
export async function obtener(req, res) {
  res.json(await ventasService.obtener(sesionDe(req), req.params.id_venta));
}

/** POST /api/ventas { id_paciente, monto_total?, modalidad_pago, numero_cuotas?, servicios? } → 201 venta + Location | 400 | 403 | 404 */
export async function crear(req, res) {
  const venta = await ventasService.crearVenta(sesionDe(req), req.body ?? {});
  res.status(201).location(`/api/ventas/${venta.id_venta}`).json(venta);
}

/** POST /api/ventas/:id_venta/abonos { id_metodo, monto_abonado } → 201 { venta, pago } | 400 | 403 | 404 | 409 ya pagada | 422 supera el saldo */
export async function registrarAbono(req, res) {
  res.status(201).json(await ventasService.registrarAbono(sesionDe(req), req.params.id_venta, req.body ?? {}));
}

/** POST /api/ventas/:id_venta/pago-en-linea { id_metodo, monto_abonado } (solo PACIENTE, su venta, sin efectivo) → 201 { venta, pago } */
export async function pagarEnLinea(req, res) {
  res.status(201).json(await ventasService.pagarEnLinea(sesionDe(req), req.params.id_venta, req.body ?? {}));
}

/** GET /api/metodos-pago → 200 [métodos] */
export async function metodos(req, res) {
  res.json(await ventasService.metodos());
}
