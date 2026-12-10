# Tasks: Roles y permisos

**Input**: [spec.md](spec.md) · [plan.md](plan.md)
**Estado en la versión 1.0.0**: 14 de 17 tareas de historias completadas.

Formato: `[X]` hecho · `[ ]` pendiente · `[USn]` historia de la spec.

## Fase 1: Base compartida

- [X] T001 Esquema MySQL v2 y migración de la Fase D (`database/`)
- [X] T002 Autenticación JWT y permisos por rol en el backend (`backend/src/middlewares/auth.js`)
- [X] T003 Cliente `fetch` con manejo de 401/403 (`FRONTEND/src/services/api.js`)

## Fase 2: Historia 1 — Registrar un rol (P1) · HU-01

- [X] T004 [US1] API `POST /api/roles` con validación (nombre único → 409, campos → 422)
- [X] T005 [US1] Diálogo «Nuevo rol» en `pages/admin/roles.html` con errores junto al campo

## Fase 3: Historia 2 — Editar un rol (P1) · HU-02

- [X] T006 [US2] API `PUT /api/roles/:id`
- [X] T007 [US2] Diálogo de edición precargado con el rol de la fila

## Fase 4: Historia 3 — Listar roles (P2) · HU-03

- [X] T008 [US3] API `GET /api/roles` (incluye permisos y usuarios)
- [X] T009 [US3] Tabla de roles con estados de carga, vacío y error

## Fase 5: Historia 4 — Ver el detalle de un rol (P2) · HU-04

- [X] T010 [US4] Diálogo de detalle con permisos por módulo y usuarios

## Fase 6: Historia 5 — Buscar roles (P2) · HU-05

- [X] T011 [US5] Búsqueda y filtro por estado en la tabla (lado cliente)
- [ ] T012 [US5] Búsqueda en servidor con `GET /api/roles?q=`

## Fase 7: Historia 6 — Cambiar el estado de un rol (P1) · HU-06

- [X] T013 [US6] API `PATCH /api/roles/:id/estado` (inactiva usuarios del rol en la misma transacción, RN-03)
- [X] T014 [US6] Botón activar/inactivar con confirmación

## Fase 8: Historia 7 — Eliminar un rol (P2) · HU-07

- [ ] T015 [US7] API `DELETE /api/roles/:id`
- [ ] T016 [US7] Acción «Eliminar rol» en la pantalla

## Fase 9: Historia 8 — Asignar permisos a un rol (P1) · HU-08

- [X] T017 [US8] API `GET /api/permisos` y permisos en el cuerpo de POST/PUT
- [X] T018 [US8] Casillas de permisos por módulo en el formulario

## Fase 10: Historia 9 — Retirar un permiso de un rol (P2) · HU-09

- [X] T019 [US9] Retirar un permiso desmarcándolo al editar el rol

## Fase 11: Historia 10 — Listar los permisos de un rol (P2) · HU-10

- [X] T020 [US10] Listado de permisos del rol en el diálogo de detalle
