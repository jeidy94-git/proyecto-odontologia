import { Router } from 'express';
import { verifyToken, requirePermission } from '../middlewares/auth.js';
import { PERMISOS } from '../utils/permisos.js';
import * as historias from '../controllers/historias.controller.js';

/** /api/historias — todas las rutas exigen sesión. */
const router = Router();
router.use(verifyToken);

// Leer no lleva permiso en la ruta: el PACIENTE no tiene VER_HISTORIA_CLINICA y sí puede ver la suya (lo decide el servicio).
router.get('/:id_paciente', historias.obtener);
// Escribir: el permiso aquí y RN-01 (odontólogo asignado) en el servicio, porque depende de los datos.
router.put('/:id_paciente', requirePermission(PERMISOS.EDITAR_HISTORIA_CLINICA), historias.actualizar);
router.post('/:id_paciente/consultas', requirePermission(PERMISOS.EDITAR_HISTORIA_CLINICA), historias.registrarConsulta);

export default router;
