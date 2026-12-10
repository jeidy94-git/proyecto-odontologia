// Backend apagado (rúbrica C3 y C5): cada pantalla muestra su bloque de error maquetado en el HTML
// y NINGÚN dato de ejemplo (no hay registros escritos a mano que "reemplacen" a la API).
//   1. Frontend: node tests/e2e/server.mjs      (no hace falta backend: se apunta la API a un puerto cerrado)
//   2. node tests/e2e/sin-backend.test.mjs
import { startBrowser } from './harness.mjs';

const b = await startBrowser();
const { evaluate: ev, go, until, check, send } = b;
// Las peticiones fallidas a propósito dejan "net::ERR_CONNECTION_REFUSED" en la consola.
b.ignoreErrors(/ERR_CONNECTION_REFUSED|Failed to load resource|No hay conexión con el servidor/);

// Antes de cualquier script de la página: API en un puerto sin servidor (api.js lee window.DC_API_URL).
await send('Page.enable');
await send('Page.addScriptToEvaluateOnNewDocument', { source: "window.DC_API_URL = 'http://127.0.0.1:9/api';" });

// Nombres que traían las páginas como registros de ejemplo antes de la limpieza (C3).
const EJEMPLOS = ['Lucas Agudelo', 'Andrés Galvis', 'Mateo Londoño', 'Gabriela Echeverri', 'Laura Méndez'];
const sinEjemplos = `!${JSON.stringify(EJEMPLOS)}.some((t) => document.body.innerText.includes(t))`;

/** Sesión simulada del rol (solo para pasar la protección de la página: el token no sirve contra ningún backend). */
async function sesion(rol, extra = {}) {
  await go('index.html');
  await ev(`localStorage.setItem('dc_token', 'token-de-prueba'); localStorage.setItem('dc_usuario', ${JSON.stringify(JSON.stringify({ id_usuario: 1, nombre: 'Prueba', email: 'prueba@dentalcare.com', rol, permisos: [], ...extra }))})`);
}
const errorEnTabla = (sel = 'table') =>
  until(`(() => { const t = document.querySelector('${sel}'); const fila = t && t.querySelector('.data-table__sin-resultados'); return !!fila && getComputedStyle(fila).display !== 'none' && /conexión/i.test(fila.textContent) && !t.querySelector('tbody tr[data-key]'); })()`);

// Página pública
await ev('localStorage.clear()');
await go('index.html');
check('landing sin backend: bloque de error en tratamientos', await until(`!document.querySelector('#destacados .landing-estado[data-estado="error"]').hidden`));
check('landing sin backend: bloque de error en el equipo', await until(`!document.querySelector('.molecule-data-table__table .landing-estado[data-estado="error"]').hidden`));
check('landing sin backend: sin datos de ejemplo', await ev(sinEjemplos));

// Tablas de las pantallas con sesión
const PANTALLAS = [
  ['RECEPCIONISTA', 'pages/asistente/pacientes.html'],
  ['RECEPCIONISTA', 'pages/asistente/pagos.html'],
  ['RECEPCIONISTA', 'pages/asistente/novedades.html'],
  ['ADMINISTRADOR', 'pages/admin/servicios.html'],
  ['ADMINISTRADOR', 'pages/admin/especialistas.html'],
  ['ESPECIALISTA', 'pages/doctor/pacientes.html'],
  ['PACIENTE', 'pages/paciente/mis-citas.html'],
  ['PACIENTE', 'pages/paciente/mis-pagos.html'],
];
for (const [rol, pagina] of PANTALLAS) {
  await sesion(rol);
  await go(pagina);
  check(`${pagina} sin backend: estado de error en la tabla, sin filas`, await errorEnTabla());
  check(`${pagina} sin backend: sin datos de ejemplo`, await ev(sinEjemplos));
}

// Agenda: el calendario no trae citas de ejemplo
await sesion('RECEPCIONISTA');
await go('pages/asistente/agenda.html');
check('agenda sin backend: calendario sin citas de ejemplo', await until(`document.querySelectorAll('.calendar .cita-card').length === 0`));
check('agenda sin backend: sin datos de ejemplo', await ev(sinEjemplos));

// Historia clínica: la ficha queda oculta y se ve el aviso
await sesion('ADMINISTRADOR');
await go('pages/admin/historia.html#paciente-1');
check('historia sin backend: aviso en la ficha vacía', await until(`(() => { const v = document.querySelector('.ficha[data-paciente=""]'); return v && getComputedStyle(v).display !== 'none' && /conexión/i.test(v.textContent); })()`));
check('historia sin backend: sin datos de ejemplo', await ev(sinEjemplos));

b.finish();
