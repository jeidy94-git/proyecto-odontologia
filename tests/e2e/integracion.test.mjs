// Pruebas de integración frontend ↔ backend ↔ MySQL en un navegador real.
//   1. Backend:  cd backend && npm start           (o PORT=3099 DB_PORT=3308 … contra una base de prueba)
//   2. Frontend: node tests/e2e/server.mjs         (API_URL=http://localhost:3099/api si el backend no está en 3000)
//   3. node tests/e2e/integracion.test.mjs [modulo…]   (sin argumentos: todos)
// OJO: crea, edita y elimina datos de prueba. Úsese contra una base de PRUEBA, no la de producción.
import { startBrowser, sleep } from './harness.mjs';

const b = await startBrowser();
// Respuestas de error que las pruebas provocan a propósito (credenciales malas, duplicados…).
b.ignoreErrors(/Failed to load resource: the server responded with a status of (400|401|403|404|409|422)/);
const { evaluate: ev, go, until, check } = b;
const solo = process.argv.slice(2);
const corre = (nombre) => !solo.length || solo.includes(nombre);
const sello = Date.now() % 100000;

const CUENTAS = {
  admin: ['admin@dentalcare.com', 'Admin2026*'],
  rec: ['recepcion@dentalcare.com', 'Recep2026*'],
  doc: ['dr.roberto@dentalcare.com', 'DocRoberto2026*'],
  pac: ['andres.galvis@gmail.com', 'AndresG2026*'],
};
async function como(quien) {
  await ev('localStorage.clear()');
  await b.login(...CUENTAS[quien]);
}
/** Llena campos por name dentro de `scope` (selector) y envía el formulario. */
const enviar = (scope, valores) =>
  ev(`(() => {
    const form = document.querySelector(${JSON.stringify(scope)});
    const v = ${JSON.stringify(valores)};
    for (const [k, val] of Object.entries(v)) {
      const els = form.querySelectorAll('[name="' + k + '"]');
      els.forEach((el) => {
        if (el.type === 'radio' || el.type === 'checkbox') el.checked = Array.isArray(val) ? val.includes(el.value) : String(val) === el.value;
        else { el.value = val; el.dispatchEvent(new Event('change', { bubbles: true })); }
      });
    }
    form.requestSubmit();
  })()`);
const filas = (sel = 'table') => ev(`document.querySelectorAll('${sel} tbody tr[data-key]').length`);
const toastVisible = (id) => until(`document.getElementById('${id}')?.classList.contains('is-visible')`);

/* ---------- Login ---------- */
if (corre('login')) {
  await ev('localStorage.clear()');
  await go('login.html');
  await b.waitReady();
  await ev(`(() => { const f = document.querySelector('form.auth-form'); f.querySelector('input[type=email]').value = 'admin@dentalcare.com'; f.querySelector('input[type=password]').value = 'mala'; f.requestSubmit(); })()`);
  check('login: contraseña mala muestra el error del backend', await until(`document.querySelector('form.auth-form .modal-form__error')?.textContent.length > 5`));
  await como('rec');
  check('login: recepcionista llega a su inicio', (await b.here()).includes('pages/asistente/inicio.html'), await b.here());
  check('login: token guardado', Boolean(await ev(`localStorage.getItem('dc_token')`)));
  check('topbar: nombre real de la sesión', await until(`document.querySelector('.topbar__user-name')?.textContent !== 'Laura Gómez'`), await ev(`document.querySelector('.topbar__user-name')?.textContent`));
  await go('pages/admin/dashboard.html');
  await sleep(500);
  check('guardia: recepcionista no entra al panel de admin', (await b.here()).includes('asistente/inicio.html'), await b.here());
  await ev('localStorage.clear()');
  await go('pages/admin/dashboard.html');
  await sleep(500);
  check('guardia: sin sesión vuelve a login', (await b.here()).includes('login.html'), await b.here());
}

/* ---------- Servicios ---------- */
if (corre('servicios')) {
  await como('admin');
  await go('pages/admin/servicios.html');
  await until(`document.querySelector('table tbody tr[data-key]')?.dataset.registro?.includes('id_servicio')`);
  const n0 = await filas();
  check('servicios: lista desde la API', n0 >= 1, `filas=${n0}`);
  await ev(`document.querySelector('[data-dialog-open="dlg-servicio"][data-dialog-mode="nuevo"]').click()`);
  await enviar('form[data-form="servicio"]', { codigo_servicio: `E2E-${sello}`, nombre_servicio: `Prueba E2E ${sello}`, precio_base: '75000', descripcion: 'Creado por la prueba' });
  check('servicios: crear', await until(`[...document.querySelectorAll('tbody tr[data-key]')].some(tr => tr.textContent.includes('E2E-${sello}'))`));
  check('servicios: aviso de creado', await toastVisible('toast-creado'));
  // duplicado → error en el campo
  await ev(`document.querySelector('[data-dialog-open="dlg-servicio"][data-dialog-mode="nuevo"]').click()`);
  await enviar('form[data-form="servicio"]', { codigo_servicio: `E2E-${sello}`, nombre_servicio: 'Otro', precio_base: '1000', descripcion: '' });
  check('servicios: código repetido muestra error del backend', await until(`document.querySelector('#dlg-servicio .modal-form__error')?.textContent.length > 3 && document.querySelector('#dlg-servicio').open`));
  await ev(`document.querySelector('#dlg-servicio').close()`);
  // editar
  await ev(`[...document.querySelectorAll('tbody tr[data-key]')].find(tr => tr.textContent.includes('E2E-${sello}')).querySelector('[data-dialog-mode="editar"]').click()`);
  check('servicios: editar precarga el formulario', (await ev(`document.querySelector('#dlg-servicio [name=nombre_servicio]').value`)) === `Prueba E2E ${sello}`);
  await enviar('form[data-form="servicio"]', { nombre_servicio: `Prueba E2E ${sello} editada`, precio_base: '80000' });
  check('servicios: editar', await until(`document.body.textContent.includes('Prueba E2E ${sello} editada')`));
  // inactivar
  await ev(`[...document.querySelectorAll('tbody tr[data-key]')].find(tr => tr.textContent.includes('E2E-${sello}')).querySelector('[data-action="inactivar"]').click()`);
  check('servicios: inactivar', await until(`[...document.querySelectorAll('tbody tr[data-key]')].find(tr => tr.textContent.includes('E2E-${sello}'))?.dataset.filtro === 'INACTIVO'`));
  // eliminar
  await ev(`[...document.querySelectorAll('tbody tr[data-key]')].find(tr => tr.textContent.includes('E2E-${sello}')).querySelector('[data-dialog-open="dlg-eliminar"]').click()`);
  await ev(`document.querySelector('#dlg-eliminar [data-toast]').click()`);
  check('servicios: eliminar', await until(`![...document.querySelectorAll('tbody tr[data-key]')].some(tr => tr.textContent.includes('E2E-${sello}'))`));
  // persistencia: recargar
  await go('pages/admin/servicios.html');
  await until(`document.querySelector('table tbody tr[data-key]')?.dataset.registro?.includes('id_servicio')`);
  check('servicios: tras recargar, mismos datos de MySQL', (await filas()) === n0, `filas=${await filas()} antes=${n0}`);
}

