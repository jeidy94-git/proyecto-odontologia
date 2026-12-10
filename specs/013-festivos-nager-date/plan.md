# Implementation Plan: Festivos (Nager.Date) en la agenda de citas

**Branch**: `013-festivos-nager-date` | **Date**: 2026-12-09 | **Spec**: [spec.md](spec.md)
**Input**: Feature specification from `specs/013-festivos-nager-date/spec.md`

## Summary

Consulta los festivos de Colombia en la API pública Nager.Date para marcarlos en la agenda y evitar agendar en esos días.

## Technical Context

**Language/Version**: JavaScript ES2020 en el navegador (vanilla, sin frameworks) · Node.js 22 en el backend
**Primary Dependencies**: Express 5.2, mysql2 3.24, jsonwebtoken 9, bcryptjs 3, cors, dotenv
**Storage**: MySQL / MariaDB (XAMPP) · esquema `database/dentalcare_bd_v2.sql` + `database/migracion_fase_d.sql`
**Testing**: `tests/e2e/integracion.test.mjs` (Node, contra el backend real) y checklist manual de UI en `docs/checklist-pruebas-ui.md`
**Target Platform**: navegador de escritorio y móvil (Live Server) + API en `http://localhost:3000/api`
**Project Type**: web (frontend estático + API REST por capas: routes → controllers → services → repositories)
**Constraints**: JWT en cada petición protegida, permisos por rol (RN-01) validados en el servidor

## Constitution Check

Ver `.specify/memory/constitution.md`.

- **I. La especificación manda**: esta spec se versionó después de construir la Fase D. Las tareas marcadas en `tasks.md` reflejan lo implementado; lo pendiente queda sin marcar.
- **II. Monolito modular con API REST por capas**: cumple (rutas, controladores, servicios y repositorios separados).
- **III. Seguridad**: cumple (bcrypt, JWT, `.env` fuera del repositorio, permisos en el servidor).
- **V. Frontend vanilla**: sin frameworks. Cumple: la estructura de los componentes está en `<template>` de `FRONTEND/src/{atoms,molecules,organisms}/*.html` y se clona con `content.cloneNode(true)`; `FRONTEND/src/` no usa `innerHTML` (refactor de la rama `refactor/templates-sin-innerhtml`, PR #18).

## Project Structure

### Source Code

```text
FRONTEND/.env.example                      FESTIVOS_URL y PAIS (documentados; sin secretos)
FRONTEND/src/config.js                     window.DC_CONFIG.FESTIVOS_URL / PAIS (RF-FES-02)
FRONTEND/src/services/festivos.js          fetch a Nager.Date + caché por año en sessionStorage (RF-FES-01/05/06)
FRONTEND/src/organisms/citas.html          <template id="tpl-cal-festivo"> («Festivo: <nombre>»)
FRONTEND/src/organisms/organisms.css       .is-festivo, .calendar__festivo-marca, .calendar__festivos, .field__hint--festivo
FRONTEND/src/pages/admin/citas.html        bloques [data-festivos] (cargando / error) y aviso [data-festivo-aviso]
FRONTEND/src/pages/asistente/agenda.html   ídem
FRONTEND/src/pages/doctor/agenda.html      bloques [data-festivos] (el odontólogo no agenda)
FRONTEND/src/pages/paciente/agendar.html   aviso [data-festivo-aviso] bajo la fecha
FRONTEND/src/pages/modulos/citas.js        marca en vistas día/semana/mes y bloqueo en «Agendar» (RF-FES-03/04)
FRONTEND/src/pages/modulos/agendar.js      bloqueo en «Agendar» del paciente (RF-FES-04)
tests/e2e/festivos.test.mjs                HU-F1, HU-F2 y HU-F3 en navegador real
```

## Desviaciones respecto a la spec (justificadas)

- La llamada vive en un servicio propio, `services/festivos.js`, y no en `services/api.js`: Nager.Date es un tercero sin token ni sobre de respuesta del backend.
- En un festivo se siguen mostrando las citas que ya existieran; solo se dejan de ofrecer franjas libres.
- El bloqueo es solo de cliente (RF-FES-04): el backend no consulta Nager.Date. Si el servicio no responde, se puede agendar y recepción confirma.
- El formulario se bloquea con `setCustomValidity` en la fecha (además del aviso y del selector deshabilitado) para que no se envíe.



## Complexity Tracking

Sin violaciones que justificar.
