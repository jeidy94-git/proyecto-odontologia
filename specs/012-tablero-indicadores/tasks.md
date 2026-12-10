# Tasks: Tablero de indicadores

**Input**: [spec.md](spec.md) · [plan.md](plan.md)
**Estado en la versión 1.0.0**: 4 de 7 tareas de historias completadas.

Formato: `[X]` hecho · `[ ]` pendiente · `[USn]` historia de la spec.

## Fase 1: Base compartida

- [X] T001 Esquema MySQL v2 y migración de la Fase D (`database/`)
- [X] T002 Autenticación JWT y permisos por rol en el backend (`backend/src/middlewares/auth.js`)
- [X] T003 Cliente `fetch` con manejo de 401/403 (`FRONTEND/src/services/api.js`)

## Fase 2: Historia 1 — Ver los tratamientos del día por especialista (P2) · HU-91

- [X] T004 [US1] KPI «Citas de hoy» y gráfica de citas por odontólogo
- [ ] T005 [US1] Desglose de tratamientos del día por especialista

## Fase 3: Historia 2 — Ver los tratamientos más vendidos del mes (P2) · HU-92

- [X] T006 [US2] Gráfica «Tratamientos más solicitados» por periodo

## Fase 4: Historia 3 — Ver los ingresos del día (P2) · HU-93

- [X] T007 [US3] Recaudado del día en `GET /api/ventas/resumen`

## Fase 5: Historia 4 — Ver los tratamientos activos (P3) · HU-94

- [ ] T008 [US4] Indicador de tratamientos activos en el tablero

## Fase 6: Historia 5 — Ver los insumos con baja existencia (P3) · HU-95

- [ ] T009 [US5] Insumos con baja existencia (depende de 011)

## Fase 7: Historia 6 — Ver el tablero mensual con gráficos (P2) · HU-96

- [X] T010 [US6] Tablero con gráficas y tabla equivalente
