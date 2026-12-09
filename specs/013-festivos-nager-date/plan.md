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
- **V. Frontend vanilla**: sin frameworks. **Pendiente**: varias pantallas arman HTML con `innerHTML`; se corrige en la rama `refactor/templates-sin-innerhtml` (clonar `<template>`).

## Project Structure

### Source Code

```text
FRONTEND/src/config.js
FRONTEND/src/services/api.js
FRONTEND/.env.example
```

## Desviaciones respecto a la spec (justificadas)



## Complexity Tracking

Sin violaciones que justificar.
