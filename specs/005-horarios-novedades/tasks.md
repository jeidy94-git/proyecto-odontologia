# Tasks: Horarios, novedades y asistencia

**Input**: [spec.md](spec.md) · [plan.md](plan.md)
**Estado en la versión 1.0.0**: 12 de 16 tareas de historias completadas.

Formato: `[X]` hecho · `[ ]` pendiente · `[USn]` historia de la spec.

## Fase 1: Base compartida

- [X] T001 Esquema MySQL v2 y migración de la Fase D (`database/`)
- [X] T002 Autenticación JWT y permisos por rol en el backend (`backend/src/middlewares/auth.js`)
- [X] T003 Cliente `fetch` con manejo de 401/403 (`FRONTEND/src/services/api.js`)

## Fase 2: Historia 1 — Configurar el horario de un especialista (P1) · HU-32

- [X] T004 [US1] API `POST /api/especialistas/:id/horarios`
- [X] T005 [US1] Formulario de franja en el diálogo de horarios

## Fase 3: Historia 2 — Consultar, editar e inactivar horarios (P1) · HU-33

- [X] T006 [US2] Consultar y quitar franjas (`DELETE /api/especialistas/horarios/:id_horario`)
- [ ] T007 [US2] Editar e inactivar una franja sin borrarla

## Fase 4: Historia 3 — Registrar una novedad de horario (P2) · HU-34

- [X] T008 [US3] API `POST /api/novedades`
- [X] T009 [US3] Formulario de novedad

## Fase 5: Historia 4 — Listar novedades (P2) · HU-35

- [X] T010 [US4] API `GET /api/novedades`
- [X] T011 [US4] Tabla de novedades

## Fase 6: Historia 5 — Ver el detalle de una novedad (P3) · HU-36

- [ ] T012 [US5] Pantalla de detalle de la novedad

## Fase 7: Historia 6 — Buscar novedades (P3) · HU-37

- [X] T013 [US6] Búsqueda en la tabla (lado cliente)

## Fase 8: Historia 7 — Editar una novedad (P2) · HU-38

- [X] T014 [US7] API `PUT /api/novedades/:id`
- [X] T015 [US7] Edición desde la fila

## Fase 9: Historia 8 — Eliminar una novedad (P3) · HU-39

- [X] T016 [US8] API `DELETE /api/novedades/:id`
- [X] T017 [US8] Eliminar con confirmación

## Fase 10: Historia 9 — Cambiar el estado de una novedad (P2) · HU-40

- [ ] T018 [US9] Cambiar el estado de una novedad (API y UI)

## Fase 11: Historia 10 — Registrar la asistencia del personal (P2) · HU-41

- [ ] T019 [US10] Registro de asistencia del personal
