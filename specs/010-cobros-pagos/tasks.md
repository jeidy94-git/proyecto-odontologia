# Tasks: Cobros y planes de pago

**Input**: [spec.md](spec.md) · [plan.md](plan.md)
**Estado en la versión 1.0.0**: 12 de 16 tareas de historias completadas.

Formato: `[X]` hecho · `[ ]` pendiente · `[USn]` historia de la spec.

## Fase 1: Base compartida

- [X] T001 Esquema MySQL v2 y migración de la Fase D (`database/`)
- [X] T002 Autenticación JWT y permisos por rol en el backend (`backend/src/middlewares/auth.js`)
- [X] T003 Cliente `fetch` con manejo de 401/403 (`FRONTEND/src/services/api.js`)

## Fase 2: Historia 1 — Registrar un cobro (P1) · HU-78

- [X] T004 [US1] API `POST /api/ventas`
- [X] T005 [US1] Formulario de nuevo cobro

## Fase 3: Historia 2 — Seleccionar la cita del cobro (P1) · HU-79

- [ ] T006 [US2] Seleccionar la cita del cobro

## Fase 4: Historia 3 — Agregar o quitar tratamientos del cobro (P1) · HU-80

- [X] T007 [US3] Elegir los tratamientos al crear el cobro
- [ ] T008 [US3] Agregar o quitar tratamientos de un cobro ya creado

## Fase 5: Historia 4 — Listar y ver los cobros (P1) · HU-81

- [X] T009 [US4] API `GET /api/ventas` y `GET /api/ventas/:id`
- [X] T010 [US4] Tabla y detalle con abonos

## Fase 6: Historia 5 — Buscar cobros (P2) · HU-82

- [X] T011 [US5] Búsqueda y filtros en la tabla (lado cliente)

## Fase 7: Historia 6 — Anular un cobro (P2) · HU-83

- [ ] T012 [US6] Anular un cobro

## Fase 8: Historia 7 — Generar el comprobante en PDF (P2) · HU-84

- [ ] T013 [US7] Comprobante en PDF

## Fase 9: Historia 8 — Ver mis pagos como paciente (P2) · HU-85

- [X] T014 [US8] Pantalla «Mis pagos» del paciente

## Fase 10: Historia 9 — Crear un plan de pago por cuotas (P1) · HU-86

- [X] T015 [US9] Modalidad CONTADO o CRÉDITO con número de cuotas

## Fase 11: Historia 10 — Registrar un abono (P1) · HU-87

- [X] T016 [US10] API `POST /api/ventas/:id/abonos` y pago en línea
- [X] T017 [US10] Registrar abono desde el detalle

## Fase 12: Historia 11 — Consultar los pagos pendientes (P2) · HU-88

- [X] T018 [US11] API `GET /api/ventas/resumen` (pendientes y saldo por cobrar)
- [X] T019 [US11] KPI y filtro de pendientes
