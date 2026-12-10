# Feature Specification: Festivos (Nager.Date) en la agenda de citas

**Feature Branch**: `013-festivos-nager-date`  
**Created**: 2026-12-09  
**Status**: Implementada · 9 de 9 tareas en `tasks.md`  
**Proyecto**: Sistema de Gestión del Consultorio Odontológico (Centro Odontológico (Rionegro)) · **Spec adicional de API externa** (rúbrica: «013 — festivos (Nager.Date) en agenda de citas») · **Depende de**: `008-citas`, `005-horarios-novedades`  
**Input**: "Mostrar los días festivos de Colombia en la agenda de citas, consultándolos en la API pública Nager.Date, para que el personal y los pacientes no agenden en esos días."

> Spec adicional que no viene del SRS v2.0: integra un servicio web de terceros. Sigue la estructura de `spec-template.md` de spec-kit.

## Clarifications

### Session 2026-12-10 (registro de decisiones)

> Registro a posteriori: estas preguntas se resolvieron durante la Fase D (o, en la 013, al implementarla) y ya estaban documentadas en `plan.md` → «Desviaciones». Se consignan aquí en el formato de `/speckit.clarify`.

- Q: ¿La API usa la base `/api/v1` que propone el SRS? → A: No. Se usa `/api`: la Fase D ya estaba integrada y probada con esa base (ver `plan.md`).
- Q: ¿Las respuestas usan el sobre `{ ok, data, meta, error }`? → A: No. El recurso se devuelve en JSON directo y los errores como `{ success: false, status, message, fields, code }`; el cliente (`FRONTEND/src/services/api.js`) convierte `fields` en mensajes junto a cada campo.
- Q: ¿Dónde se hace la llamada a Nager.Date? → A: En `FRONTEND/src/services/festivos.js` (el `fetch` solo vive en `services/`), con la URL y el país de `FRONTEND/src/config.js`.
- Q: ¿Qué pasa con una cita que ya existía en un día que es festivo? → A: Se sigue mostrando en la agenda; lo que no se ofrece son franjas libres nuevas en ese día.
- Q: ¿El backend también rechaza citas en festivos? → A: No en esta versión: la spec es de cliente (RF-FES-04). Si Nager.Date no responde, se puede agendar y recepción confirma la cita.
- Q: ¿Cómo se bloquea el formulario? → A: Aviso maquetado bajo la fecha, selector de horas deshabilitado y la fecha marcada como inválida (`setCustomValidity`), así el formulario no se envía.

## Escenarios de usuario y pruebas (User Scenarios & Testing) *(obligatorio)*

### Historia 1 — Ver los festivos en la agenda (Prioridad: P1) · HU-F1

**Como** Asistente, Administrador u Odontólogo, **quiero** ver marcados los días festivos en el calendario de la agenda, **para** no programar citas cuando el centro no atiende.

**Por qué esta prioridad (Why this priority)**: Evita citas en días sin atención y es la pantalla que la rúbrica evalúa para la integración externa.

**Prueba independiente (Independent Test)**: Abrir `pages/asistente/agenda.html` en una semana con festivo (p. ej. la del 8 de diciembre) y verificar que el día aparece marcado con su nombre.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** que la semana visible contiene un festivo de Colombia, **cuando** se carga la agenda, **entonces** ese día muestra la etiqueta «Festivo: <nombre local>».
2. **Dado** que cambio de semana o de año, **cuando** se pinta el calendario, **entonces** se usan los festivos del año correspondiente.

### Historia 2 — Evitar agendar en un festivo (Prioridad: P1) · HU-F2

**Como** paciente o recepcionista, **quiero** que el formulario me avise si elijo un festivo, **para** escoger otra fecha.

**Prueba independiente (Independent Test)**: En `pages/paciente/agendar.html`, elegir el 25 de diciembre y verificar el aviso y que no se ofrecen horas.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** que selecciono una fecha festiva, **cuando** cambia el campo fecha, **entonces** se muestra «El <fecha> es festivo (<nombre>); elige otro día» y el selector de horas queda deshabilitado.
2. **Dado** una fecha hábil, **cuando** la selecciono, **entonces** el flujo de horas libres de `008-citas` sigue igual.

### Historia 3 — Funcionar aunque Nager.Date no responda (Prioridad: P2) · HU-F3

**Como** usuario de la agenda, **quiero** que la agenda siga funcionando si el servicio de festivos falla, **para** no quedar bloqueado por un tercero.