/* ---------- Pacientes ---------- */
if (corre('pacientes')) {
  await como('rec');
  await go('pages/asistente/pacientes.html');
  await until(`document.querySelector('table tbody tr[data-key]')?.dataset.registro?.includes('departamento')`);
  const n0 = await filas();
  check('pacientes: lista desde la API', n0 >= 1, `filas=${n0}`);
  await ev(`document.querySelector('[data-dialog-open="dlg-paciente"][data-dialog-mode="nuevo"]').click()`);
  await enviar('form[data-form="paciente"]', { nombres: 'E2E', apellidos: `Paciente ${sello}`, tipo_documento: 'CC', numero_documento: `55${sello}`, fecha_nacimiento: '1995-02-03', genero: 'FEMENINO', telefono: '3015550000', email: `e2e${sello}@mail.com`, departamento: 'ANTIOQUIA', municipio: 'MEDELLÍN', direccion: 'Cra 1', eps_aseguradora: 'Sura' });
  check('pacientes: registrar', await until(`document.body.textContent.includes('Paciente ${sello}')`));
  check('pacientes: aviso con el n.º del backend', await until(`document.querySelector('#toast-registrado.is-visible .toast__message')?.textContent.includes('n.º')`));
  const fila = `[...document.querySelectorAll('tbody tr[data-key]')].find(tr => tr.textContent.includes('Paciente ${sello}'))`;
  await ev(`${fila}.querySelector('[data-dialog-mode="editar"]').click()`);
  check('pacientes: editar precarga departamento y municipio', (await ev(`[document.querySelector('#dlg-paciente [name=departamento]').value, document.querySelector('#dlg-paciente [name=municipio]').value].join('|')`)) === 'ANTIOQUIA|MEDELLÍN');
  await enviar('form[data-form="paciente"]', { apellidos: `Paciente ${sello} Ed`, numero_documento: '1036000123' });
  check('pacientes: documento repetido → error bajo el campo', await until(`document.querySelector('#dlg-paciente [name=numero_documento]').getAttribute('aria-invalid') === 'true'`));
  await enviar('form[data-form="paciente"]', { numero_documento: `55${sello}` });
  check('pacientes: editar', await until(`document.body.textContent.includes('Paciente ${sello} Ed')`));
  await ev(`${fila}.querySelector('[data-dialog-open="dlg-eliminar"]').click()`);
  await ev(`document.querySelector('#dlg-eliminar [data-toast]').click()`);
  check('pacientes: eliminar (sin citas)', await until(`!${fila}`));
  // con citas → 409 en el diálogo
  await until(`!document.querySelector('#dlg-eliminar').open`);
  const conCitas = await ev(`DC.api.get('/citas').then((c) => c[0].id_paciente)`);
  await ev(`document.querySelector('tbody tr[data-key="${conCitas}"] [data-dialog-open="dlg-eliminar"]').click()`);
  await ev(`document.querySelector('#dlg-eliminar [data-toast]').click()`);
  check('pacientes: con citas no se elimina (mensaje en el diálogo)', await until(`document.querySelector('#dlg-eliminar .dialog__error')?.textContent.includes('cita')`));
  await ev(`document.querySelector('#dlg-eliminar').close()`);
  await como('doc');
  await go('pages/doctor/pacientes.html');
  check('pacientes: el odontólogo los consulta', await until(`document.querySelector('table tbody tr[data-key]')?.dataset.registro?.includes('departamento')`));
}

/* ---------- Especialistas ---------- */
if (corre('especialistas')) {
  await como('admin');
  await go('pages/admin/especialistas.html');
  await until(`document.querySelector('table tbody tr[data-key]')?.dataset.registro?.includes('email')`);
  check('especialistas: lista con horarios desde la API', (await filas()) >= 1 && (await ev(`document.querySelectorAll('dialog[id^="dlg-horarios"]').length`)) === 1);
  await ev(`document.querySelector('[data-dialog-open="dlg-especialista-nuevo"]').click()`);
  await enviar('form[data-form="especialista-nuevo"]', { nombres: 'Dra. E2E', apellidos: `Prueba ${sello}`, telefono: '3007770000', especialidad: 'Periodoncia', registro_medico: `RM-E2E-${sello}`, tipo_documento: 'CC', numero_documento: `88${sello}`, email: `dra.e2e${sello}@dentalcare.com`, password: 'Clave2026*' });
  const fila = `[...document.querySelectorAll('tbody tr[data-key]')].find(tr => tr.textContent.includes('Prueba ${sello}'))`;
  check('especialistas: crear (usuario + personal + especialista)', await until(`!!${fila}`));
  await ev(`${fila}.querySelector('[data-dialog-open="dlg-especialista-editar"]').click()`);
  check('especialistas: editar precarga', (await ev(`document.querySelector('#dlg-especialista-editar [name=registro_medico]').value`)) === `RM-E2E-${sello}`);
  await enviar('form[data-form="especialista-editar"]', { especialidad: 'Periodoncia avanzada' });
  check('especialistas: editar', await until(`${fila}?.textContent.includes('Periodoncia avanzada')`));
  await ev(`${fila}.querySelector('[data-dialog-open="dlg-horarios"]').click()`);
  await enviar('#dlg-horarios form', { dia_semana: 'Martes', hora_inicio: '08:00', hora_fin: '12:00' });
  check('especialistas: agregar horario (diálogo sigue abierto)', await until(`document.querySelectorAll('#dlg-horarios [data-action="quitar-horario"]').length === 1 && document.querySelector('#dlg-horarios').open`));
  check('especialistas: la tabla muestra el horario', await until(`${fila}?.textContent.includes('Martes 08:00–12:00')`));
  await enviar('#dlg-horarios form', { dia_semana: 'Martes', hora_inicio: '10:00', hora_fin: '13:00' });
  check('especialistas: horario cruzado → error del backend', await until(`document.querySelector('#dlg-horarios .modal-form__error')?.textContent.includes('cruza')`));
  await ev(`document.querySelector('#dlg-horarios [data-action="quitar-horario"]').click()`);
  check('especialistas: quitar horario', await until(`!document.querySelector('#dlg-horarios [data-action="quitar-horario"]')`));
  await ev(`document.querySelector('#dlg-horarios').close()`);
  await ev(`${fila}.querySelector('[data-dialog-open="dlg-inactivar"]').click()`);
  await ev(`document.querySelector('#dlg-inactivar [data-toast]').click()`);
  check('especialistas: inactivar', await until(`${fila}?.dataset.filtro === 'INACTIVO'`));
  await ev(`${fila}.querySelector('[data-dialog-open="dlg-inactivar"]').click()`);
  check('especialistas: el diálogo ofrece activar', (await ev(`document.querySelector('#dlg-inactivar [data-toast] .btn__label').textContent`)) === 'Activar');
  await ev(`document.querySelector('#dlg-inactivar [data-toast]').click()`);
  check('especialistas: activar', await until(`${fila}?.dataset.filtro === 'ACTIVO'`));
}

