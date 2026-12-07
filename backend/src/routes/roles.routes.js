import { Router } from 'express';
import { verifyToken, requirePermission } from '../middlewares/auth.js';
import { PERMISOS } from '../utils/permisos.js';
import * as roles from '../controllers/roles.controller.js';

/** /api/roles — todo exige sesión y GESTIONAR_USUARIOS (solo el administrador lo tiene). */
const router = Router();
router.use(verifyToken, requirePermission(PERMISOS.GESTIONAR_USUARIOS));

router.get('/', roles.listar);
router.get('/:id', roles.obtener);
router.post('/', roles.crear);
router.put('/:id', roles.actualizar);
router.patch('/:id/estado', roles.cambiarEstado);

export default router;