**Prueba independiente (Independent Test)**: Bloquear `date.nager.at` en el navegador y recargar la agenda.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** que Nager.Date no responde o responde con error, **cuando** carga la agenda, **entonces** se muestra el aviso «No se pudieron consultar los festivos» y el calendario funciona sin marcas.
2. **Dado** que ya se consultó un año, **cuando** vuelvo a la agenda en la misma sesión, **entonces** se reutiliza la respuesta guardada sin repetir la llamada.

### Casos límite (Edge Cases)

- Festivos trasladados a lunes (Ley Emiliani): se toma la fecha `date` que devuelve la API, no la fecha original.
- Semana que cruza de un año a otro: se consultan ambos años.
- La API devuelve un arreglo vacío: se trata como «sin festivos», no como error.

## Requerimientos (Requirements) *(obligatorio)*

### Requerimientos funcionales (Functional Requirements)

- **RF-FES-01**: El sistema DEBE consultar `GET https://date.nager.at/api/v3/PublicHolidays/{año}/CO` para obtener los festivos del año.
- **RF-FES-02**: La URL base y el país DEBEN leerse de la configuración (`FRONTEND/src/config.js` / `.env.example`), no estar escritos en las páginas.
- **RF-FES-03**: La agenda DEBE marcar los días festivos con su nombre local (`localName`).
- **RF-FES-04**: El formulario de agendar DEBE avisar y deshabilitar las horas cuando la fecha elegida es festiva.
- **RF-FES-05**: Ante error de red o HTTP, el sistema DEBE mostrar un aviso no bloqueante y continuar sin festivos.
- **RF-FES-06**: El sistema DEBERÍA guardar la respuesta por año en `sessionStorage` durante la sesión.

### Requerimientos no funcionales aplicables

- Sin librerías: `fetch` nativo; las marcas usan clases de estado sobre nodos ya maquetados (regla de la rúbrica).
- La llamada a Nager.Date no envía datos del usuario ni del paciente.

### Entidades clave (Key Entities)

- **Festivo** (externo, no se guarda en la base): `date` (AAAA-MM-DD), `localName`, `name`, `countryCode`, `types`.

## Criterios de éxito (Success Criteria) *(obligatorio)*

### Resultados medibles (Measurable Outcomes)

- **SC-001**: El 100 % de los festivos de Colombia del año visible aparecen marcados en la agenda.
- **SC-002**: Con Nager.Date caído, la agenda carga y permite agendar en días hábiles.

## Supuestos (Assumptions)

- El centro no atiende en festivos nacionales de Colombia.
- Nager.Date es pública y no requiere clave; no hay secretos que guardar.

## Insumos para `/speckit.plan` (no normativo)

| Método | Ruta | Propósito | HU |
|---|---|---|---|
| GET | `https://date.nager.at/api/v3/PublicHolidays/{año}/CO` | Festivos del año | HU-F1, HU-F2 |

## Trazabilidad

| Historia spec | HU | RF |
|---|---|---|
| 1 | HU-F1 | RF-FES-01, RF-FES-02, RF-FES-03 |
| 2 | HU-F2 | RF-FES-04 |
| 3 | HU-F3 | RF-FES-05, RF-FES-06 |

## Pantallas / UI (Fase D)

Pantallas del frontend vanilla que cubren esta spec. Todas consumen el backend propio con `fetch` (`FRONTEND/src/services/api.js`) y muestran estados de carga, vacío y error.

| Pantalla | Archivo(s) | Endpoint(s) |
|---|---|---|
| Festivos marcados en el calendario de la agenda (pendiente) | `pages/admin/citas.html` · `pages/asistente/agenda.html` · `pages/doctor/agenda.html` | `Nager.Date `GET /api/v3/PublicHolidays/{año}/CO`` |
| Aviso al elegir un festivo al agendar (pendiente) | `pages/paciente/agendar.html` | `Nager.Date` |

### Cobertura de historias en la versión 1.0.0

| HU | Historia | Prioridad | Estado |
|---|---|---|---|
| HU-F1 | Ver los festivos en la agenda | P1 | Parcial |
| HU-F2 | Evitar agendar en un festivo | P1 | Pendiente |
| HU-F3 | Funcionar aunque Nager.Date no responda | P2 | Pendiente |

El detalle por tarea está en [`tasks.md`](tasks.md) y las decisiones técnicas en [`plan.md`](plan.md).
