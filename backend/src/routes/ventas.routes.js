import { Router } from 'express';
import { verifyToken, requirePermission } from '../middlewares/auth.js';
import { PERMISOS } from '../utils/permisos.js';
import * as ventas from '../controllers/ventas.controller.js';

/** /api/ventas — todas las rutas exigen sesión. */
const router = Router();
router.use(verifyToken);

// Leer no lleva permiso en la ruta: el PACIENTE no tiene REGISTRAR_PAGO y sí ve sus ventas (lo decide el servicio).
router.get('/', ventas.listar);
router.get('/resumen', ventas.resumen); // antes de /:id_venta, o "resumen" se tomaría como un id
router.get('/:id_venta', ventas.obtener);
router.post('/', requirePermission(PERMISOS.REGISTRAR_PAGO), ventas.crear);
router.post('/:id_venta/abonos', requirePermission(PERMISOS.REGISTRAR_PAGO), ventas.registrarAbono);
// Sin permiso en la ruta: el PACIENTE no tiene REGISTRAR_PAGO; el servicio exige rol PACIENTE y que la venta sea suya.
router.post('/:id_venta/pago-en-linea', ventas.pagarEnLinea);

export default router;
