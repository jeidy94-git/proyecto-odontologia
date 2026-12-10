# Tasks: Citas

**Input**: [spec.md](spec.md) · [plan.md](plan.md)
**Estado en la versión 1.0.0**: 17 de 22 tareas de historias completadas.

Formato: `[X]` hecho · `[ ]` pendiente · `[USn]` historia de la spec.

## Fase 1: Base compartida

- [X] T001 Esquema MySQL v2 y migración de la Fase D (`database/`)
- [X] T002 Autenticación JWT y permisos por rol en el backend (`backend/src/middlewares/auth.js`)
- [X] T003 Cliente `fetch` con manejo de 401/403 (`FRONTEND/src/services/api.js`)

## Fase 2: Historia 1 — Registrar una cita (P1) · HU-56

- [X] T004 [US1] API `POST /api/citas` con RN-02
- [X] T005 [US1] Formulario con horas libres (`GET /api/citas/ocupacion`)

## Fase 3: Historia 2 — Ver la agenda de citas (P1) · HU-57

- [X] T006 [US2] API `GET /api/citas`
- [X] T007 [US2] Calendario semanal y lista

## Fase 4: Historia 3 — Ver el detalle de una cita (P2) · HU-58

- [X] T008 [US3] API `GET /api/citas/:id`
- [X] T009 [US3] Panel de detalle de la cita

## Fase 5: Historia 4 — Buscar citas (P2) · HU-59

- [X] T010 [US4] Filtros por fecha, odontólogo, tratamiento y estado (también desde reportes por URL)

## Fase 6: Historia 5 — Editar una cita (P1) · HU-60

- [X] T011 [US5] API `PUT /api/citas/:id` (reprogramar con RN-02)
- [X] T012 [US5] Formulario de reprogramación

## Fase 7: Historia 6 — Eliminar una cita (P3) · HU-61

- [ ] T013 [US6] Eliminar cita (se reemplaza por cancelar)

## Fase 8: Historia 7 — Cambiar el estado de una cita (P1) · HU-62

- [X] T014 [US7] API `PATCH /api/citas/:id/estado`
- [X] T015 [US7] Acciones confirmar, completar y cancelar

## Fase 9: Historia 8 — Añadir tratamientos a una cita (P1) · HU-63

- [X] T016 [US8] Tratamiento de la cita al agendar (uno por cita)
- [ ] T017 [US8] Varios tratamientos por cita

## Fase 10: Historia 9 — Quitar un tratamiento de una cita (P2) · HU-64

- [ ] T018 [US9] Quitar un tratamiento de una cita

## Fase 11: Historia 10 — Listar los tratamientos de una cita (P2) · HU-65

- [ ] T019 [US10] Listar los tratamientos de una cita (N:M)

## Fase 12: Historia 11 — Ver mi agenda como especialista (P1) · HU-66

- [X] T020 [US11] Agenda del odontólogo filtrada por su `id_especialista`

## Fase 13: Historia 12 — Ver mis citas como paciente (P1) · HU-67

- [X] T021 [US12] Pantalla «Mis citas» del paciente

## Fase 14: Historia 13 — Solicitar una cita como paciente (P1) · HU-68

- [X] T022 [US13] Pantalla «Agendar» del paciente y solicitud web pública

## Fase 15: Historia 14 — Reprogramar o cancelar mi cita (P1) · HU-69

- [X] T023 [US14] Reprogramar y cancelar desde «Mis citas»

## Fase 16: Historia 15 — Recordar las citas a los pacientes (P2) · HU-70

- [X] T024 [US15] Campo `recordatorio_enviado` en la cita
- [ ] T025 [US15] Envío de recordatorios
