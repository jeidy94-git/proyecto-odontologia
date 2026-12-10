# Tasks: Tratamientos

**Input**: [spec.md](spec.md) · [plan.md](plan.md)
**Estado en la versión 1.0.0**: 11 de 11 tareas de historias completadas.

Formato: `[X]` hecho · `[ ]` pendiente · `[USn]` historia de la spec.

## Fase 1: Base compartida

- [X] T001 Esquema MySQL v2 y migración de la Fase D (`database/`)
- [X] T002 Autenticación JWT y permisos por rol en el backend (`backend/src/middlewares/auth.js`)
- [X] T003 Cliente `fetch` con manejo de 401/403 (`FRONTEND/src/services/api.js`)

## Fase 2: Historia 1 — Crear un tratamiento (P1) · HU-50

- [X] T004 [US1] API `POST /api/servicios`
- [X] T005 [US1] Formulario de alta

## Fase 3: Historia 2 — Editar un tratamiento (P2) · HU-51

- [X] T006 [US2] API `PUT /api/servicios/:id`
- [X] T007 [US2] Diálogo de edición

## Fase 4: Historia 3 — Cambiar el estado de un tratamiento (P1) · HU-52

- [X] T008 [US3] API `PATCH /api/servicios/:id/estado`
- [X] T009 [US3] Activar/inactivar con confirmación

## Fase 5: Historia 4 — Eliminar un tratamiento (P3) · HU-53

- [X] T010 [US4] API `DELETE /api/servicios/:id`
- [X] T011 [US4] Eliminar con confirmación

## Fase 6: Historia 5 — Listar los tratamientos (P1) · HU-54

- [X] T012 [US5] API `GET /api/servicios` y `GET /api/tratamientos` (pública)
- [X] T013 [US5] Tabla y catálogo de la landing

## Fase 7: Historia 6 — Buscar tratamientos (P2) · HU-55

- [X] T014 [US6] Búsqueda en la tabla (lado cliente)
