/**
 * perfil.test.mjs — «Mi perfil» (GET/PUT /api/auth/perfil) para los cuatro roles.
 *
 * Parte 1 (API): éxito y sincronización usuario ↔ paciente/personal, validación de campos, contraseña
 * actual, correo repetido, cambio de contraseña y rechazo de rol, estado o cuentas ajenas.
 * Parte 2 (navegador): el ítem «Mi perfil» del menú en cada rol, el diálogo con los datos reales, el
 * nombre de la barra superior refrescado al guardar y los errores del backend bajo su campo.
 *
 * Cambia perfiles y contraseñas y al final los deja como estaban. Aun así, úsala contra una base de prueba:
 *   PORT=3099 DB_NAME=dentalcare_bd_e2e npm start            (en backend/)
 *   API_URL=http://localhost:3099/api node tests/e2e/server.mjs
 *   API_URL=http://localhost:3099/api node tests/e2e/perfil.test.mjs
 */
import { startBrowser, sleep } from './harness.mjs';

const API = process.env.API_URL ?? 'http://localhost:3000/api';
const resultados = [];
const check = (nombre, ok, extra = '') => resultados.push(`${ok ? 'PASS' : 'FAIL'}  ${nombre}${ok || !extra ? '' : '  · ' + extra}`);

