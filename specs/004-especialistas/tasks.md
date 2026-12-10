# Tasks: Especialistas

**Input**: [spec.md](spec.md) · [plan.md](plan.md)
**Estado en la versión 1.0.0**: 10 de 13 tareas de historias completadas.

Formato: `[X]` hecho · `[ ]` pendiente · `[USn]` historia de la spec.

## Fase 1: Base compartida

- [X] T001 Esquema MySQL v2 y migración de la Fase D (`database/`)
- [X] T002 Autenticación JWT y permisos por rol en el backend (`backend/src/middlewares/auth.js`)
- [X] T003 Cliente `fetch` con manejo de 401/403 (`FRONTEND/src/services/api.js`)

## Fase 2: Historia 1 — Registrar un especialista (P1) · HU-24

- [X] T004 [US1] API `POST /api/especialistas` (crea también su usuario con contraseña inicial)
- [X] T005 [US1] Formulario de alta con validación

## Fase 3: Historia 2 — Listar especialistas (P1) · HU-25

- [X] T006 [US2] API `GET /api/especialistas`
- [X] T007 [US2] Tabla con estados de carga, vacío y error

## Fase 4: Historia 3 — Buscar especialistas (P2) · HU-26

- [X] T008 [US3] Búsqueda en la tabla (lado cliente)

## Fase 5: Historia 4 — Ver el detalle de un especialista (P2) · HU-27

- [X] T009 [US4] API `GET /api/especialistas/:id`
- [ ] T010 [US4] Pantalla de detalle propia (hoy se ve en la fila y en el formulario)

## Fase 6: Historia 5 — Editar un especialista (P1) · HU-28

- [X] T011 [US5] API `PUT /api/especialistas/:id`
- [X] T012 [US5] Diálogo de edición precargado

## Fase 7: Historia 6 — Cambiar el estado de un especialista (P1) · HU-29

- [X] T013 [US6] API `PATCH /api/especialistas/:id/estado`
- [X] T014 [US6] Activar/inactivar con confirmación

## Fase 8: Historia 7 — Eliminar un especialista (P3) · HU-30

- [ ] T015 [US7] Eliminar especialista

## Fase 9: Historia 8 — Ver mi información como especialista (P3) · HU-31

- [ ] T016 [US8] Pantalla «Mi información» del especialista
