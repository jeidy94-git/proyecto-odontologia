import { Router } from 'express';
import { verifyToken, requirePermission } from '../middlewares/auth.js';
import { PERMISOS } from '../utils/permisos.js';
import * as citas from '../controllers/citas.controller.js';

/** /api/citas */
const router = Router();

// Pública: el modal "Agendar valoración" de index.html (sin sesión). Va ANTES de router.use(verifyToken),
// porque Express recorre las rutas en orden y todo lo que sigue exige token.
router.post('/solicitud-web', citas.solicitudWeb);

router.use(verifyToken);

router.get('/', citas.listar); // el filtro por rol (el paciente solo ve las suyas) está en el servicio
// Rutas fijas ANTES de cualquier ruta con '/:id': Express prueba las rutas en orden.
router.get('/ocupacion', requirePermission(PERMISOS.CREAR_CITA), citas.ocupacion);
router.get('/solicitudes-web', requirePermission(PERMISOS.GESTIONAR_PACIENTES), citas.solicitudesWeb);
router.patch('/solicitudes-web/:id/estado', requirePermission(PERMISOS.GESTIONAR_PACIENTES), citas.estadoSolicitudWeb);
router.get('/:id', citas.obtener);
router.post('/', requirePermission(PERMISOS.CREAR_CITA), citas.agendar);
router.put('/:id', requirePermission(PERMISOS.CREAR_CITA), citas.reprogramar);
// Quién puede pasar a cada estado depende del estado pedido y de la cita: lo decide el servicio.
router.patch('/:id/estado', citas.cambiarEstado);

export default router;
