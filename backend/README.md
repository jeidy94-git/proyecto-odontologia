# DentalCare · Backend

API REST en **Node.js + Express 5** organizada en capas, con autenticación **JWT** y permisos por rol.
Desde la Fase D los repositorios consultan **MySQL** con `mysql2` (`src/config/db.js`): la base es
`database/dentalcare_bd_v2.sql` más `database/migracion_fase_d.sql`, y los cambios quedan guardados.

## Cómo ejecutar
```bash
cd backend
cp .env.example .env   # ajustar DB_* y definir JWT_SECRET (mínimo 32 caracteres)
npm install
npm start          # http://localhost:3000/api   (npm run dev reinicia al guardar)
```
Todas las variables están documentadas en [`.env.example`](.env.example). `JWT_SECRET` es obligatorio:
el servidor no arranca sin él y no hay un secreto por defecto en el código.

## Arquitectura
```
src/
  server.js        arranque (solo listen)
  app.js           CORS → JSON → rutas → 404 → manejador de errores
  config/          env.js (variables de entorno validadas) · db.js (pool de conexiones MySQL)
  routes/          URL → middlewares → controlador
  middlewares/     auth.js (verifyToken, requirePermission) · error-handler.js (ApiError, 404, errores)
  controllers/     HTTP: lee la petición, llama al servicio y responde (código + JSON)
  services/        reglas de negocio: login, filtro por rol, RN-02 (agenda.js), estados de la cita
  repositories/    único acceso a los datos: consultas SQL parametrizadas sobre MySQL
  utils/           permisos.js (matriz rol → permisos) · validators.js · api-error.js · ubicacion.js
  data/            divipola.js: departamentos y municipios para validar la ubicación del paciente
```
Las llamadas van en un solo sentido: ruta → middleware → controlador → servicio → repositorio.

## Credenciales dummy

| Rol | Correo | Contraseña | Asociado a |
|---|---|---|---|
| ADMIN | `admin@dentalcare.com` | `Admin2026*` | Laura Gómez |
| ASISTENTE | `recepcion@dentalcare.com` | `Recep2026*` | Carlos Pérez |
| DOCTOR | `dr.roberto@dentalcare.com` | `DocRoberto2026*` | especialista 1 (Odontología General) |
| DOCTOR | `dra.sofia@dentalcare.com` | `DraSofia2026*` | especialista 2 (Ortodoncia) |
| DOCTOR | `dr.andres@dentalcare.com` | `DrAndres2026*` | especialista 3 (Endodoncia) |
| PACIENTE | `andres.galvis@gmail.com` | `AndresG2026*` | paciente 11 |
| PACIENTE | `carolina.villa@hotmail.com` | `CarolinaV2026*` | paciente 12 |

Las contraseñas están guardadas con hash bcrypt (`database/migrations.sql`, B-01); el login nunca compara texto plano. Los 40 pacientes de la semilla (ids 11–50) tienen usuario vinculado; las dos cuentas de paciente de la tabla son las de prueba. **Andrés Galvis (paciente 11)** es el recomendado: tiene hallazgos en el odontograma, una consulta y una cita con el Dr. Roberto.

### Entrar como paciente de prueba

Cuenta: `andres.galvis@gmail.com` / `AndresG2026*` (paciente 11, Andrés Galvis).