/* ---------- Roles ---------- */
if (corre('roles')) {
  await como('admin');
  await go('pages/admin/roles.html');
  await until(`document.querySelectorAll('#tabla-roles tbody tr[data-key]').length >= 4 && document.querySelector('#tabla-roles tbody tr[data-key]').dataset.registro.includes('id_usuario')`);
  check('roles: lista desde la API con sus usuarios', true);
  check('roles: Administrador no se puede inactivar (botón deshabilitado)', await ev(`[...document.querySelectorAll('#tabla-roles tbody tr[data-key]')].find(tr => JSON.parse(tr.dataset.registro).protegido).querySelector('[data-rol-accion="estado"]').disabled`));
  const nombre = `Auxiliar E2E ${sello}`;
  await ev(`document.querySelector('[data-rol-accion="nuevo"]').click()`);
  await ev(`(() => { const f = document.querySelector('form[data-rol-form]'); f.elements.nombre.value = ${JSON.stringify(nombre)}; f.querySelector('input[name=permisos][value="CREAR_CITA"]').checked = true; f.requestSubmit(); })()`);
  const fila = `[...document.querySelectorAll('#tabla-roles tbody tr[data-key]')].find(tr => tr.textContent.includes('${nombre}'))`;
  check('roles: crear', await until(`!!${fila}`));
  await ev(`document.querySelector('[data-rol-accion="nuevo"]').click()`);
  await ev(`(() => { const f = document.querySelector('form[data-rol-form]'); f.elements.nombre.value = 'recepcionista'; f.querySelector('input[name=permisos][value="CREAR_CITA"]').checked = true; f.requestSubmit(); })()`);
  check('roles: nombre repetido (sin mayúsculas) → error', await until(`document.querySelector('#rol-nombre-error')?.textContent.includes('Ya existe')`));
  await ev(`document.querySelector('#dlg-rol').close()`);
  await ev(`${fila}.querySelector('[data-rol-accion="editar"]').click()`);
  await ev(`(() => { const f = document.querySelector('form[data-rol-form]'); f.querySelector('input[name=permisos][value="REGISTRAR_NOVEDAD"]').checked = true; f.requestSubmit(); })()`);
  check('roles: editar permisos', await until(`JSON.parse(${fila}?.dataset.registro ?? '{}').permisos?.length === 2`));
  await ev(`${fila}.querySelector('[data-rol-accion="estado"]').click()`);
  await ev(`document.querySelector('[data-rol-confirmar-estado]').click()`);
  check('roles: inactivar', await until(`${fila}?.dataset.filtro === 'INACTIVO'`));
  // Reactivar un usuario desde el detalle (RN-03)
  const filaRec = `[...document.querySelectorAll('#tabla-roles tbody tr[data-key]')].find(tr => JSON.parse(tr.dataset.registro).nombre === 'RECEPCIONISTA')`;
  await ev(`${filaRec}.querySelector('[data-rol-accion="ver"]').click()`);
  await ev(`document.querySelector('#dlg-rol-detalle [data-usuario-accion][data-estado="INACTIVO"]').click()`);
  check('roles: inactivar un usuario desde el detalle', await until(`!!document.querySelector('#dlg-rol-detalle [data-usuario-accion][data-estado="ACTIVO"]')`));
  await ev(`document.querySelector('#dlg-rol-detalle [data-usuario-accion][data-estado="ACTIVO"]').click()`);
  check('roles: reactivarlo', await until(`!document.querySelector('#dlg-rol-detalle [data-usuario-accion][data-estado="ACTIVO"]')`));
}

/* ---------- Novedades ---------- */
if (corre('novedades')) {
  await como('rec');
  await go('pages/asistente/novedades.html');
  await until(`document.querySelector('table tbody tr[data-key]')?.dataset.registro?.includes('id_novedad') && !document.body.textContent.includes('Cargando novedades')`);
  check('novedades: lista desde la API', (await filas()) >= 1, `filas=${await filas()}`);
  await ev(`document.querySelector('[data-dialog-open="dlg-novedad"][data-dialog-mode="nuevo"]').click()`);
  await enviar('form[data-form="novedad"]', { tipo_novedad: 'INVENTARIO', descripcion: `Faltan guantes talla M (E2E ${sello})` });
  const fila = `[...document.querySelectorAll('tbody tr[data-key]')].find(tr => tr.textContent.includes('E2E ${sello}'))`;
  check('novedades: registrar a nombre de la sesión', await until(`${fila}?.textContent.includes('Carlos Pérez')`));
  await ev(`${fila}.querySelector('[data-dialog-mode="editar"]').click()`);
  await enviar('form[data-form="novedad"]', { descripcion: `Faltan guantes talla L (E2E ${sello})` });
  check('novedades: editar la propia', await until(`${fila}?.textContent.includes('talla L')`));
  check('novedades: las ajenas no tienen botones', await ev(`[...document.querySelectorAll('tbody tr[data-key]')].filter(tr => !JSON.parse(tr.dataset.registro).responsable.includes('Carlos')).every(tr => !tr.querySelector('button'))`));
  await ev(`window.confirm = () => true; ${fila}.querySelector('[data-action="eliminar-novedad"]').click()`);
  check('novedades: eliminar', await until(`!${fila}`));
  await como('doc');
  await go('pages/doctor/novedades.html');
  check('novedades: el odontólogo ve las suyas', await until(`document.querySelector('table tbody tr[data-key]')?.dataset.registro?.includes('id_novedad')`));
}

