import { Router } from 'express';
import { verifyToken, requirePermission } from '../middlewares/auth.js';
import { PERMISOS } from '../utils/permisos.js';
import * as especialistas from '../controllers/especialistas.controller.js';

/** /api/especialistas — leer: cualquier sesión (agenda). Escribir: GESTIONAR_ESPECIALISTAS. */
const router = Router();
router.use(verifyToken);

const gestionar = requirePermission(PERMISOS.GESTIONAR_ESPECIALISTAS);

router.get('/', especialistas.listar);
// '/horarios/:id_horario' va ANTES de '/:id': Express prueba las rutas en orden.
router.delete('/horarios/:id_horario', gestionar, especialistas.quitarHorario);
router.get('/:id', especialistas.obtener);
router.post('/', gestionar, especialistas.crear);
router.put('/:id', gestionar, especialistas.actualizar);
router.patch('/:id/estado', gestionar, especialistas.cambiarEstado);
router.post('/:id/horarios', gestionar, especialistas.agregarHorario);

export default router;
