import { Router } from 'express';
import { verifyToken, requirePermission } from '../middlewares/auth.js';
import { PERMISOS } from '../utils/permisos.js';
import * as servicios from '../controllers/servicios.controller.js';
import * as ventas from '../controllers/ventas.controller.js';
import * as roles from '../controllers/roles.controller.js';
import * as especialistas from '../controllers/especialistas.controller.js';

/**
 * Catálogos montados en /api:
 *   /api/tratamientos   GET público (landing, sin sesión) y gestión con GESTIONAR_SERVICIOS (= /api/servicios)
 *   /api/equipo         GET público: odontólogos activos (nombre, especialidad, horario) para la landing
 *   /api/metodos-pago   GET con sesión (formulario de abonos)
 *   /api/permisos       GET con GESTIONAR_USUARIOS (casillas del formulario de roles)
 *
 * verifyToken va en cada ruta y NO con router.use(): este router se monta en /api, y un router.use()
 * exigiría token también a /api/cualquier-cosa (una ruta inexistente daría 401 en vez de 404).
 */
const router = Router();

const gestionarServicios = [verifyToken, requirePermission(PERMISOS.GESTIONAR_SERVICIOS)];

router.get('/tratamientos', servicios.publicos);
router.post('/tratamientos', ...gestionarServicios, servicios.crear);
router.put('/tratamientos/:id', ...gestionarServicios, servicios.actualizar);
router.patch('/tratamientos/:id', ...gestionarServicios, servicios.cambiarEstado);
router.delete('/tratamientos/:id', ...gestionarServicios, servicios.eliminar);

// Público: el equipo de odontólogos activos para la landing (solo nombre, especialidad y horario)
router.get('/equipo', especialistas.publicos);

router.get('/metodos-pago', verifyToken, ventas.metodos);
router.get('/permisos', verifyToken, requirePermission(PERMISOS.GESTIONAR_USUARIOS), roles.permisos);

export default router;