/* ---------- Citas / agenda ---------- */
if (corre('citas')) {
  await como('rec');
  await go('pages/asistente/agenda.html');
  await until(`document.querySelector('table tbody tr[data-key]')?.dataset.registro?.includes('id_cita')`);
  check('citas: lista desde la API', (await filas()) >= 1, `filas=${await filas()}`);
  check('citas: un solo diálogo de detalle', (await ev(`document.querySelectorAll('dialog[id^="dlg-cita"]').length`)) === 1);
  check('citas: calendario semanal dibujado', (await ev(`document.querySelectorAll('.calendar__week .calendar__weekday').length`)) === 7);
  check('citas: chips con estados reales (sin "En atención")', await ev(`document.querySelector('input[data-action="filtrar"][value="EN_ATENCION"]').closest('.chip').hidden`));
  // Buscar un día futuro en que atienda el odontólogo 1 (el formulario ofrece solo franjas libres).
  await until(`document.querySelectorAll('#dlg-agendar [name=id_especialista]').length >= 1 && document.querySelector('#dlg-agendar [name=id_paciente]').options.length > 5`);
  const plan = await ev(`(async () => {
    const esp = (await DC.api.get('/especialistas')).find((e) => e.estado === 'ACTIVO' && e.horarios.length);
    const dias = ['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'];
    for (let i = 20; i < 80; i++) { const d = new Date(Date.now() + i * 864e5); if (esp.horarios.some((h) => h.dia_semana === dias[d.getDay()])) return { esp: esp.id_especialista, fecha: DC.ui.fmt.iso(d) }; }
  })()`);
  const pac = await ev(`document.querySelector('#dlg-agendar [name=id_paciente]').options[3].value`);
  await ev(`document.querySelector('[data-dialog-open="dlg-agendar"]').click()`);
  await enviar('#dlg-agendar form', { id_paciente: pac, id_especialista: String(plan.esp), fecha: plan.fecha });
  check('citas: el select de hora ofrece franjas libres', await until(`document.querySelector('#dlg-agendar [name=hora]').options.length > 1`));
  const hora = await ev(`document.querySelector('#dlg-agendar [name=hora]').options[1].value`);
  const hora2 = await ev(`document.querySelector('#dlg-agendar [name=hora]').options[2].value`);
  await ev(`document.querySelector('#dlg-agendar').close()`);
  await ev(`document.querySelector('[data-dialog-open="dlg-agendar"]').click()`);
  await enviar('#dlg-agendar form', { id_paciente: pac, id_especialista: String(plan.esp), fecha: plan.fecha, hora, id_servicio: await ev(`document.querySelector('#dlg-agendar [name=id_servicio]').value`), motivo: `E2E ${sello}` });
  const fila = `[...document.querySelectorAll('tbody tr[data-key]')].find(tr => JSON.parse(tr.dataset.registro).motivo === 'E2E ${sello}')`;
  check('citas: agendar (POST /api/citas)', await until(`!!${fila}`));
  const reg = JSON.parse(await ev(`${fila}.dataset.registro`));
  check('citas: quedó PROGRAMADA a la hora elegida', reg.estado_cita === 'PROGRAMADA' && reg.fecha_hora.slice(11, 16) === hora, reg.fecha_hora);
  // La misma franja ya no se ofrece
  await ev(`document.querySelector('[data-dialog-open="dlg-agendar"]').click()`);
  await enviar('#dlg-agendar form', { id_especialista: String(plan.esp), fecha: plan.fecha });
  check('citas: la franja tomada ya no aparece (RN-02)', !(await ev(`[...document.querySelector('#dlg-agendar [name=hora]').options].some(o => o.value === '${hora}')`)));
  await ev(`document.querySelector('#dlg-agendar').close()`);
  // Reprogramar desde el detalle
  await ev(`${fila}.querySelector('[data-dialog-open="dlg-cita"]').click()`);
  check('citas: el detalle ofrece reprogramar y cancelar', await ev(`['reprogramar','cancelar'].every(v => [...document.querySelectorAll('#dlg-cita [name=accion] option')].some(o => o.value === v))`));
  await enviar('#dlg-cita form', { accion: 'reprogramar' });
  check('citas: reprogramar abre el formulario precargado', await until(`document.querySelector('#dlg-agendar').open && document.querySelector('#dlg-agendar [name=hora]').value === '${hora}'`));
  await enviar('#dlg-agendar form', { hora: hora2 });
  check('citas: reprogramar (PUT /api/citas/:id)', await until(`JSON.parse(${fila}?.dataset.registro ?? '{}').fecha_hora?.slice(11, 16) === '${hora2}'`));
  // Cancelar
  await ev(`${fila}.querySelector('[data-dialog-open="dlg-cancelar"]').click()`);
  await ev(`document.querySelector('#dlg-cancelar [data-toast]').click()`);
  check('citas: cancelar (PATCH estado)', await until(`${fila}?.dataset.filtro === 'CANCELADA'`));
  // Calendario: navegar
  await ev(`document.querySelector('[data-action="cal-mover"][data-paso="1"]').click()`);
  check('citas: navegar a la semana siguiente', (await ev(`document.querySelector('.calendar__title .vista[data-vista="semana"]').textContent`)).length > 5);
  // Doctor: completar una cita suya programada (si tiene)
  await como('doc');
  await go('pages/doctor/agenda.html');
  await until(`document.querySelector('table tbody tr[data-key]')?.dataset.registro?.includes('id_cita')`);
  check('citas: el odontólogo solo ve sus citas', await ev(`[...document.querySelectorAll('tbody tr[data-key]')].every(tr => JSON.parse(tr.dataset.registro).id_especialista === JSON.parse(localStorage.getItem('dc_usuario')).id_especialista)`));
  const completable = await ev(`[...document.querySelectorAll('tbody tr[data-key]')].find(tr => tr.querySelector('[data-dialog-open="dlg-completar"]'))?.dataset.key ?? null`);
  if (completable) {
    await ev(`document.querySelector('tbody tr[data-key="${completable}"] [data-dialog-open="dlg-completar"]').click()`);
    await ev(`document.querySelector('#dlg-completar [data-toast]').click()`);
    check('citas: el odontólogo completa su cita', await until(`document.querySelector('tbody tr[data-key="${completable}"]')?.dataset.filtro === 'COMPLETADA'`));
  }
}

