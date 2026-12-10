# Implementation Plan: Roles y permisos

**Branch**: `001-roles-permisos` | **Date**: 2026-12-09 | **Spec**: [spec.md](spec.md)
**Input**: Feature specification from `specs/001-roles-permisos/spec.md`

## Summary

Administración de roles y de la matriz rol-permiso (RN-01). Un rol se crea o edita con sus permisos en una sola operación; inactivar un rol inactiva a sus usuarios (RN-03).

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
pages/admin/roles.html
FRONTEND/src/pages/modulos/roles.js
backend/src/routes/roles.routes.js
backend/src/services/roles.service.js
backend/src/repositories/rol.repository.js
backend/src/utils/permisos.js
```

## Desviaciones respecto a la spec (justificadas)

- Base de la API: `/api` en lugar de `/api/v1` (la Fase D ya estaba integrada y probada con esa base).
- Las respuestas devuelven el recurso en JSON directo y los errores como `{ success: false, status, message, fields, code }`, sin el sobre `{ ok, data, meta, error }`.
- Los permisos se envían dentro de `POST/PUT /api/roles` (transacción única); no existe `PUT /roles/:id/permisos` aparte.
- La búsqueda de HU-05 filtra en el cliente sobre la tabla ya cargada, no con `?q=`.

## Complexity Tracking

Sin violaciones que justificar.
