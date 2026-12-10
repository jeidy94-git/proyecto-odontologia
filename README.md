# DentalCare · Centro Odontológico (Rionegro)

Sistema de gestión del consultorio: landing pública, ingreso por roles (Administrador, Asistente, Odontólogo y Paciente) y una pantalla por módulo, conectada a una **API REST en Node.js + Express** sobre **MySQL**.

**Versión:** 1.1.0 (frontend en `FRONTEND/src/` por niveles de Atomic Design, sin datos de ejemplo en el HTML y festivos con Nager.Date) · historial en [`CAMBIOS.md`](CAMBIOS.md)

> Los datos de demostración (pacientes, especialistas, precios y sedes) son ficticios.

## Estructura

```
FRONTEND/
  .env.example            API_URL, FESTIVOS_URL y PAIS (documentación; sin secretos)
  src/
    config.js             window.DC_CONFIG: URL del backend y de Nager.Date (la cargan todas las páginas)
    index.html            landing pública (tratamientos y equipo desde la API)
    login.html            acceso por roles
    atoms/                atoms.css + atoms.html (<template>: ícono, botón, insignia, opción, radio…)
    molecules/            molecules.css + molecules.html (<template>: alerta, ítem de lista, mensajes…)
    organisms/            organisms.css + organisms.html (avisos, notificaciones) y un archivo de
                          <template> por pantalla: citas, historia, inicio, landing, pagos, reportes
    templates/            templates.css (layout), navigation.js (menús, diálogos, pestañas, búsqueda)
                          y ui.js (clona los <template>; tablas, formularios, errores por campo)
    pages/                pantallas por rol: admin/, asistente/, doctor/, paciente/
      modulos/            un script por pantalla (citas, pacientes, historia, pagos, roles…)
    services/             api.js (único cliente fetch: token JWT, sesión, 401/403) y festivos.js (Nager.Date)
    assets/css/           tokens, base, responsive y roles
backend/                  API REST por capas: routes → controllers → services → repositories
database/                 esquema MySQL v2, migraciones y CAMBIOS.md de la base
specs/                    specs de spec-kit 001–013 con spec.md, plan.md y tasks.md
.specify/memory/          constitution.md del proyecto (spec-kit)
docs/                     sustentación, SRS, historias de usuario y checklist de pruebas de UI
tests/e2e/                pruebas de integración en navegador real contra el backend y MySQL
postman/                  colecciones y entornos de Postman
```

## Requisitos

- Node.js 20 o superior
- MySQL o MariaDB (por ejemplo XAMPP en el puerto 3306)
- Un servidor estático para el frontend (Live Server de VS Code o `node tests/e2e/server.mjs`)

## Cómo ejecutarlo

1. **Base de datos** (una sola vez):
   ```bash
   mysql -u root < database/dentalcare_bd_v2.sql
   mysql -u root dentalcare_bd < database/migracion_fase_d.sql
   ```
   La migración de la Fase D es idempotente. Detalle de cada cambio en [`database/CAMBIOS.md`](database/CAMBIOS.md).
2. **Backend**:
   ```bash
   cd backend
   cp .env.example .env      # ajustar DB_* y poner un JWT_SECRET de al menos 32 caracteres
   npm install
   npm start                 # http://localhost:3000/api
   ```
3. **Frontend** (HTML/CSS/JS sin compilar; la raíz que se sirve es `FRONTEND/src/`):
   - **Live Server**: `.vscode/settings.json` ya fija la raíz en `/FRONTEND/src` y el puerto 5502 → http://127.0.0.1:5502/index.html
   - **o** `node tests/e2e/server.mjs` → http://127.0.0.1:5600/

   El origen del frontend debe estar en `CORS_ORIGIN` del `backend/.env` (por ejemplo `http://127.0.0.1:5502`).

La URL de la API es `http://localhost:3000/api` por defecto y está en [`FRONTEND/src/config.js`](FRONTEND/src/config.js). Para otra dirección, cámbiala allí o define `window.DC_API_URL` antes de cargar `config.js`.

### Reglas del frontend (rúbrica C3)

- Sin frameworks ni librerías. Ningún archivo usa `innerHTML`, `outerHTML`, `insertAdjacentHTML` ni `createElement`: los componentes se clonan de `<template>` con `content.cloneNode(true)` y solo se rellenan `textContent`, atributos y clases.
- `fetch()` solo en `FRONTEND/src/services/` (además de las plantillas fijas, que también se piden por `api.parcial()`).
- Sin datos de ejemplo en el HTML: las filas, fichas y tarjetas son `<template>` vacíos; los estados de cargando, vacío y error están maquetados y el JS solo los muestra.
- El JWT vive en `localStorage`; no se escribe en el HTML ni en la consola.

## Variables de entorno

| Archivo | Uso |
|---|---|
| [`backend/.env.example`](backend/.env.example) | Puerto, zona horaria, conexión MySQL, `JWT_SECRET`, `CORS_ORIGIN` |
| [`FRONTEND/.env.example`](FRONTEND/.env.example) | Documenta `API_URL`, `FESTIVOS_URL` y `PAIS`; los valores que usa el navegador están en `FRONTEND/src/config.js` (sin empaquetador el navegador no lee `.env`) |

Los archivos `.env` reales no se suben al repositorio (`.gitignore`).

## Usuarios de demostración

Credenciales en [`backend/README.md`](backend/README.md#credenciales-dummy). Las contraseñas se guardan con bcrypt en la base.

## Pruebas

Pruebas en navegador real (Edge o Chrome sin interfaz, sin librerías). Con el backend y `node tests/e2e/server.mjs` arriba:

| Comando | Qué prueba |
|---|---|
| `node tests/e2e/integracion.test.mjs [modulo…]` | Flujos de cada pantalla contra la API y MySQL. Crea y borra datos: úsala contra una base de **prueba** (p. ej. `PORT=3099 DB_NAME=dentalcare_bd_e2e npm start` en `backend/` y `API_URL=http://localhost:3099/api node tests/e2e/server.mjs`) |
| `node tests/e2e/sin-backend.test.mjs` | Backend apagado: cada pantalla muestra su bloque de error y ningún dato de ejemplo (no necesita backend) |
| `node tests/e2e/perfil.test.mjs` | «Mi perfil» en los cuatro roles: guardar y sincronizar `usuario` con `paciente`/`personal`, validación de campos, contraseña actual, correo repetido, cambio de contraseña, rechazo de rol, estado o cuentas ajenas, y en el navegador el menú, el diálogo y el nombre de la barra refrescado. Deja los perfiles como estaban |
| `node tests/e2e/historia-permisos.test.mjs` | Historia clínica por rol contra la API: el paciente solo lee la suya, la recepción no entra, el administrador escribe en todas y el odontólogo solo en las de sus pacientes (RN-01). Devuelve los datos como estaban |
| `node tests/e2e/festivos.test.mjs` | Spec 013: festivos marcados, «Agendar» bloqueado en festivos, caché y Nager.Date caído (necesita internet) |

Pruebas manuales de UI por pantalla: [`docs/checklist-pruebas-ui.md`](docs/checklist-pruebas-ui.md).

## Metodología

- **Spec-Driven Development con spec-kit**: [`specs/README.md`](specs/README.md) tiene el índice de las 13 specs y su cobertura.
- **Gitflow**: `main` (entregas con tag), `develop` (integración), una rama por spec (`001-…` a `013-…`) y ramas `feature/…` / `refactor/…` unidas a `develop` por pull request; `release/1.0.0` → tag `v1.0.0` y `release/1.1.0` → tag `v1.1.0`.