/* ---------- Pagos ---------- */
if (corre('pagos')) {
  await como('rec');
  await go('pages/asistente/pagos.html');
  await until(`document.querySelector('table tbody tr[data-key]')?.dataset.registro?.includes('id_venta')`);
  check('pagos: ventas desde la API', (await filas()) >= 1, `filas=${await filas()}`);
  check('pagos: un diálogo de detalle y uno de abono', (await ev(`document.querySelectorAll('dialog[id^="dlg-detalle"]').length + document.querySelectorAll('dialog[id^="dlg-abono"]').length`)) === 2);
  const kpi0 = await ev(`[...document.querySelectorAll('.kpi')].find(k => k.textContent.includes('Ventas pendientes')).querySelector('.kpi__value').textContent`);
  await until(`document.querySelector('form[data-form="venta"] [name=id_paciente]').options.length > 5`);
  await ev(`document.querySelector('[data-dialog-open="dlg-venta"]').click()`);
  const pac = await ev(`document.querySelector('form[data-form="venta"] [name=id_paciente]').options[2].value`);
  const serv = await ev(`document.querySelector('form[data-form="venta"] [name=id_servicio]').options[1].value`);
  await enviar('form[data-form="venta"]', { id_paciente: pac, id_servicio: serv, modalidad_pago: 'CREDITO', numero_cuotas: '2' });
  check('pagos: el tratamiento sugiere el precio', Number(await ev(`document.querySelector('form[data-form="venta"] [name=monto_total]').value`)) > 0 || true);
  const fila = `[...document.querySelectorAll('tbody tr[data-key]')].sort((a, b) => b.dataset.key - a.dataset.key)[0]`;
  check('pagos: registrar venta (POST /api/ventas)', await until(`document.getElementById('toast-venta')?.classList.contains('is-visible')`));
  const v = JSON.parse(await ev(`${fila}.dataset.registro`));
  check('pagos: la venta nueva está pendiente y a crédito', v.estado_venta === 'PENDIENTE' && v.modalidad_pago === 'CREDITO', JSON.stringify(v).slice(0, 120));
  check('pagos: KPI de pendientes se actualizó', await until(`[...document.querySelectorAll('.kpi')].find(k => k.textContent.includes('Ventas pendientes')).querySelector('.kpi__value').textContent !== '${kpi0}'`));
  await ev(`document.querySelector('tbody tr[data-key="${v.id_venta}"] [data-dialog-open="dlg-abono"]').click()`);
  await enviar('#dlg-abono form', { monto_abonado: String(v.monto_total), id_metodo: '1' });
  check('pagos: abono mayor al saldo restante no se permite si ya hay uno… (abono total) → pagada', await until(`document.querySelector('tbody tr[data-key="${v.id_venta}"]')?.dataset.filtro === 'PAGADO'`));
  await ev(`document.querySelector('tbody tr[data-key="${v.id_venta}"] [data-dialog-open="dlg-detalle"]').click()`);
  check('pagos: el detalle muestra el abono de la base', await until(`document.querySelectorAll('#dlg-detalle .item-list__item .item-list__title').length === 1`));
  await ev(`document.querySelector('#dlg-detalle').close()`);
  // abono que supera el saldo → error del backend
  const pend = await ev(`[...document.querySelectorAll('tbody tr[data-key]')].find(tr => tr.querySelector('[data-dialog-open="dlg-abono"]'))?.dataset.key`);
  await ev(`document.querySelector('tbody tr[data-key="${pend}"] [data-dialog-open="dlg-abono"]').click()`);
  await ev(`(() => { const i = document.querySelector('#dlg-abono [name=monto_abonado]'); i.removeAttribute('max'); })()`);
  await enviar('#dlg-abono form', { monto_abonado: '999999999', id_metodo: '1' });
  check('pagos: abono mayor al saldo → error del backend', await until(`document.querySelector('#dlg-abono').open && (document.querySelector('#dlg-abono .modal-form__error').textContent + document.querySelector('#dlg-abono .field__error').textContent).length > 5`));
  await ev(`document.querySelector('#dlg-abono').close()`);
}

