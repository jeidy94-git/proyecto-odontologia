import { Router } from 'express';
import { verifyToken, requirePermission } from '../middlewares/auth.js';
import { PERMISOS } from '../utils/permisos.js';
import * as servicios from '../controllers/servicios.controller.js';

/**
 * /api/servicios — catálogo de tratamientos. Leer: cualquier sesión (la agenda de todos los roles lo
 * usa). Escribir: GESTIONAR_SERVICIOS. /api/tratamientos (catalogos.routes.js) usa este mismo controlador.
 */
const router = Router();
router.use(verifyToken);

const gestionar = requirePermission(PERMISOS.GESTIONAR_SERVICIOS);

router.get('/', servicios.listar);
router.get('/:id', servicios.obtener);
router.post('/', gestionar, servicios.crear);
router.put('/:id', gestionar, servicios.actualizar);
router.patch('/:id/estado', gestionar, servicios.cambiarEstado);
router.delete('/:id', gestionar, servicios.eliminar);

export default router;
