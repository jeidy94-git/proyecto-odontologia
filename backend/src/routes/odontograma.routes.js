import { Router } from 'express';
import { verifyToken, requirePermission } from '../middlewares/auth.js';
import { PERMISOS } from '../utils/permisos.js';
import * as odontograma from '../controllers/odontograma.controller.js';

/** /api/odontograma — todas las rutas exigen sesión. */
const router = Router();
router.use(verifyToken);

router.get('/:id_paciente', odontograma.listar); // quién puede leer lo decide el servicio (el paciente ve el suyo)
router.post('/:id_paciente', requirePermission(PERMISOS.EDITAR_HISTORIA_CLINICA), odontograma.guardar);
// '/hallazgos/:id' y no '/:id': así un id de hallazgo nunca se confunde con un id de paciente.
router.delete('/hallazgos/:id', requirePermission(PERMISOS.EDITAR_HISTORIA_CLINICA), odontograma.eliminar);

export default router;