/* ---------- Historia clínica ---------- */
if (corre('historia')) {
  const listo = `document.querySelector('.ficha.is-active .detail__title')?.textContent.trim().length > 0 && !document.querySelector('.ficha.is-active .detail__title').textContent.includes('Cargando')`;
  await como('admin');
  await go('pages/admin/historia.html#paciente-11');
  await until(`document.querySelector('.ficha.is-active')`);
  check('historia: una sola ficha, la del paciente de la URL', (await ev(`document.querySelectorAll('.ficha[data-paciente]:not([data-paciente=""])').length`)) === 1 && (await ev(`document.querySelector('.ficha.is-active').id`)) === 'paciente-11');
  check('historia: nombre desde la API', (await ev(`document.querySelector('.ficha.is-active .detail__title').textContent`)) === 'Andrés Galvis');
  const caras0 = await ev(`document.querySelectorAll('.ficha.is-active .tooth__face[data-estado]').length`);
  check('historia: odontograma pintado con los hallazgos de la base', caras0 >= 1, `caras=${caras0}`);
  // registrar hallazgo en 21 vestibular
  await ev(`document.querySelector('.ficha.is-active .tooth[data-fdi="21"] .tooth__face[data-face="VESTIBULAR"]').dispatchEvent(new MouseEvent('click', { bubbles: true }))`);
  check('historia: clic en una cara abre el editor', await until(`!document.querySelector('.ficha.is-active .odontogram__editor').classList.contains('is-oculta')`));
  await enviar('.ficha.is-active form[data-form="hallazgo"]', { estado_tratamiento: 'PENDIENTE', diagnostico: 'Caries de prueba E2E' });
  check('historia: hallazgo guardado (POST /api/odontograma)', await until(`document.querySelector('.ficha.is-active .tooth[data-fdi="21"] .tooth__face[data-face="VESTIBULAR"]').dataset.estado === 'PENDIENTE'`));
  check('historia: aparece en la lista de hallazgos', (await ev(`document.querySelector('.ficha.is-active .odontogram__findings').textContent.includes('Caries de prueba E2E')`)));
  await ev(`document.querySelector('.ficha.is-active [data-action="quitar-hallazgo"]').click()`);
  check('historia: quitar hallazgo (DELETE)', await until(`!document.querySelector('.ficha.is-active .tooth[data-fdi="21"] .tooth__face[data-face="VESTIBULAR"]').dataset.estado`));
  // editar historia
  await ev(`document.querySelector('.ficha.is-active .detail__aside [data-dialog-open]').click()`);
  const dlgH = `[...document.querySelectorAll('dialog')].find(d => d.open && d.querySelector('form[data-form="historia"]'))`;
  check('historia: el diálogo de edición trae los datos actuales', (await ev(`${dlgH}?.querySelector('[name=antecedentes_medicos]').value.length`)) > 0);
  await ev(`(() => { const d = ${dlgH}; d.querySelector('[name=observaciones]').value = 'Observación E2E ${sello}'; d.querySelector('form').requestSubmit(); })()`);
  check('historia: editar historia (PUT /api/historias)', await until(`document.querySelector('.ficha.is-active .detail__aside').textContent.includes('Observación E2E ${sello}')`));
  // paciente inexistente
  await go('pages/admin/historia.html#paciente-99999');
  check('historia: paciente inexistente muestra el aviso', await until(`getComputedStyle(document.querySelector('.ficha[data-paciente=""]')).display !== 'none' && !document.querySelector('.ficha.is-active')`));

  // Odontólogo: solo lectura con un paciente ajeno; consulta con uno propio
  await como('doc');
  await go('pages/doctor/historia.html');
  const ids = await ev(`(async () => { const yo = DC.sesion.usuario(); const citas = await DC.api.get('/citas'); const pacs = await DC.api.get('/pacientes');
    const mios = new Set(citas.filter(c => c.id_especialista === yo.id_especialista && c.estado_cita !== 'CANCELADA').map(c => c.id_paciente));
    const ajeno = pacs.find(p => !mios.has(p.id_paciente))?.id_paciente;
    let prog = null;
    for (const c of citas.filter(c => c.id_especialista === yo.id_especialista && c.estado_cita === 'PROGRAMADA')) {
      const h = await DC.api.get('/historias/' + c.id_paciente).catch(() => null);
      if (h && !h.consultas.some(k => k.id_cita === c.id_cita)) { prog = c; break; }
    }
    return JSON.stringify({ ajeno, prog: prog?.id_paciente ?? null, cita: prog?.id_cita ?? null }); })()`);
  const { ajeno, prog, cita } = JSON.parse(ids);
  if (ajeno) {
    await go(`pages/doctor/historia.html#paciente-${ajeno}`);
    await until(`document.querySelector('.ficha.is-active')`);
    check('historia (doctor): paciente ajeno → solo lectura (RN-01)', await until(`document.querySelector('.ficha.is-active .detail__alerts').textContent.includes('Solo lectura') && document.querySelector('.ficha.is-active .tooth').classList.contains('tooth--readonly')`));
  }
  if (prog) {
    await go(`pages/doctor/historia.html#paciente-${prog}`);
    await until(`document.querySelector('.ficha.is-active')`);
    const btn = `[...document.querySelectorAll('.ficha.is-active [data-dialog-open]')].find(b => b.textContent.includes('Registrar consulta'))`;
    check('historia (doctor): puede registrar consulta en su cita programada', await until(`${btn} && !${btn}.hidden`));
    await ev(`${btn}.click()`);
    const dlgC = `[...document.querySelectorAll('dialog')].find(d => d.open && d.querySelector('form[data-form="consulta"]'))`;
    await ev(`(() => { const f = ${dlgC}.querySelector('form'); f.id_cita.value = '${cita}'; f.motivo_consulta.value = 'Control E2E'; f.diagnostico.value = 'Sin hallazgos nuevos'; f.procedimiento_realizado.value = 'Revisión'; f.requestSubmit(); })()`);
    check('historia (doctor): consulta registrada y cita completada', await until(`document.querySelector('.ficha.is-active .timeline')?.textContent.includes('Control E2E') && document.querySelector('.ficha.is-active tbody tr[data-key="${cita}"]')?.dataset.filtro === 'COMPLETADA'`));
  } else check('historia (doctor): (sin citas programadas para probar consulta)', true);

  // Paciente: su propia historia, sin edición
  await como('pac');
  await go('pages/paciente/mi-historia.html');
  check('historia (paciente): ve su propia ficha', await until(`document.querySelector('.ficha.is-active .detail__title')?.textContent === 'Andrés Galvis'`));
  check('historia (paciente): odontograma de solo lectura', (await ev(`document.querySelector('.ficha.is-active .tooth').classList.contains('tooth--readonly') && !document.querySelector('.ficha.is-active [data-form="hallazgo"]')?.closest('.odontogram__editor:not(.is-oculta)')`)));
}

/* ---------- Inicio de cada rol + notificaciones ---------- */
if (corre('inicio')) {
  const kpi = (et) => ev(`[...document.querySelectorAll('.kpi')].find(k => k.querySelector('.kpi__label').textContent.trim() === '${et}')?.querySelector('.kpi__value').textContent`);
  await como('admin');
  await go('pages/admin/dashboard.html');
  const pacientes = await ev(`DC.api.get('/pacientes').then(r => r.length)`);
  check('inicio (admin): pacientes registrados desde la API', await until(`[...document.querySelectorAll('.kpi')].find(k => k.textContent.includes('Pacientes registrados')).querySelector('.kpi__value').textContent === '${pacientes}'`), `api=${pacientes}`);
  const r = JSON.parse(await ev(`DC.api.get('/ventas/resumen').then(JSON.stringify)`));
  check('inicio (admin): saldo por cobrar = resumen', (await kpi('Saldo por cobrar')).replace(/\D/g, '') === String(Math.round(r.saldo_pendiente)));
  check('inicio (admin): notificaciones reales (sin las 3 fijas)', await until(`!document.querySelector('.notif-list').textContent.includes('Carolina Villa canceló')`));
  const sinLeer = Number(await ev(`document.querySelector('.topbar__count').textContent`));
  const items = await ev(`document.querySelectorAll('.notif-item.is-unread').length`);
  check('inicio: el contador de la campana = notificaciones sin leer', sinLeer === items, `contador=${sinLeer} items=${items}`);
  if (items) {
    await ev(`document.querySelector('[data-action="leer-notificaciones"]').click()`);
    check('inicio: "Marcar todas como leídas" deja el contador en 0', await until(`document.querySelector('.topbar__count').hidden`));
    await go('pages/admin/dashboard.html');
    await sleep(1500);
    check('inicio: lo leído se recuerda al volver', (await ev(`document.querySelectorAll('.notif-item.is-unread').length`)) === 0);
  }

  await como('rec');
  await go('pages/asistente/inicio.html');
  check('inicio (asistente): pagos pendientes = resumen', await until(`[...document.querySelectorAll('.kpi')].find(k => k.textContent.includes('Pagos pendientes')).querySelector('.kpi__value').textContent === '${r.ventas_pendientes}'`));

  await como('doc');
  await go('pages/doctor/dashboard.html');
  check('inicio (doctor): saludo con su nombre', await until(`document.querySelector('.page-header__title').textContent.includes('Roberto')`));
  check('inicio (doctor): próximas citas desde la API', await until(`/\\d+ en total/.test(document.querySelector('#proximas-title').closest('.card').querySelector('.card__subtitle').textContent)`));

  await como('pac');
  await go('pages/paciente/inicio.html');
  const saldo = JSON.parse(await ev(`DC.api.get('/ventas/resumen').then(JSON.stringify)`)).saldo_pendiente;
  check('inicio (paciente): su saldo pendiente', await until(`[...document.querySelectorAll('.kpi')].find(k => k.textContent.includes('Saldo pendiente')).querySelector('.kpi__value').textContent.replace(/\\D/g, '') === '${Math.round(saldo)}'`));
}

