# Tasks: Historia clínica

**Input**: [spec.md](spec.md) · [plan.md](plan.md)
**Estado en la versión 1.0.0**: 8 de 11 tareas de historias completadas.

Formato: `[X]` hecho · `[ ]` pendiente · `[USn]` historia de la spec.

## Fase 1: Base compartida

- [X] T001 Esquema MySQL v2 y migración de la Fase D (`database/`)
- [X] T002 Autenticación JWT y permisos por rol en el backend (`backend/src/middlewares/auth.js`)
- [X] T003 Cliente `fetch` con manejo de 401/403 (`FRONTEND/src/services/api.js`)

## Fase 2: Historia 1 — Abrir la historia clínica con la anamnesis (P1) · HU-71

- [X] T004 [US1] API `PUT /api/historias/:id_paciente` (antecedentes, alergias)
- [X] T005 [US1] Formulario de anamnesis y alertas

## Fase 3: Historia 2 — Registrar la evolución de una atención (P1) · HU-72

- [X] T006 [US2] API `POST /api/historias/:id_paciente/consultas`
- [X] T007 [US2] Registro de la consulta ligada a la cita

## Fase 4: Historia 3 — Registrar y consultar el odontograma (P1) · HU-73

- [X] T008 [US3] API de odontograma con catálogo FDI completo (B-11)
- [X] T009 [US3] Odontograma interactivo

## Fase 5: Historia 4 — Adjuntar radiografías e imágenes (P2) · HU-74

- [ ] T010 [US4] Adjuntar radiografías e imágenes

## Fase 6: Historia 5 — Consultar la historia clínica (P1) · HU-75

- [X] T011 [US5] API `GET /api/historias/:id_paciente`
- [X] T012 [US5] Consulta de la historia (personal y paciente)

## Fase 7: Historia 6 — Registrar el plan de tratamiento (P1) · HU-76

- [ ] T013 [US6] Plan de tratamiento

## Fase 8: Historia 7 — Registrar el consentimiento informado (P2) · HU-77

- [ ] T014 [US7] Consentimiento informado
