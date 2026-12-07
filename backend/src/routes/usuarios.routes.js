import { Router } from 'express';
import { verifyToken, requirePermission } from '../middlewares/auth.js';
import { PERMISOS } from '../utils/permisos.js';
import * as usuarios from '../controllers/usuarios.controller.js';

/** /api/usuarios — solo GESTIONAR_USUARIOS. */
const router = Router();
router.use(verifyToken, requirePermission(PERMISOS.GESTIONAR_USUARIOS));

router.get('/', usuarios.listar);
router.patch('/:id/estado', usuarios.cambiarEstado);

export default router;
