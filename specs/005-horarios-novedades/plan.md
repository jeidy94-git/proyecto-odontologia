# Implementation Plan: Horarios, novedades y asistencia

**Branch**: `005-horarios-novedades` | **Date**: 2026-12-09 | **Spec**: [spec.md](spec.md)
**Input**: Feature specification from `specs/005-horarios-novedades/spec.md`

## Summary

Horario de atención por especialista (base de RN-02 para agendar) y novedades del personal (cada quien registra las suyas; GESTIONAR_NOVEDADES puede con todas).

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
pages/admin/especialistas.html
pages/asistente/novedades.html
pages/doctor/novedades.html
FRONTEND/src/pages/modulos/especialistas.js
FRONTEND/src/pages/modulos/novedades.js
backend/src/routes/novedades.routes.js
backend/src/services/novedades.service.js
backend/src/repositories/novedad.repository.js
```

## Desviaciones respecto a la spec (justificadas)

- Base de la API: `/api` en lugar de `/api/v1` (la Fase D ya estaba integrada y probada con esa base).
- Las respuestas devuelven el recurso en JSON directo y los errores como `{ success: false, status, message, fields, code }`, sin el sobre `{ ok, data, meta, error }`.
- Editar una franja de horario se resuelve quitándola y creando otra.

## Complexity Tracking

Sin violaciones que justificar.