async function req(token, metodo, ruta, body) {
  const r = await fetch(API + ruta, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body && JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  return { status: r.status, data: j && typeof j === 'object' && 'data' in j && 'success' in j ? j.data : j };
}
const login = async (email, password) => req(null, 'POST', '/auth/login', { email, password });
const token = async (email, password) => {
  const r = await login(email, password);
  if (r.status !== 200) throw new Error(`No se pudo iniciar sesión con ${email} (${r.status}).`);
  return r.data.token;
};

const CUENTAS = {
  paciente: ['andres.galvis@gmail.com', 'AndresG2026*'], // paciente 11
  doctor: ['dr.roberto@dentalcare.com', 'DocRoberto2026*'], // especialista 1
  admin: ['admin@dentalcare.com', 'Admin2026*'],
  recepcion: ['recepcion@dentalcare.com', 'Recep2026*'],
};
const T = {};
for (const [rol, [email, pass]] of Object.entries(CUENTAS)) T[rol] = await token(email, pass);
const original = {};
for (const rol of Object.keys(CUENTAS)) original[rol] = (await req(T[rol], 'GET', '/auth/perfil')).data;
/** Cuerpo completo del perfil (lo que envía el formulario) a partir de uno leído. */
const cuerpo = (p, cambios = {}) => ({ nombres: p.nombres, apellidos: p.apellidos, email: p.email, telefono: p.telefono ?? '', ...cambios });

try {
  /* ---------- Consultar ---------- */
  for (const rol of Object.keys(CUENTAS)) {
    const p = original[rol];
    check(`perfil (${rol}): GET /auth/perfil trae su propio correo y su ficha`, p?.email === CUENTAS[rol][0] && Boolean(p.nombres) && Boolean(p.ficha), JSON.stringify(p));
  }
  check('perfil: el paciente y el odontólogo tienen el celular obligatorio; admin y recepción no', original.paciente.telefono_obligatorio && original.doctor.telefono_obligatorio && !original.admin.telefono_obligatorio && !original.recepcion.telefono_obligatorio);
  check('perfil: GET sin sesión → 401', (await req(null, 'GET', '/auth/perfil')).status === 401);
  check('perfil: PUT sin sesión → 401', (await req(null, 'PUT', '/auth/perfil', cuerpo(original.paciente))).status === 401);

  /* ---------- Éxito y sincronización ---------- */
  let r = await req(T.paciente, 'PUT', '/auth/perfil', cuerpo(original.paciente, { nombres: 'Andrés Felipe', telefono: '3001112233' }));
  check('paciente: guardar nombre y celular → 200', r.status === 200, `${r.status} ${JSON.stringify(r.data)}`);
  check('paciente: la respuesta trae el usuario de la sesión con el nombre nuevo', r.data?.usuario?.nombre === 'Andrés Felipe Galvis' && r.data?.usuario?.rol === 'PACIENTE' && Array.isArray(r.data?.usuario?.permisos));
  check('paciente: /auth/me ya muestra el nombre nuevo', (await req(T.paciente, 'GET', '/auth/me')).data?.nombre === 'Andrés Felipe Galvis');
  let ficha = (await req(T.admin, 'GET', '/pacientes/11')).data;
  check('paciente: la ficha de pacientes quedó igual (misma transacción)', ficha?.nombres === 'Andrés Felipe' && ficha?.telefono === '3001112233', JSON.stringify(ficha));

  r = await req(T.doctor, 'PUT', '/auth/perfil', cuerpo(original.doctor, { apellidos: 'Martínez Ruiz' }));
  check('odontólogo: guardar apellidos → 200', r.status === 200, `${r.status} ${JSON.stringify(r.data)}`);
  const esp = (await req(T.admin, 'GET', '/especialistas/1')).data;
  check('odontólogo: el listado de especialistas ya muestra el apellido nuevo (tabla personal)', JSON.stringify(esp ?? {}).includes('Martínez Ruiz'), JSON.stringify(esp)?.slice(0, 200));

  r = await req(T.admin, 'PUT', '/auth/perfil', cuerpo(original.admin, { telefono: '' }));
  check('admin: el celular es opcional (vacío → 200)', r.status === 200, `${r.status} ${JSON.stringify(r.data)}`);
  r = await req(T.recepcion, 'PUT', '/auth/perfil', cuerpo(original.recepcion, { nombres: 'Carlos Andrés' }));
  check('recepción: guardar nombre → 200', r.status === 200 && r.data?.usuario?.nombre === 'Carlos Andrés Pérez', `${r.status} ${JSON.stringify(r.data)}`);

  /* ---------- Validación de campos ---------- */
  r = await req(T.paciente, 'PUT', '/auth/perfil', { nombres: '', apellidos: 'G', email: 'no-es-correo', telefono: '123' });
  check('validación: nombre vacío, correo y celular inválidos → 400 con cada campo', r.status === 400 && r.data?.fields?.nombres && r.data?.fields?.email && r.data?.fields?.telefono, JSON.stringify(r.data));
  r = await req(T.paciente, 'PUT', '/auth/perfil', cuerpo(original.paciente, { telefono: '' }));
  check('validación: el paciente no puede dejar el celular vacío → 400', r.status === 400 && Boolean(r.data?.fields?.telefono), JSON.stringify(r.data));
  r = await req(T.paciente, 'PUT', '/auth/perfil', cuerpo(original.paciente, { nombres: 'x'.repeat(101) }));
  check('validación: nombre de más de 100 caracteres → 400', r.status === 400 && Boolean(r.data?.fields?.nombres));

  /* ---------- Correo ---------- */
  const correoNuevo = 'andres.galvis.nuevo@example.com';
  r = await req(T.paciente, 'PUT', '/auth/perfil', cuerpo(original.paciente, { email: correoNuevo }));
  check('correo: cambiarlo sin la contraseña actual → 400 en password_actual', r.status === 400 && Boolean(r.data?.fields?.password_actual), JSON.stringify(r.data));
  r = await req(T.paciente, 'PUT', '/auth/perfil', cuerpo(original.paciente, { email: correoNuevo, password_actual: 'NoEsLaMia1*' }));
  check('correo: contraseña actual incorrecta → 400 (no 401: no cierra la sesión)', r.status === 400 && /no es correcta/.test(r.data?.fields?.password_actual ?? ''), JSON.stringify(r.data));
  check('correo: tras el error la sesión sigue sirviendo', (await req(T.paciente, 'GET', '/auth/perfil')).status === 200);
  r = await req(T.paciente, 'PUT', '/auth/perfil', cuerpo(original.paciente, { email: CUENTAS.admin[0], password_actual: CUENTAS.paciente[1] }));
  check('correo: uno que ya es de otra cuenta → 409', r.status === 409 && Boolean(r.data?.fields?.email), JSON.stringify(r.data));
  r = await req(T.paciente, 'PUT', '/auth/perfil', cuerpo(original.paciente, { email: correoNuevo.toUpperCase(), password_actual: CUENTAS.paciente[1] }));
  check('correo: con la contraseña actual → 200 (guardado en minúsculas)', r.status === 200 && r.data?.perfil?.email === correoNuevo, JSON.stringify(r.data));
  check('correo: se inicia sesión con el nuevo', (await login(correoNuevo, CUENTAS.paciente[1])).status === 200);
  check('correo: el anterior ya no entra', (await login(CUENTAS.paciente[0], CUENTAS.paciente[1])).status === 401);
  ficha = (await req(T.admin, 'GET', '/pacientes/11')).data;
  check('correo: paciente.email quedó igual al de la cuenta', ficha?.email === correoNuevo, ficha?.email);
  await req(T.paciente, 'PUT', '/auth/perfil', cuerpo(original.paciente, { password_actual: CUENTAS.paciente[1] }));

  /* ---------- Contraseña ---------- */
  const claveNueva = 'Andres2027#';
  const base = cuerpo(original.paciente, { password_actual: CUENTAS.paciente[1] });
  r = await req(T.paciente, 'PUT', '/auth/perfil', { ...base, password_nueva: 'debil', password_confirmacion: 'debil' });
  check('contraseña: una débil (PASSWORD_RE) → 400', r.status === 400 && Boolean(r.data?.fields?.password_nueva), JSON.stringify(r.data));
  r = await req(T.paciente, 'PUT', '/auth/perfil', { ...base, password_nueva: claveNueva, password_confirmacion: 'Otra2027#' });
  check('contraseña: confirmación distinta → 400', r.status === 400 && Boolean(r.data?.fields?.password_confirmacion), JSON.stringify(r.data));
  r = await req(T.paciente, 'PUT', '/auth/perfil', { ...base, password_nueva: CUENTAS.paciente[1], password_confirmacion: CUENTAS.paciente[1] });
  check('contraseña: igual a la actual → 400', r.status === 400 && Boolean(r.data?.fields?.password_nueva), JSON.stringify(r.data));
  r = await req(T.paciente, 'PUT', '/auth/perfil', { ...cuerpo(original.paciente), password_nueva: claveNueva, password_confirmacion: claveNueva });
  check('contraseña: sin la actual → 400', r.status === 400 && Boolean(r.data?.fields?.password_actual), JSON.stringify(r.data));
  r = await req(T.paciente, 'PUT', '/auth/perfil', { ...base, password_nueva: claveNueva, password_confirmacion: claveNueva });
  check('contraseña: cambio válido → 200', r.status === 200, JSON.stringify(r.data));
  check('contraseña: entra con la nueva', (await login(CUENTAS.paciente[0], claveNueva)).status === 200);
  check('contraseña: la anterior ya no entra', (await login(CUENTAS.paciente[0], CUENTAS.paciente[1])).status === 401);
  r = await req(T.paciente, 'PUT', '/auth/perfil', { ...cuerpo(original.paciente), password_actual: claveNueva, password_nueva: CUENTAS.paciente[1], password_confirmacion: CUENTAS.paciente[1] });
  check('contraseña: se devuelve la original', r.status === 200 && (await login(CUENTAS.paciente[0], CUENTAS.paciente[1])).status === 200);

  /* ---------- Rol, estado y cuentas ajenas ---------- */
  for (const [campo, valor] of [['id_rol', 1], ['rol', 'ADMINISTRADOR'], ['estado', 'INACTIVO'], ['id_usuario', 1], ['id_paciente', 12], ['permisos', ['GESTIONAR_USUARIOS']]]) {
    r = await req(T.paciente, 'PUT', '/auth/perfil', cuerpo(original.paciente, { [campo]: valor }));
    check(`rechazo: enviar ${campo} → 403`, r.status === 403, `${r.status} ${JSON.stringify(r.data)}`);
  }
  const yo = (await req(T.paciente, 'GET', '/auth/me')).data;
  check('rechazo: sigue siendo PACIENTE, activo y con sus permisos', yo?.rol === 'PACIENTE' && yo?.id_paciente === 11 && !yo?.permisos?.includes('GESTIONAR_USUARIOS'), JSON.stringify(yo));
  check('rechazo: PUT /auth/perfil/1 (otra cuenta por id) no existe → 404', (await req(T.paciente, 'PUT', '/auth/perfil/1', cuerpo(original.paciente))).status === 404);
  check('rechazo: el paciente no puede inactivar otra cuenta (PATCH /usuarios/1/estado) → 403', (await req(T.paciente, 'PATCH', '/usuarios/1/estado', { estado: 'INACTIVO' })).status === 403);
  check('rechazo: la cuenta del admin no cambió', (await req(T.admin, 'GET', '/auth/perfil')).data?.email === CUENTAS.admin[0]);
} finally {
  // Todo como estaba (los perfiles originales, sin tocar contraseñas)
  for (const rol of Object.keys(CUENTAS)) await req(T[rol], 'PUT', '/auth/perfil', cuerpo(original[rol]));
}
const restaurados = await Promise.all(Object.keys(CUENTAS).map(async (rol) => JSON.stringify((await req(T[rol], 'GET', '/auth/perfil')).data) === JSON.stringify(original[rol])));
check('API: los cuatro perfiles quedaron como estaban', restaurados.every(Boolean));
console.log(resultados.join('\n'));

/* ======================= Parte 2: navegador ======================= */
const b = await startBrowser();
// Errores esperados: el 400 que se provoca a propósito para ver el mensaje bajo el campo
b.ignoreErrors(/status of 400/);
const INICIOS = { paciente: 'pages/paciente/inicio.html', doctor: 'pages/doctor/dashboard.html', admin: 'pages/admin/dashboard.html', recepcion: 'pages/asistente/inicio.html' };
for (const [rol, [email, pass]] of Object.entries(CUENTAS)) {
  await b.evaluate('localStorage.clear()');
  await b.login(email, pass);
  await b.until(`!!document.querySelector('[data-action="abrir-perfil"]')`);
  const orden = await b.evaluate(`[...document.querySelectorAll('.popover--profile .popover__item')].map((i) => i.textContent.trim()).join(' | ')`);
  b.check(`ui (${rol}): el menú de usuario tiene «Mi perfil» antes de «Cerrar sesión»`, orden === 'Mi perfil | Cerrar sesión', `${await b.here()} → ${orden}`);
  if (rol !== 'paciente') continue;

  // El paciente edita su perfil desde el diálogo
  await b.evaluate(`document.querySelector('[data-menu-toggle^="profile"]')?.click()`);
  await b.evaluate(`document.querySelector('[data-action="abrir-perfil"]').click()`);
  const lleno = await b.until(`document.getElementById('dlg-perfil')?.open && document.querySelector('#dlg-perfil [name="email"]').value === ${JSON.stringify(email)}`);
  b.check('ui: el diálogo se abre con los datos de GET /auth/perfil', lleno && (await b.evaluate(`document.querySelector('#dlg-perfil [name="nombres"]').value`)) === original.paciente.nombres);
  b.check('ui: el menú se cerró al abrir el diálogo', !(await b.evaluate(`document.querySelector('.popover--profile.is-open')`)));
  b.check('ui: los campos de contraseña llegan vacíos', await b.evaluate(`[...document.querySelectorAll('#dlg-perfil [type="password"]')].every((i) => i.value === '')`));

  // Error del backend bajo su campo: contraseña actual incorrecta (la sesión no se cierra)
  await b.evaluate(`(() => {
    const f = document.querySelector('#dlg-perfil form');
    f.elements.password_actual.value = 'NoEsLaMia1*';
    f.elements.password_nueva.value = 'Andres2027#';
    f.elements.password_confirmacion.value = 'Andres2027#';
    f.dispatchEvent(new Event('input'));
    f.requestSubmit();
  })()`);
  const errorCampo = await b.until(`/no es correcta/.test(document.getElementById('perfil-password-actual-error').textContent)`);
  b.check('ui: «La contraseña actual no es correcta» bajo su campo y el diálogo sigue abierto', errorCampo && (await b.evaluate(`document.getElementById('dlg-perfil').open`)));
  b.check('ui: la sesión sigue abierta tras el error', (await b.here()).includes('/paciente/inicio.html'));

  // La confirmación distinta la detiene el navegador antes de enviar
  await b.evaluate(`(() => {
    const f = document.querySelector('#dlg-perfil form');
    f.elements.password_confirmacion.value = 'Otra2027#';
    f.dispatchEvent(new Event('input'));
  })()`);
  b.check('ui: confirmación distinta → el formulario no es válido', !(await b.evaluate(`document.querySelector('#dlg-perfil form').checkValidity()`)));

  // Guardar el nombre nuevo
  await b.evaluate(`(() => {
    const f = document.querySelector('#dlg-perfil form');
    for (const n of ['password_actual', 'password_nueva', 'password_confirmacion']) f.elements[n].value = '';
    f.elements.nombres.value = 'Andrés Felipe';
    f.dispatchEvent(new Event('input'));
    f.requestSubmit();
  })()`);
  const cerrado = await b.until(`!document.getElementById('dlg-perfil').open`);
  b.check('ui: al guardar se cierra el diálogo', cerrado);
  b.check('ui: la barra superior muestra el nombre nuevo sin recargar', await b.until(`document.querySelector('.topbar__user-name')?.textContent === 'Andrés Felipe Galvis'`));
  b.check('ui: la sesión guardada en el navegador tiene el nombre nuevo', (await b.evaluate(`JSON.parse(localStorage.getItem('dc_usuario')).nombre`)) === 'Andrés Felipe Galvis');
  b.check('ui: aviso «Tu perfil quedó actualizado.»', await b.until(`[...document.querySelectorAll('.toast')].some((t) => /perfil quedó actualizado/.test(t.textContent))`));
  await b.go(INICIOS.paciente);
  await b.waitReady();
  b.check('ui: tras recargar sigue el nombre nuevo', await b.until(`document.querySelector('.topbar__user-name')?.textContent === 'Andrés Felipe Galvis'`));
  b.check('ui: el token nunca aparece en el HTML', !(await b.evaluate(`document.documentElement.outerHTML.includes(localStorage.getItem('dc_token'))`)));
}
await req(T.paciente, 'PUT', '/auth/perfil', cuerpo(original.paciente));
b.check('ui: perfil del paciente devuelto a su estado original', JSON.stringify((await req(T.paciente, 'GET', '/auth/perfil')).data) === JSON.stringify(original.paciente));
await sleep(100);
b.finish();
const fallasApi = resultados.filter((l) => l.startsWith('FAIL')).length;
if (fallasApi) {
  console.log(`\nAPI: ${fallasApi} FALLAS`);
  process.exitCode = 1;
}