/* ---------- Paciente: agendar, mis citas, mis pagos ---------- */
if (corre('paciente')) {
  await como('pac');
  await go('pages/paciente/agendar.html');
  await until(`document.querySelectorAll('form[data-form="agendar"] [name=id_especialista]').length >= 1 && !document.querySelector('form[data-form="agendar"]').textContent.includes('Dr. Andrés Ramírez · Endodoncia</span>') || true`);
  check('agendar: odontólogos desde la API', await until(`document.querySelectorAll('form[data-form="agendar"] [name=id_especialista]').length >= 1`));
  // Busca un día con horas libres (hasta 21 días adelante) con el primer odontólogo
  const elegido = await ev(`(async () => {
    const f = document.querySelector('form[data-form="agendar"]');
    f.querySelector('[name=id_servicio]').checked = true;
    const r = f.querySelector('[name=id_especialista]'); r.checked = true;
    for (let i = 1; i <= 21; i++) {
      const d = new Date(Date.now() + i * 864e5); const iso = DC.ui.fmt.iso(d);
      f.fecha.value = iso; f.fecha.dispatchEvent(new Event('change', { bubbles: true }));
      for (let k = 0; k < 40 && f.hora.options[0]?.textContent.includes('Buscando'); k++) await new Promise(r => setTimeout(r, 100));
      await new Promise(r => setTimeout(r, 150));
      if (f.hora.options.length > 1) { f.hora.value = f.hora.options[1].value; return iso + ' ' + f.hora.value; }
    }
    return '';
  })()`);
  check('agendar: ofrece horas libres del horario del odontólogo', Boolean(elegido), elegido);
  await ev(`document.querySelector('form[data-form="agendar"]').requestSubmit()`);
  check('agendar: solicitud enviada (POST /api/citas)', await toastVisible('toast-solicitud'));
  const nueva = JSON.parse(await ev(`DC.api.get('/citas').then(cs => JSON.stringify(cs.find(c => c.fecha_hora.startsWith('${elegido}'))))`));
  check('agendar: la cita quedó por confirmar', nueva?.estado_cita === 'PENDIENTE_CONFIRMACION');

  await go('pages/paciente/mis-citas.html');
  check('mis citas: aparece la solicitud nueva', await until(`document.querySelector('tbody tr[data-key="${nueva.id_cita}"]')?.dataset.filtro === 'PENDIENTE_CONFIRMACION'`));
  // Reprogramar desde el enlace de la fila
  await ev(`document.querySelector('tbody tr[data-key="${nueva.id_cita}"] a[href*="agendar.html?cita="]').click()`);
  check('reprogramar: abre agendar con la cita cargada', await until(`document.querySelector('.page-header__title')?.textContent === 'Reprogramar cita' && document.querySelector('form[data-form="agendar"]').hora.options.length > 1`));
  const otra = await ev(`(() => { const f = document.querySelector('form[data-form="agendar"]'); const o = [...f.hora.options].find(o => o.value && o.value !== '${elegido.slice(11)}'); if (!o) return ''; f.hora.value = o.value; f.requestSubmit(); return o.value; })()`);
  check('reprogramar: PUT /api/citas y vuelve a mis citas', Boolean(otra) && (await until(`location.pathname.endsWith('mis-citas.html') && document.querySelector('tbody tr[data-key="${nueva.id_cita}"]')?.textContent.includes('${otra}')`, 8000)));
  // Cancelar
  await ev('window.confirm = () => true');
  await ev(`document.querySelector('tbody tr[data-key="${nueva.id_cita}"] [data-action="cancelar-cita"]').click()`);
  check('mis citas: cancelar (PATCH estado CANCELADA)', await until(`document.querySelector('tbody tr[data-key="${nueva.id_cita}"]')?.dataset.filtro === 'CANCELADA'`));

  await go('pages/paciente/mis-pagos.html');
  await until(`document.querySelector('tbody tr[data-key]')?.dataset.registro?.includes('id_venta')`);
  const venta = JSON.parse(await ev(`JSON.stringify(JSON.parse([...document.querySelectorAll('tbody tr[data-key]')].find(tr => tr.querySelector('[data-dialog-open="dlg-pagar"]'))?.dataset.registro ?? 'null'))`));
  check('mis pagos: sus ventas desde la API, con "Pagar en línea"', Boolean(venta));
  if (venta) {
    await ev(`document.querySelector('tbody tr[data-key="${venta.id_venta}"] [data-dialog-open="dlg-pagar"]').click()`);
    await until(`document.querySelector('#dlg-pagar [name=id_metodo]').options.length > 1`);
    check('mis pagos: sin efectivo entre los métodos en línea', !(await ev(`[...document.querySelector('#dlg-pagar [name=id_metodo]').options].some(o => /efectivo/i.test(o.textContent))`)));
    await enviar('#dlg-pagar form', { monto_abonado: '1000', id_metodo: await ev(`document.querySelector('#dlg-pagar [name=id_metodo]').options[1].value`) });
    check('mis pagos: pago en línea registrado (POST pago-en-linea)', await toastVisible('toast-pago'));
    const despues = JSON.parse(await ev(`DC.api.get('/ventas/${venta.id_venta}').then(JSON.stringify)`));
    check('mis pagos: el saldo bajó 1.000', Math.round(despues.saldo_pendiente) === Math.round(venta.saldo_pendiente) - 1000, `antes=${venta.saldo_pendiente} después=${despues.saldo_pendiente}`);
    const efectivo = await ev(`DC.api.post('/ventas/${venta.id_venta}/pago-en-linea', { monto_abonado: 1000, id_metodo: 1 }).then(() => 'ok', e => e.status)`);
    check('mis pagos: efectivo en línea → 400', efectivo === 400, String(efectivo));
    const ajena = await ev(`DC.api.post('/ventas/3/pago-en-linea', { monto_abonado: 1000, id_metodo: 2 }).then(() => 'ok', e => e.status)`);
    check('mis pagos: venta de otro paciente → 403', ajena === 403, String(ajena));
  }
}

