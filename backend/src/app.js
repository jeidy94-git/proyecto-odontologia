import express from 'express';
import cors from 'cors';
import { env } from './config/env.js';
import { pingDb } from './config/db.js';
import { notFound, errorHandler } from './middlewares/error-handler.js';
import authRoutes from './routes/auth.routes.js';
import pacientesRoutes from './routes/pacientes.routes.js';
import citasRoutes from './routes/citas.routes.js';
import historiasRoutes from './routes/historias.routes.js';
import odontogramaRoutes from './routes/odontograma.routes.js';
import ventasRoutes from './routes/ventas.routes.js';
import catalogosRoutes from './routes/catalogos.routes.js';
import serviciosRoutes from './routes/servicios.routes.js';
import especialistasRoutes from './routes/especialistas.routes.js';
import rolesRoutes from './routes/roles.routes.js';
import usuariosRoutes from './routes/usuarios.routes.js';
import novedadesRoutes from './routes/novedades.routes.js';

/**
 * Aplicación Express. Está separada de server.js (que solo hace `listen`) para que las pruebas la
 * levanten en un puerto libre sin tocar el 3000.
 *
 * Recorrido de una petición (5 capas):
 *   CORS → JSON del cuerpo → RUTA → MIDDLEWARES (verifyToken → requirePermission) → CONTROLADOR
 *   → SERVICIO (reglas de negocio, transacciones) → REPOSITORIO (SQL contra dentalcare_bd)
 *   … y si algo falla: → 404 → manejador de errores
 */
const app = express();

app.disable('x-powered-by'); // no anunciar "Express" en cada respuesta (pistas gratis para un atacante)

/*
 * CORS: el frontend (Live Server en :5502) es OTRO origen que la API (:3000). Sin este permiso explícito,
 * el navegador bloquea la respuesta. Solo se aceptan los orígenes de CORS_ORIGIN (backend/.env); no se
 * usa '*' porque cualquier página de internet podría llamar a la API con el token del usuario.
 * Las peticiones sin cabecera Origin (Postman, curl, el propio servidor) no son de un navegador: pasan.
 */
const permitido = (origin) => !origin || env.corsOrigins.includes(origin);
app.use(cors({ origin: (origin, done) => done(null, permitido(origin)), exposedHeaders: ['Location'], maxAge: 600 }));

app.use(express.json({ limit: '100kb' }));

/** Estado del servicio y de la base (para saber si el backend quedó bien instalado). */
// Si la base no responde, el error de conexión sigue al manejador central, que lo convierte en 503.
app.get('/api/health', async (req, res) => {
  res.json({ status: 'ok', db: 'ok', database: env.db.database, version: await pingDb() });
});

app.use('/api/auth', authRoutes);
app.use('/api/pacientes', pacientesRoutes);
app.use('/api/citas', citasRoutes);
app.use('/api/historias', historiasRoutes);
app.use('/api/odontograma', odontogramaRoutes);
app.use('/api/ventas', ventasRoutes);
app.use('/api/roles', rolesRoutes);
app.use('/api/usuarios', usuariosRoutes);
app.use('/api/novedades', novedadesRoutes);
app.use('/api/servicios', serviciosRoutes);
app.use('/api/especialistas', especialistasRoutes);
app.use('/api', catalogosRoutes); // /api/tratamientos (pública), /api/metodos-pago y /api/permisos

app.use(notFound);
app.use(errorHandler);

export default app;