1. Backend arriba (`npm start` en `backend/`) y el frontend servido desde `FRONTEND/src` (Live Server → http://127.0.0.1:5502/login.html).
2. En `login.html` elige la pestaña **Paciente**, escribe el correo y la contraseña y pulsa «Ingresar como paciente». Llegas a `pages/paciente/inicio.html`.
3. En el menú lateral: **Mi historia clínica** muestra su ficha en solo lectura (2 hallazgos en el odontograma, sin botones de edición). También están Solicitar cita, Mis citas y Mis pagos; arriba a la derecha, «Mi perfil» y «Cerrar sesión».

Para revisar la cuenta en la base: `SELECT u.estado, r.nombre_rol, p.id_paciente FROM usuario u JOIN rol r USING (id_rol) LEFT JOIN paciente p ON p.id_usuario = u.id_usuario WHERE u.email = 'andres.galvis@gmail.com';` debe dar `ACTIVO · PACIENTE · 11`. Si no, `npm run acceso-paciente -- 11 andres.galvis@gmail.com "AndresG2026*"` la habilita sin duplicarla. Las credenciales no se muestran en `login.html` a propósito: una contraseña visible en la pantalla de inicio sería una llave pública a una cuenta real.

### Dar acceso a un paciente registrado desde la aplicación

«Registrar paciente» crea la ficha y su historia clínica, pero **no** un usuario: ese paciente todavía no puede iniciar sesión. Para crearle el usuario (rol PACIENTE) y vincularlo, o para reactivar uno inactivo, desde `backend/`:

```bash
npm run acceso-paciente -- <id_paciente> [correo] [contraseña]
# ejemplo: npm run acceso-paciente -- 51 paula.prueba@example.com "PaulaP2026*"
```

- El correo, si no se indica, es el de la ficha del paciente. La contraseña debe tener mínimo 8 caracteres con mayúscula, minúscula, número y símbolo. Para que no quede en el historial de la terminal se puede pasar en la variable `PACIENTE_PASSWORD`.
- Se hace en una transacción: crea el usuario con hash bcrypt, lo vincula (`paciente.id_usuario`), abre la historia si faltara y deja el registro en `log_auditoria`, sin la contraseña.
- Si el paciente ya tiene usuario, no lo duplica: lo activa si estaba inactivo y, si se da una contraseña, la cambia. Se niega si el correo ya es de otro usuario o si el usuario vinculado no tiene el rol PACIENTE.
- Usa la base del `.env`. Para otra base: `DB_NAME=dentalcare_bd_e2e npm run acceso-paciente -- 51 …`.

### Quién puede qué en la historia clínica

| Rol | Consultar | Editar historia, registrar consulta y odontograma | En pantalla |
|---|---|---|---|
| ADMINISTRADOR | Cualquier paciente | Cualquier paciente | Menú **Pacientes** → «Historia»; también desde **Citas** |
| ESPECIALISTA | Cualquier paciente | Solo sus pacientes: los que tienen o tuvieron una cita no cancelada con él (RN-01) | Menú **Pacientes** o **Mi agenda** → «Historia». Con un paciente ajeno se ve el aviso «Solo lectura» |
| PACIENTE | Solo la suya (`403` si pide otra) | Nunca (`403`) | Menú **Mi historia clínica**, en solo lectura. El id de la URL se ignora y siempre carga la suya |
| RECEPCIONISTA | No (`403`) | No | Sin acceso a la historia. Si abre la URL, vuelve a su inicio |

Lo decide el backend (`requirePermission` en las rutas y RN-01 en `historias.service.js`); el frontend solo oculta los controles. La prueba es `tests/e2e/historia-permisos.test.mjs`.

## Endpoints

Todas las rutas, salvo el login y la solicitud web, exigen el encabezado `Authorization: Bearer <token>`.
Las respuestas correctas tienen `success: true`; los errores responden
`{ success: false, status, message, code, fields }`.

| Método y ruta | Acceso | Descripción |
|---|---|---|
| `POST /api/auth/login` | Público | `{ email, password }` → `{ token, expiresIn: "8h", user }` |
| `GET /api/auth/perfil` | Cualquier sesión | «Mi perfil»: `{ email, rol, ficha, nombres, apellidos, telefono, telefono_obligatorio }` del usuario del token |
| `PUT /api/auth/perfil` | Cualquier sesión | `{ nombres, apellidos, email, telefono, password_actual?, password_nueva?, password_confirmacion? }` → `{ perfil, usuario }`. Ver [Mi perfil](#mi-perfil) |
| `POST /api/citas/solicitud-web` | Público | Modal "Agendar valoración" de `index.html`: `{ nombre, telefono, fecha: "AAAA-MM-DD", especialidad, sede }` → `201` con la solicitud en estado `PENDIENTE_LLAMADA`. No es una cita todavía: no ocupa franjas ni aplica RN-02; recepción llama al paciente y agenda la cita real en `POST /api/citas` |
| `GET /api/citas` | Token | Filtra según el rol: ADMIN y ASISTENTE ven todas, DOCTOR solo su agenda y PACIENTE solo las suyas. Filtros opcionales: `?estado=&desde=&hasta=&id_paciente=&id_especialista=` |
| `POST /api/citas` | `CREAR_CITA` | `{ id_paciente, id_especialista, id_servicio, fecha_hora: "AAAA-MM-DD HH:MM", motivo }`. Aplica validación y RN-02. El PACIENTE agenda solo para sí mismo y su cita queda `PENDIENTE_CONFIRMACION`; el personal la crea `PROGRAMADA` |
| `PATCH /api/citas/:id/estado` | Token (reglas en el servicio) | `{ estado }`: `PROGRAMADA` (confirmar: ADMIN o ASISTENTE), `COMPLETADA` (ADMIN o el DOCTOR de esa cita), `CANCELADA` (quien tenga `CANCELAR_CITA`; el paciente solo las suyas) |
| `GET /api/servicios` | Token | Catálogo de tratamientos (`?soloActivos=true`) |
| `GET /api/especialistas` | Token | Odontólogos con sus horarios (`?soloActivos=true`) |
| `GET /api/pacientes` | Token | ADMIN, ASISTENTE y DOCTOR ven todos (`?q=` busca por nombre, documento o correo); el PACIENTE solo su registro |

**Estados de una cita:** `PENDIENTE_CONFIRMACION → PROGRAMADA → COMPLETADA`, y desde cualquiera de
los dos primeros `→ CANCELADA`. Otra transición responde `409 INVALID_TRANSITION`.

**RN-02 (al agendar):** la cita debe caer en una franja de 30 minutos (`:00` o `:30`) dentro del
horario del odontólogo ese día, no puede estar en el pasado, la franja no puede estar ocupada por otra
cita activa del mismo odontólogo y el paciente no puede tener otra cita a esa hora. Las citas
canceladas liberan la franja.

| Código | Cuándo |
|---|---|
| 400 `VALIDATION` | Faltan datos o el formato es inválido (detalle por campo en `fields`) |
| 401 | Sin token, token alterado o vencido, o credenciales incorrectas |
| 403 `FORBIDDEN` | El rol no tiene permiso para esa acción |
| 404 | El paciente, odontólogo, tratamiento, cita o ruta no existe |
| 409 | `SLOT_TAKEN` (franja ocupada), `PATIENT_BUSY` o `INVALID_TRANSITION` |
| 422 | `NO_SCHEDULE` (fuera de horario), `PAST_SLOT` (hora pasada) |

**Horarios dummy:** Dr. Roberto: lunes a viernes, 08:00–12:00 y 14:00–18:00 · Dra. Sofía: martes y
jueves 08:00–14:00, sábado 08:00–12:00 · Dr. Andrés: miércoles y viernes 10:00–16:00.

## Mi perfil

El menú de usuario (arriba a la derecha) tiene «Mi perfil» en los cuatro roles. Lo atiende `services/perfil.service.js`:

- **Solo el propio perfil.** La ruta no lleva id: siempre es el usuario del token. Si el cuerpo trae `id_usuario`, `id_rol`, `rol`, `estado`, `permisos` u otros ids, responde `403` sin aplicar nada y deja `PERFIL_RECHAZADO` en `log_auditoria`.
- **Campos.** Nombres y apellidos (obligatorios) y celular (`3` + 9 dígitos). El celular es obligatorio para el paciente y el odontólogo, y opcional para administrador y recepción.
- **Correo y contraseña.** Para cambiar el correo (el de inicio de sesión) o la contraseña hay que escribir la contraseña actual.
  - Si está mal, responde `400` en `password_actual`: un `401` cerraría la sesión. Queda `PERFIL_CLAVE_FALLIDA` en la auditoría.
  - La nueva sigue `PASSWORD_RE` (mín. 8 caracteres con mayúscula, minúscula, número y símbolo), debe coincidir con la confirmación y ser distinta de la actual. Se guarda con bcrypt costo 10.
  - Un correo que ya es de otra cuenta o de otro paciente responde `409`.
- **Una transacción.** `usuario` (correo y hash) y la ficha (`paciente` o `personal`: nombres, apellidos, celular) se guardan juntos. El paciente también guarda su correo en `paciente.email`, que queda igual al de la cuenta. La auditoría dice qué cambió (`Perfil propio: correo, contraseña`), nunca los valores.
- **Sesión del navegador.** La respuesta trae `usuario`, el mismo objeto del login. El frontend lo guarda y repinta el nombre de la barra superior sin recargar; el token sigue siendo el mismo.

## Probar en Postman
1. `POST http://localhost:3000/api/auth/login` con body JSON
   `{ "email": "recepcion@dentalcare.com", "password": "Recep2026*" }` y copiar el `token`.
2. En las demás peticiones: pestaña **Authorization** → tipo **Bearer Token** → pegar el token.
3. `GET http://localhost:3000/api/citas` devuelve las 10 citas precargadas.
4. Agendar (lunes 9 de noviembre de 2026, horario del Dr. Roberto):
   ```json
   POST http://localhost:3000/api/citas
   { "id_paciente": 13, "id_especialista": 1, "id_servicio": 2, "fecha_hora": "2026-11-09 09:30", "motivo": "Limpieza" }
   ```
   Repetir la misma petición responde `409 SLOT_TAKEN`; cambiar `id_especialista` a 2 responde
   `422 NO_SCHEDULE`, porque la Dra. Sofía no atiende los lunes.
5. Confirmar o cancelar: `PATCH http://localhost:3000/api/citas/5/estado` con `{ "estado": "PROGRAMADA" }`.
6. Iniciar sesión como `andres.galvis@gmail.com` y repetir el paso 3: el paciente solo ve sus 2 citas.
