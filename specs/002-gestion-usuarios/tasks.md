# Tasks: Gestión de usuarios

**Input**: [spec.md](spec.md) · [plan.md](plan.md)
**Estado en la versión 1.0.0**: 3 de 12 tareas de historias completadas.

Formato: `[X]` hecho · `[ ]` pendiente · `[USn]` historia de la spec.

## Fase 1: Base compartida

- [X] T001 Esquema MySQL v2 y migración de la Fase D (`database/`)
- [X] T002 Autenticación JWT y permisos por rol en el backend (`backend/src/middlewares/auth.js`)
- [X] T003 Cliente `fetch` con manejo de 401/403 (`FRONTEND/src/services/api.js`)

## Fase 2: Historia 1 — Registrar un usuario (P1) · HU-11

- [ ] T004 [US1] API de alta genérica `POST /api/usuarios`
- [ ] T005 [US1] Formulario «Nuevo usuario»

## Fase 3: Historia 2 — Listar usuarios (P1) · HU-12

- [X] T006 [US2] API `GET /api/usuarios`
- [ ] T007 [US2] Pantalla de listado de usuarios (hoy solo se ven agrupados por rol)

## Fase 4: Historia 3 — Buscar usuarios (P2) · HU-13

- [ ] T008 [US3] Búsqueda de usuarios

## Fase 5: Historia 4 — Ver el detalle de un usuario (P2) · HU-14

- [ ] T009 [US4] Pantalla de detalle de usuario

## Fase 6: Historia 5 — Editar un usuario (P2) · HU-15

- [ ] T010 [US5] API y formulario de edición de usuario

## Fase 7: Historia 6 — Cambiar el estado de un usuario (P1) · HU-16

- [X] T011 [US6] API `PATCH /api/usuarios/:id/estado`
- [X] T012 [US6] Activar/inactivar usuario desde el detalle del rol

## Fase 8: Historia 7 — Eliminar un usuario (P3) · HU-17

- [ ] T013 [US7] Eliminar usuario

## Fase 9: Historia 8 — Ver y editar mi información (P2) · HU-18

- [ ] T014 [US8] Pantalla «Mi información» (existe `GET /api/auth/me`, falta la vista y la edición)

## Fase 10: Historia 9 — Generar el reporte de usuarios (P3) · HU-19

- [ ] T015 [US9] Reporte de usuarios
