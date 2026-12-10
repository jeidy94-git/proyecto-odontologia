# Checklist de pruebas de UI · versión 1.1.0

Guion manual por pantalla. Para cada fila, marca los casos que pasan y guarda la captura en [`capturas/`](capturas/) con el nombre indicado (`<pantalla>-exito.png`, `<pantalla>-error.png`, `<pantalla>-movil.png`).

**Preparación:** base con `dentalcare_bd_v2.sql` y `migracion_fase_d.sql`, backend en `http://localhost:3000/api` y frontend servido desde `FRONTEND/src` en un origen incluido en `CORS_ORIGIN`. Credenciales en [`backend/README.md`](../backend/README.md#credenciales-dummy).

**Responsive:** revisar en 375 px (móvil), 768 px (tableta) y 1280 px (escritorio) con las herramientas de desarrollo del navegador.

Fecha de la prueba: 2026-12-09 / 2026-12-10 · Navegador: Navegador web · Quién prueba: Jeidy

| # | Spec | Pantalla | Caso de éxito | Caso de error | Responsive | Captura |
|---|---|---|---|---|---|---|
| 1 | 003 | `login.html` | [x] Ingreso con cada rol lleva a su inicio | [x] Sin conexión con el servidor muestra el aviso de error | [ ] | `login-exito.png`, `error-backend-apagado.png` |
| 2 | 003 | Cerrar sesión (menú de usuario) | [ ] Vuelve a `login.html` y la página protegida ya no abre | [ ] Token vencido o borrado: redirige a login (401) | [ ] | `logout-*.png` |
| 3 | 001 | `pages/admin/roles.html` | [ ] Crear rol con permisos y verlo en la tabla | [ ] Nombre repetido muestra «Ya existe un rol con ese nombre» | [ ] | `roles-*.png` |
| 4 | 002 | Usuarios en el detalle del rol | [ ] Inactivar un usuario y verlo inactivo | [ ] El usuario inactivo no puede iniciar sesión | [ ] | `usuarios-*.png` |
| 5 | 004 | `pages/admin/especialistas.html` | [ ] Crear y editar un especialista | [ ] Correo repetido o contraseña débil muestra el error junto al campo | [ ] | `especialistas-*.png` |
| 6 | 005 | Horarios (diálogo en especialistas) | [ ] Agregar y quitar una franja | [ ] Franja con hora final menor que la inicial es rechazada | [ ] | `horarios-*.png` |
| 7 | 005 | `pages/asistente/novedades.html` | [ ] Registrar, editar y eliminar una novedad propia | [ ] Campos vacíos muestran errores | [ ] | `novedades-*.png` |
| 8 | 006 | `pages/asistente/pacientes.html` | [x] Registrar un paciente y encontrarlo con la búsqueda | [ ] Documento repetido muestra el error | [ ] | `pacientes-exito.png` |
| 9 | 006 | Eliminar paciente | [ ] Paciente sin citas se elimina | [ ] Paciente con citas: mensaje de que no se puede eliminar | [ ] | `pacientes-eliminar-*.png` |
| 10 | 007 | `pages/admin/servicios.html` | [ ] Crear, editar e inactivar un tratamiento | [ ] Eliminar uno usado en citas muestra el aviso | [ ] | `servicios-*.png` |
| 11 | 008 | `pages/asistente/agenda.html` | [ ] Agendar en una franja libre y verla en el calendario | [ ] Franja ocupada responde «franja ocupada» (409) | [ ] | `agenda-*.png` |
| 12 | 008 | Cambiar estado de una cita | [ ] Confirmar, completar y cancelar | [ ] Transición inválida muestra el error | [ ] | `cita-estado-*.png` |
| 13 | 008 | `pages/doctor/agenda.html` | [ ] El odontólogo ve solo sus citas | [ ] Sin citas: se muestra el estado vacío | [ ] | `agenda-doctor-*.png` |
| 14 | 008 | `pages/paciente/agendar.html` | [ ] El paciente solicita una cita (queda por confirmar) | [ ] Día sin horario del odontólogo: no ofrece horas | [ ] | `agendar-*.png` |
| 15 | 008 | `pages/paciente/mis-citas.html` | [ ] Ver y cancelar una cita propia | [ ] Con el backend apagado se muestra el estado de error | [ ] | `mis-citas-*.png` |
| 16 | 008 | `index.html` (diálogo Agendar) | [x] Página pública cargada con captura de evidencia | [ ] Datos inválidos (400) muestran el mensaje en el diálogo | [x] | `landing-exito.png`, `responsivo.png` |
| 17 | 009 | `pages/doctor/historia.html` | [ ] Guardar anamnesis y registrar una consulta | [ ] Paciente inexistente en la URL muestra el error | [ ] | `historia-*.png` |
| 18 | 009 | Odontograma | [ ] Registrar y quitar un hallazgo | [ ] Hallazgo sin pieza o sin estado es rechazado | [ ] | `odontograma-*.png` |
| 19 | 009 | `pages/paciente/mi-historia.html` | [ ] El paciente ve su historia en solo lectura | [ ] Un paciente no puede abrir la historia de otro (403) | [ ] | `mi-historia-*.png` |
| 20 | 010 | `pages/asistente/pagos.html` | [ ] Crear un cobro a crédito y registrar un abono | [ ] Abono mayor que el saldo es rechazado | [ ] | `pagos-*.png` |
| 21 | 010 | `pages/paciente/mis-pagos.html` | [ ] Ver saldo y pagar en línea | [ ] Monto inválido muestra el error | [ ] | `mis-pagos-*.png` |
| 22 | 012 | `pages/admin/reportes.html` | [ ] Las gráficas muestran datos reales y «Ver tabla» funciona | [ ] Sin datos en el periodo: estado vacío | [ ] | `reportes-*.png` |
| 23 | 012 | Tableros de inicio (cada rol) | [x] KPI con datos reales | [ ] Backend apagado: estado de error | [ ] | `dashboard-exito.png` |
| 24 | 001–012 | Permisos por rol | [ ] Cada rol ve solo su menú | [ ] Abrir la URL de otro rol responde 403 o redirige | [ ] | `permisos-*.png` |
| 25 | 013 | Festivos en la agenda y en «Agendar» | [ ] El 8 o el 25 de diciembre aparecen como «Festivo: …» y no ofrecen horas | [ ] Con `date.nager.at` bloqueado (DevTools → Network → Block request URL) se ve el aviso y la agenda sigue | [ ] | `validacion-festivos.png` / `festivos-*.png` |

## Resultado

| Total de casos | Pasan | Fallan | Observaciones |
|---|---|---|---|
| 50 + responsive | 5 | 0 | Capturas guardadas en `docs/capturas/`: `login-exito.png`, `error-backend-apagado.png`, `landing-exito.png`, `responsivo.png`, `pacientes-exito.png`, `dashboard-exito.png` y `validacion-festivos.png` (en esta última se ve el selector *Paciente* sin opciones cargadas, pendiente de revisar). Resto de escenarios pendientes de prueba manual o cubiertos por la suite E2E. |