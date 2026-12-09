# CAMBIOS

Historial del proyecto por versión y fase. Los cambios de la base de datos están detallados en [`database/CAMBIOS.md`](database/CAMBIOS.md).

## [Sin publicar] — rama `refactor/templates-sin-innerhtml`

### Cambiado
- La estructura de átomos, moléculas y organismos que antes armaba JavaScript con texto ahora está maquetada en `<template>` dentro de archivos fijos de `partials/`: `ui.html` (íconos, botones, insignias, avisos, notificaciones, listas), `citas.html` (calendario), `historia.html` (odontograma y consultas), `inicio.html` y `pagos.html`.
- `js/ui.js` descarga esos parciales con `fetch` + `DOMParser`, y los módulos los clonan con `content.cloneNode(true)`. Solo rellenan `textContent`, atributos y clases.
- Parciales añadidos después: `landing.html` (insignias y fila «Incluye» de la página pública) y `reportes.html` (piezas SVG de las gráficas —guía, barra, categoría, enlace— y la fila de su tabla equivalente). En `ui.html` se agregaron `tpl-mensaje-destacado` (mensajes de confirmación con el nombre en negrita) y `tpl-error-formulario` (error del login).
- Ningún archivo de `js/` usa `innerHTML`, `insertAdjacentHTML`, `outerHTML` ni `createElement`.

## [1.0.0] — 2026-12-09

Primera entrega: Fase D, con el frontend conectado al backend y a MySQL.

### Añadido
- Specs de spec-kit `001-roles-permisos` a `012-tablero-indicadores` en `specs/`, cada una con la sección **Pantallas / UI**, `plan.md` y `tasks.md` (con `[X]` solo en lo implementado).
- Spec adicional `013-festivos-nager-date` (API externa Nager.Date). En esta versión solo están hechos la configuración y el servicio en `FRONTEND/src/`; la pantalla queda pendiente.
- `constitution.md` en `.specify/memory/`.
- Carpeta `FRONTEND/` con `src/config.js`, `src/services/api.js` y `.env.example`.
- `docs/`: sustentación, SRS v2.0, historias de usuario y checklist de pruebas de UI.
- Ramas Gitflow: `develop`, ramas por spec, `release/1.0.0` y tag `v1.0.0`.

### Cambiado
- `README.md` actualizado a la Fase D (MySQL, variables de entorno, ejecución y pruebas).
- `backend/README.md`: la introducción y la ejecución ahora describen MySQL en lugar de los datos en memoria.

### Pendiente conocido
- Varias pantallas arman HTML con `innerHTML` en `js/`. Se corregirá en la rama `refactor/templates-sin-innerhtml` clonando elementos `<template>`.
- Historias sin implementar, listadas en el `tasks.md` de cada spec (por ejemplo, `011-insumos` y la recuperación de contraseña).

## Fase D — Integración frontend ↔ backend ↔ MySQL (`1b6058a`)
- Repositorios con SQL real (`mysql2`) para roles, usuarios, especialistas, horarios, novedades, pacientes, tratamientos, citas, historia clínica, odontograma y ventas.
- Una pantalla por módulo y rol en `pages/`, con un script por pantalla en `js/modulos/`.
- Migración `database/migracion_fase_d.sql`: catálogo FDI completo (B-11) y tabla `solicitud_web` (B-12).
- Pruebas de integración en navegador en `tests/e2e/`.

## Fase C y Evidencia 2 — Backend por capas (`5868fd2` · `6206c69` · `26a2d1b` · `efcd8fb`)
- Backend Node.js + Express con JWT, permisos por rol y RN-02 para agendar sin choques.
- Arquitectura routes → controllers → services → repositories, con endpoints públicos (solicitud web, catálogo).

## Fase B — Base de datos v2 (`92c417d`)
- Contraseñas con bcrypt, esquema corregido, migración v1 → v2 y pruebas SQL. Detalle en `database/CAMBIOS.md`.

## APIs externas (`6e07311`)
- DIVIPOLA (datos.gov.co) para la ubicación del paciente y TRM, con manejo de fallos.

## Fases A0–A6 — Frontend (`1ce7709` · `be2bcef` · `a6ac30a` · `cfd9d51` · `261c732`)
- Sistema de diseño Atomic Design (tokens, átomos, moléculas, organismos y templates), pantallas por rol y pruebas e2e.
