# Checklist de pruebas de UI · versión 1.0.0

Guion manual por pantalla. Para cada fila, marca los casos que pasan y guarda la captura en [`capturas/`](capturas/) con el nombre indicado (`<pantalla>-exito.png`, `<pantalla>-error.png`, `<pantalla>-movil.png`).

**Preparación:** base con `dentalcare_bd_v2.sql` y `migracion_fase_d.sql`, backend en `http://localhost:3000/api` y frontend servido en un origen incluido en `CORS_ORIGIN`. Credenciales en [`backend/README.md`](../backend/README.md#credenciales-dummy).

**Responsive:** revisar en 375 px (móvil), 768 px (tableta) y 1280 px (escritorio) con las herramientas de desarrollo del navegador.

Fecha de la prueba: 2026-12-09 / 2026-12-10 · Navegador: Navegador web · Quién prueba: Jeidy

| # | Spec | Pantalla | Caso de éxito | Caso de error | Responsive | Captura |
|---|---|---|---|---|---|---|
| 1 | 003 | `login.html` | [x] Ingreso con cada rol lleva a su inicio | [ ] Contraseña incorrecta muestra el error y no entra | [ ] | `login-exito.png` |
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
| 16 | 008 | `index.html` (diálogo Agendar) | [ ] Solicitud web enviada (201) y confirmación | [ ] Datos inválidos (400) muestran el mensaje en el diálogo | [ ] | `landing-exito.png` |
| 17 | 009 | `pages/doctor/historia.html` | [ ] Guardar anamnesis y registrar una consulta | [ ] Paciente inexistente en la URL muestra el error | [ ] | `historia-*.png` |
| 18 | 009 | Odontograma | [ ] Registrar y quitar un hallazgo | [ ] Hallazgo sin pieza o sin estado es rechazado | [ ] | `odontograma-*.png` |
| 19 | 009 | `pages/paciente/mi-historia.html` | [ ] El paciente ve su historia en solo lectura | [ ] Un paciente no puede abrir la historia de otro (403) | [ ] | `mi-historia-*.png` |
| 20 | 010 | `pages/asistente/pagos.html` | [ ] Crear un cobro a crédito y registrar un abono | [ ] Abono mayor que el saldo es rechazado | [ ] | `pagos-*.png` |
| 21 | 010 | `pages/paciente/mis-pagos.html` | [ ] Ver saldo y pagar en línea | [ ] Monto inválido muestra el error | [ ] | `mis-pagos-*.png` |
| 22 | 012 | `pages/admin/reportes.html` | [ ] Las gráficas muestran datos reales y «Ver tabla» funciona | [ ] Sin datos en el periodo: estado vacío | [ ] | `reportes-*.png` |
| 23 | 012 | Tableros de inicio (cada rol) | [x] KPI con datos reales | [ ] Backend apagado: estado de error | [ ] | `dashboard-exito.png` |
| 24 | 001–012 | Permisos por rol | [ ] Cada rol ve solo su menú | [ ] Abrir la URL de otro rol responde 403 o redirige | [ ] | `permisos-*.png` |
| 25 | 013 | Festivos en la agenda y en «Agendar» | [ ] El 8 o el 25 de diciembre aparecen como «Festivo: …» y no ofrecen horas | [ ] Con `date.nager.at` bloqueado (DevTools → Network → Block request URL) se ve el aviso y la agenda sigue | [ ] | `festivos-*.png` |

## Resultado

| Total de casos | Pasan | Fallan | Observaciones |
|---|---|---|---|
| 50 + responsive | 3 | 0 | Capturas guardadas en docs/capturas: login-exito.png, pacientes-exito.png, dashboard-exito.png y landing-exito.png; resto de escenarios pendientes de prueba manual. |

## Cobertura automática (E2E)

Referencia para la prueba manual, **no** reemplaza las casillas de arriba: estos casos ya los recorre un navegador real en `tests/e2e/` (última corrida verde: 2026-12-10, versión 1.1.0). Si alguno falla a mano, revisa primero que el backend y la base sean los de la guía.

| # | Caso cubierto | Prueba |
|---|---|---|
| 1 | Éxito (los 4 roles inician sesión) y error (contraseña mala) | `integracion` → login, como() |
| 2 | Error: sin sesión vuelve a login | `integracion` → guardia |
| 3 | Éxito y error (nombre repetido) | `integracion` → roles |
| 4 | Éxito: inactivar y reactivar un usuario desde el detalle | `integracion` → roles |
| 5 | Éxito: crear y editar | `integracion` → especialistas |
| 6 | Éxito: agregar y quitar franja (y horario cruzado rechazado) | `integracion` → especialistas |
| 7 | Éxito: registrar, editar y eliminar la propia | `integracion` → novedades |
| 8 | Éxito y error (documento repetido bajo el campo) | `integracion` → pacientes |
| 9 | Éxito (sin citas) y error (con citas) | `integracion` → pacientes |
| 10 | Éxito: crear, editar, inactivar y eliminar | `integracion` → servicios |
| 11 | Éxito: agendar en franja libre; la franja tomada deja de ofrecerse (RN-02) | `integracion` → citas |
| 12 | Éxito: completar y cancelar | `integracion` → citas |
| 13 | Éxito: el odontólogo ve solo sus citas | `integracion` → citas |
| 14 | Éxito: la solicitud queda por confirmar | `integracion` → agendar |
| 15 | Éxito (ver y cancelar) y error (backend apagado) | `integracion` → mis citas · `sin-backend` |
| 16 | Éxito: solicitud web enviada | `integracion` → landing |
| 17 | Éxito (editar historia, consulta) y error (paciente inexistente) | `integracion` → historia |
| 18 | Éxito: registrar y quitar hallazgo | `integracion` → historia |
| 19 | Éxito: el paciente ve su ficha en solo lectura | `integracion` → historia (paciente) |
| 20 | Éxito (crédito y abono) y error (abono mayor que el saldo) | `integracion` → pagos |
| 21 | Éxito: pagar en línea | `integracion` → mis pagos |
| 22 | Éxito: gráficas con datos reales | `integracion` → reportes |
| 23 | Éxito: KPI con datos reales | `integracion` → inicio |
| 24 | Error: la recepción no entra a una página de admin | `integracion` → guardia |
| 25 | Éxito y error (Nager.Date caído) | `festivos` |

Además, `sin-backend` comprueba que ninguna pantalla muestra datos de ejemplo con el backend apagado (regla C3).
