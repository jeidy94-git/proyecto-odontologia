# Tasks: Festivos (Nager.Date) en la agenda de citas

**Input**: [spec.md](spec.md) · [plan.md](plan.md)
**Estado en la versión 1.1.0**: 6 de 6 tareas de historias completadas (en 1.0.0 eran 2 de 6).

Formato: `[X]` hecho · `[ ]` pendiente · `[USn]` historia de la spec.

## Fase 1: Base compartida

- [X] T001 Esquema MySQL v2 y migración de la Fase D (`database/`)
- [X] T002 Autenticación JWT y permisos por rol en el backend (`backend/src/middlewares/auth.js`)
- [X] T003 Cliente `fetch` con manejo de 401/403 (`FRONTEND/src/services/api.js`)

## Fase 2: Historia 1 — Ver los festivos en la agenda (P1) · HU-F1

- [X] T004 [US1] Configuración `FESTIVOS_URL` y `PAIS` en `FRONTEND/src/config.js` y `FRONTEND/.env.example`
- [X] T005 [US1] Servicio `DC.festivos.delAnio(año)` / `deAnios(…)` en `FRONTEND/src/services/festivos.js`
- [X] T006 [US1] Marcar los festivos en el calendario de la agenda (vistas día, semana y mes; plantilla `tpl-cal-festivo`) · prueba: `tests/e2e/festivos.test.mjs` HU-F1

## Fase 3: Historia 2 — Evitar agendar en un festivo (P1) · HU-F2

- [X] T007 [US2] Avisar y bloquear la selección de un festivo en «Agendar» (recepción, admin y paciente) · prueba: HU-F2

## Fase 4: Historia 3 — Funcionar aunque Nager.Date no responda (P2) · HU-F3

- [X] T008 [US3] Estados de carga y error maquetados (`[data-festivos]`), y degradación sin festivos si Nager.Date no responde · prueba: HU-F3
- [X] T009 [US3] Caché por año en `sessionStorage` (`dc_festivos_CO_<año>`) · prueba: HU-F3