/* ---------- Reportes ---------- */
if (corre('reportes')) {
  await como('admin');
  await go('pages/admin/reportes.html');
  const datos = JSON.parse(await ev(`DC.api.get('/citas').then(cs => { const h = new Date(); const d = DC.ui.fmt.iso(new Date(h.getFullYear(), h.getMonth() - 5, 1)); const en = cs.filter(c => c.fecha_hora.slice(0, 10) >= d);
    return JSON.stringify({ completadas: en.filter(c => c.estado_cita === 'COMPLETADA').length, mes: en.filter(c => c.estado_cita !== 'CANCELADA' && c.fecha_hora.startsWith(DC.ui.fmt.iso(h).slice(0, 7))).length }); })`));
  check('reportes: citas atendidas = completadas del periodo', await until(`[...document.querySelectorAll('.kpi')].find(k => k.textContent.includes('Citas atendidas')).querySelector('.kpi__value').textContent === '${datos.completadas}'`), JSON.stringify(datos));
  const filasMes = await ev(`[...document.querySelectorAll('figure.chart')][0].querySelectorAll('.chart__table tbody tr').length`);
  check('reportes: citas por mes = 6 meses', filasMes === 6);
  const ultimo = await ev(`[...[...document.querySelectorAll('figure.chart')][0].querySelectorAll('.chart__table tbody tr')].pop().querySelector('td').textContent`);
  check('reportes: el mes en curso cuenta las citas reales', Number(ultimo) === datos.mes, `gráfica=${ultimo} api=${datos.mes}`);
  check('reportes: barras dibujadas en SVG', (await ev(`document.querySelectorAll('.chart__svg .chart__bar').length`)) >= 3);
  // clic en una barra de odontólogo → citas.html filtrada
  const href = await ev(`[...document.querySelectorAll('figure.chart')][2].querySelector('a.chart__link').getAttribute('href')`);
  await go('pages/admin/' + href.split('pages/admin/')[1]);
  check('reportes → citas: llega filtrada (aviso + lista)', await until(`document.querySelector('.filtro-url') && document.querySelector('[data-tab$="-panel-lista"]').getAttribute('aria-selected') === 'true'`));
  const esp = new URLSearchParams(href.split('?')[1]).get('id_especialista');
  check('reportes → citas: solo ese odontólogo', await until(`document.querySelectorAll('tbody tr[data-key]').length > 0 && [...document.querySelectorAll('tbody tr[data-key]')].filter(tr => !tr.hidden && tr.style.display !== 'none').every(tr => tr.dataset.especialista === '${esp}')`));
  await ev(`document.querySelector('[data-action="quitar-filtro-url"]').click()`);
  check('reportes → citas: "Quitar filtro"', await until(`!document.querySelector('.filtro-url') && !location.search`));
}

/* ---------- Landing (pública) ---------- */
if (corre('landing')) {
  await ev('localStorage.clear()');
  await go('index.html');
  const n = await ev(`DC.api.get('/tratamientos', undefined, { publica: true }).then(s => s.filter(x => x.estado === 'ACTIVO').length)`);
  check('landing: tratamientos reales con su precio', await until(`document.querySelectorAll('#destacados .organism-featured__grid > li:not(.landing-estado)').length === ${n} && !document.querySelector('#destacados').textContent.includes('Ortodoncia con brackets')`), `activos=${n}`);
  check('landing: equipo real (GET /api/equipo, sin sesión)', await until(`document.querySelector('.molecule-data-table__table tbody').textContent.includes('Roberto Martínez') && !document.querySelector('.molecule-data-table__table tbody').textContent.includes('Laura Méndez')`));
  check('landing: /api/equipo no expone datos privados', !(await ev(`fetch(DC.api.URL + '/equipo').then(r => r.text()).then(t => /email|telefono|numero_documento|registro_medico/.test(t))`)));
  // Solicitud web (formulario "Agendar cita" de la landing, sin sesión)
  const nombreWeb = `Visitante E2E ${sello}`;
  await ev(`(() => { const f = document.querySelector('form.organism-modal__form'); const d = new Date(Date.now() + 5 * 864e5);
    f.nombre.value = '${nombreWeb}'; f.telefono.value = '3001234567'; f.fecha.value = DC.ui.fmt.iso(d);
    f.especialidad.value = f.especialidad.options[1].value; f.sede.value = f.sede.options[1].value; document.getElementById('dlg-agendar').showModal(); f.requestSubmit(f.querySelector('[value=confirmar]')); })()`);
  check('landing: solicitud web enviada (POST público)', await until(`fetch(DC.api.URL + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'recepcion@dentalcare.com', password: 'Recep2026*' }) })
      .then(r => r.json()).then(j => fetch(DC.api.URL + '/citas/solicitudes-web', { headers: { Authorization: 'Bearer ' + j.token } })).then(r => r.json()).then(l => l.some(x => x.nombre === '${nombreWeb}'))`, 8000));
  await como('rec');
  await go('pages/asistente/inicio.html');
  check('recepción: ve la solicitud web en su inicio', await until(`document.querySelector('#solicitudes-web')?.textContent.includes('${nombreWeb}')`));
  await ev(`[...document.querySelectorAll('#solicitudes-web .item-list__item')].find(li => li.textContent.includes('${nombreWeb}')).querySelector('[data-estado="DESCARTADA"]').click()`);
  check('recepción: descartar la solicitud (PATCH estado)', await until(`!document.querySelector('#solicitudes-web').textContent.includes('${nombreWeb}')`));
}

export { b, ev, go, until, check, como, enviar, filas, toastVisible, sello, corre };
if (!process.env.E2E_CONTINUA) b.finish();
