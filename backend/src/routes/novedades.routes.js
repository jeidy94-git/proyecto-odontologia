import { Router } from 'express';
import { verifyToken, requirePermission } from '../middlewares/auth.js';
import { PERMISOS } from '../utils/permisos.js';
import * as novedades from '../controllers/novedades.controller.js';

/** /api/novedades — personal con REGISTRAR_NOVEDAD o GESTIONAR_NOVEDADES (el servicio filtra lo propio). */
const router = Router();
router.use(verifyToken, requirePermission(PERMISOS.REGISTRAR_NOVEDAD, PERMISOS.GESTIONAR_NOVEDADES));

router.get('/', novedades.listar);
router.post('/', novedades.crear);
router.put('/:id', novedades.actualizar);
router.delete('/:id', novedades.eliminar);

export default router;
