# DentalCare · Centro Odontológico (Rionegro)

Sistema de gestión del consultorio: landing pública, ingreso por roles (Administrador, Asistente, Odontólogo y Paciente) y una pantalla por módulo, conectada a una **API REST en Node.js + Express** sobre **MySQL**.

**Versión:** 1.0.0 (Fase D: integración frontend ↔ backend ↔ MySQL) · historial en [`CAMBIOS.md`](CAMBIOS.md)

> Los datos de demostración (pacientes, especialistas, precios y sedes) son ficticios.

## Estructura

```
index.html · login.html   landing pública y acceso por roles
pages/                    pantallas por rol: admin/, asistente/, doctor/, paciente/
css/                      sistema de diseño Atomic Design: 00-tokens · 01-base · 02-atoms ·
                          03-molecules · 04-organisms · 05-templates · 06-responsive · 07-roles
js/api.js                 cliente fetch: URL de la API, token JWT, guard de sesión y manejo de 401/403
js/ui.js                  utilidades de pantalla: tablas, formularios, errores por campo, avisos
js/modulos/               un script por pantalla (citas, pacientes, historia, pagos, roles…)
js/navigation.js          menús, diálogos, pestañas y búsqueda en tablas
FRONTEND/                 configuración del cliente (src/config.js, .env.example) y servicio de festivos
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
3. **Frontend**: abrir `index.html` con Live Server o ejecutar `node tests/e2e/server.mjs` (http://127.0.0.1:5600/). El origen del frontend debe estar en `CORS_ORIGIN` del `.env`; si Live Server usa el puerto 5502 (`.vscode/settings.json`), agrega `http://127.0.0.1:5502`.

La URL de la API es `http://localhost:3000/api` por defecto (`js/api.js`). Para otra dirección, define `window.DC_API_URL` antes de cargar `js/api.js`.

## Variables de entorno

| Archivo | Uso |
|---|---|
| [`backend/.env.example`](backend/.env.example) | Puerto, zona horaria, conexión MySQL, `JWT_SECRET`, `CORS_ORIGIN` |
| [`FRONTEND/.env.example`](FRONTEND/.env.example) | URL de la API, URL de Nager.Date y país para festivos |

Los archivos `.env` reales no se suben al repositorio (`.gitignore`).

## Usuarios de demostración

Credenciales en [`backend/README.md`](backend/README.md#credenciales-dummy). Las contraseñas se guardan con bcrypt en la base.

## Pruebas

- Integración en navegador: `node tests/e2e/integracion.test.mjs` (con el backend y el servidor estático arriba; usa una base de **prueba**, porque crea y borra datos).
- Pruebas manuales de UI por pantalla: [`docs/checklist-pruebas-ui.md`](docs/checklist-pruebas-ui.md).

## Metodología

- **Spec-Driven Development con spec-kit**: [`specs/README.md`](specs/README.md) tiene el índice de las 13 specs y su cobertura.
- **Gitflow**: `main` (entregas con tag), `develop` (integración), una rama por spec (`001-…` a `013-…`) unida a `develop` por pull request, `release/1.0.0` y tag `v1.0.0`.
