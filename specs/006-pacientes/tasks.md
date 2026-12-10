# Tasks: Pacientes

**Input**: [spec.md](spec.md) · [plan.md](plan.md)
**Estado en la versión 1.0.0**: 12 de 14 tareas de historias completadas.

Formato: `[X]` hecho · `[ ]` pendiente · `[USn]` historia de la spec.

## Fase 1: Base compartida

- [X] T001 Esquema MySQL v2 y migración de la Fase D (`database/`)
- [X] T002 Autenticación JWT y permisos por rol en el backend (`backend/src/middlewares/auth.js`)
- [X] T003 Cliente `fetch` con manejo de 401/403 (`FRONTEND/src/services/api.js`)

## Fase 2: Historia 1 — Registrar un paciente (P1) · HU-42

- [X] T004 [US1] API `POST /api/pacientes` con validación
- [X] T005 [US1] Formulario de alta

## Fase 3: Historia 2 — Listar pacientes (P1) · HU-43

- [X] T006 [US2] API `GET /api/pacientes` (filtrado por rol)
- [X] T007 [US2] Tabla con estados de carga, vacío y error

## Fase 4: Historia 3 — Buscar pacientes (P1) · HU-44

- [X] T008 [US3] Búsqueda por nombre, documento o correo (lado cliente)

## Fase 5: Historia 4 — Ver el detalle de un paciente (P2) · HU-45

- [X] T009 [US4] API `GET /api/pacientes/:id`
- [X] T010 [US4] Ficha del paciente en la historia clínica

## Fase 6: Historia 5 — Editar un paciente (P2) · HU-46

- [X] T011 [US5] API `PUT /api/pacientes/:id`
- [X] T012 [US5] Diálogo de edición

## Fase 7: Historia 6 — Cambiar el estado de un paciente (P2) · HU-47

- [ ] T013 [US6] Cambiar el estado de un paciente (API y UI)

## Fase 8: Historia 7 — Eliminar un paciente (P3) · HU-48

- [X] T014 [US7] API `DELETE /api/pacientes/:id` (bloqueado si tiene citas o pagos)
- [X] T015 [US7] Eliminar con confirmación

## Fase 9: Historia 8 — Ver y editar mi información como paciente (P2) · HU-49

- [X] T016 [US8] El paciente ve su información en «Mi historia»
- [ ] T017 [US8] El paciente edita su información
