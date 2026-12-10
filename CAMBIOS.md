# CAMBIOS

Historial del proyecto por versión y fase. Los cambios de la base de datos están detallados en [`database/CAMBIOS.md`](database/CAMBIOS.md).

## [Sin publicar]

### Añadido
- **Mi perfil** en el menú de usuario de los cuatro roles (`GET`/`PUT /api/auth/perfil`). Cada usuario edita su nombre, apellidos, celular y correo, y opcionalmente su contraseña (pide la actual, `PASSWORD_RE`, bcrypt). No puede cambiar su rol, su estado ni otra cuenta (`403`).
  - `usuario` y su ficha (`paciente` o `personal`) se guardan en una transacción, con registro en la auditoría.
  - La barra superior se refresca al guardar.
  - Frontend: `#tpl-perfil-item` y `#tpl-dlg-perfil` en `organisms/organisms.html`, la lógica en `templates/ui.js` y `sesion.actualizar()` en `services/api.js`.
  - Pruebas: `tests/e2e/perfil.test.mjs`.
- `npm run acceso-paciente` (`backend/scripts/acceso-paciente.js`) crea o reactiva el usuario de un paciente registrado desde la aplicación, que antes no tenía forma de iniciar sesión. Lo hace en una transacción, con hash bcrypt y registro en la auditoría.
- `tests/e2e/historia-permisos.test.mjs`: 25 casos de permisos de la historia clínica por rol.
- `backend/README.md`: cómo dar acceso a un paciente y una tabla de quién puede qué en la historia clínica.

### Corregido
- «Mi historia clínica» del paciente: la miga de pan vuelve a decir «Mi historia clínica». En la limpieza de 1.1.0 se había cambiado por «—» como si fuera un dato, pero es el título fijo de la página.
- Login: las 4 pestañas de perfil caben completas en móvil y escritorio, y la nota del pie ya no habla de cuentas de demostración.
- Con Live Server faltaban plantillas («Falta la plantilla #tpl-opcion»): los archivos de plantillas quedan envueltos en `<body>` para que el script que inyecta Live Server no caiga dentro de un `<template>`.

## [1.1.0] — 2026-12-10

Auditoría del frontend contra la rúbrica (Atomic Design, SDD con spec-kit y Gitflow).

### Cambiado
- **Estructura (C2)**: el frontend pasa de la raíz del repositorio a `FRONTEND/src/`, por niveles de Atomic Design: `atoms/`, `molecules/`, `organisms/` (CSS del nivel y sus `<template>`), `templates/` (layout, `navigation.js` y `ui.js`), `pages/` (pantallas por rol y `pages/modulos/`), `services/`, `assets/css/` y `config.js`. Se movió con `git mv` (historial conservado).
  - `partials/ui.html` se repartió en `atoms/atoms.html`, `molecules/molecules.html` y `organisms/organisms.html`; los parciales de cada pantalla quedaron en `organisms/`.
  - `js/api.js` → `services/api.js`. Se quitó el `services/api.js` anterior (ESM que ninguna página cargaba, con la base `/api/v1` y otra clave de token).
  - `config.js` es ahora un script clásico (`window.DC_CONFIG`) con `API_URL`, `FESTIVOS_URL` y `PAIS`; `FRONTEND/.env.example` documenta esos valores sin variables `VITE_` (no hay empaquetador).
  - Live Server sirve `FRONTEND/src` (`.vscode/settings.json`) y `tests/e2e/server.mjs` también.
- **Regla C3 — sin datos de ejemplo en el HTML**: las páginas ya no traen registros escritos a mano que se veían con el backend apagado.
  - Cada tabla tiene su fila en `<template data-fila>` (sin datos) y `ui.filas()` la clona.
  - Fuera las fichas de historia por paciente, los diálogos repetidos por registro y las opciones de pacientes de los `<select>`: `historia.html` pasa de unos 4 MB a 140 KB y `pagos.html` de 486 KB a 65 KB.
  - El calendario y las notificaciones quedan vacíos en el HTML; los arma el JS desde la API.
  - Página pública: tratamientos y equipo desde `<template>`, con bloques de estado (cargando, vacío y error) maquetados. La tarjeta de «próxima cita» y el menú de especialistas ya no muestran personas ni fechas inventadas.
  - `login.html` ya no trae las credenciales de demostración escritas en los campos.
- **Regla C3 — `fetch()` solo en `services/`**: la solicitud web de la página pública usa `DC.api` (antes era un `fetch` en `navigation.js`), y las plantillas se descargan con `api.parcial()`.
- Constitución 2.0.0: el principio V describe la estructura por niveles y la regla C3 como no negociable.
- Specs: sección `## Clarifications` en las 13 (registro de decisiones ya tomadas), `Status` según sus tareas y rutas de código actualizadas a `FRONTEND/src/`.

### Añadido
- **Spec 013 — festivos con Nager.Date** (T006–T009): `services/festivos.js` con caché por año en `sessionStorage`. El festivo se marca en las vistas día, semana y mes de las agendas y bloquea «Agendar» (recepción y paciente). Si Nager.Date no responde, se ve un aviso y la agenda sigue sin marcas.
- Pruebas E2E nuevas: `tests/e2e/sin-backend.test.mjs` (backend apagado: estado de error y ningún dato de ejemplo) y `tests/e2e/festivos.test.mjs` (spec 013).

### Corregido
- Se veía un «false» suelto en el formulario de `paciente/agendar.html`.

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
- Refactor sin `innerHTML` (rama `refactor/templates-sin-innerhtml`, PR #18): la estructura de átomos, moléculas y organismos que antes armaba JavaScript con texto ahora está maquetada en `<template>` dentro de archivos fijos de `partials/`: `ui.html` (íconos, botones, insignias, avisos, notificaciones, listas), `citas.html` (calendario), `historia.html` (odontograma y consultas), `inicio.html` y `pagos.html`.
  - `js/ui.js` descarga esos parciales con `fetch` + `DOMParser`, y los módulos los clonan con `content.cloneNode(true)`. Solo rellenan `textContent`, atributos y clases.
  - Parciales añadidos después: `landing.html` (insignias y fila «Incluye» de la página pública) y `reportes.html` (piezas SVG de las gráficas —guía, barra, categoría, enlace— y la fila de su tabla equivalente). En `ui.html` se agregaron `tpl-mensaje-destacado` (mensajes de confirmación con el nombre en negrita) y `tpl-error-formulario` (error del login).
  - Ningún archivo de `js/` usa `innerHTML`, `insertAdjacentHTML`, `outerHTML` ni `createElement`.

### Pendiente conocido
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
