# Tasks: Gestión de acceso

**Input**: [spec.md](spec.md) · [plan.md](plan.md)
**Estado en la versión 1.0.0**: 5 de 8 tareas de historias completadas.

Formato: `[X]` hecho · `[ ]` pendiente · `[USn]` historia de la spec.

## Fase 1: Base compartida

- [X] T001 Esquema MySQL v2 y migración de la Fase D (`database/`)
- [X] T002 Autenticación JWT y permisos por rol en el backend (`backend/src/middlewares/auth.js`)
- [X] T003 Cliente `fetch` con manejo de 401/403 (`FRONTEND/src/services/api.js`)

## Fase 2: Historia 1 — Iniciar sesión (P1) · HU-20

- [X] T004 [US1] API `POST /api/auth/login` (bcrypt, sin enumeración de correos)
- [X] T005 [US1] Formulario de login con errores y redirección según el rol

## Fase 3: Historia 2 — Crear mi cuenta como paciente (P1) · HU-21

- [ ] T006 [US2] Registro de cuenta de paciente (API y pantalla)

## Fase 4: Historia 3 — Cerrar sesión (P1) · HU-22

- [X] T007 [US3] API `POST /api/auth/logout`
- [X] T008 [US3] Opción «Cerrar sesión» en el menú y limpieza de la sesión local

## Fase 5: Historia 4 — Recuperar mi contraseña (P1) · HU-23

- [X] T009 [US4] Tabla `password_reset` en la base (B-08)
- [ ] T010 [US4] Endpoints de solicitud y cambio de contraseña
- [ ] T011 [US4] Pantallas «Olvidé mi contraseña» y «Nueva contraseña»
