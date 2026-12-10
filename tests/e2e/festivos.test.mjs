// Spec 013-festivos-nager-date en un navegador real (necesita salida a internet para date.nager.at).
//   1. Backend y frontend como en integracion.test.mjs
//   2. node tests/e2e/festivos.test.mjs
// HU-F1 agenda marcada · HU-F2 agendar bloquea el festivo · HU-F3 sin Nager.Date la agenda sigue (y caché por año).
import { startBrowser } from './harness.mjs';

const b = await startBrowser();
const { evaluate: ev, go, until, check, send } = b;
// HU-F3 bloquea date.nager.at a propósito: el navegador registra la petición fallida.
b.ignoreErrors(/ERR_BLOCKED_BY_CLIENT|date\.nager\.at|Failed to load resource: the server responded with a status of (400|401|403|404|409)/);

// Fecha con festivo seguro en Colombia: 25 de diciembre del año en curso (Navidad).
const anio = new Date().getFullYear();
const navidad = `${anio}-12-25`;

async function como(email, password) {
  await ev('localStorage.clear(); sessionStorage.clear()');
  await b.login(email, password);
}

/* ---------- HU-F1: la agenda marca el festivo ---------- */
await como('recepcion@dentalcare.com', 'Recep2026*');
await go('pages/asistente/agenda.html');
await until(`document.querySelector('.calendar__week .calendar__weekday')`);
// Ir a la semana de Navidad desde la vista Mes → clic en el día 25
await ev(`(() => { const tab = document.querySelector('.calendar [data-tab="mes"]'); tab && DC.nav.activateTab(tab); })()`);
await until(`document.querySelector('.calendar__month-cell[data-fecha]')`);
for (let i = 0; i < 13 && !(await ev(`!!document.querySelector('.calendar__month-cell[data-fecha="${navidad}"]')`)); i++) {
  await ev(`document.querySelector('[data-action="cal-mover"][data-paso="1"]').click()`);
}
check('HU-F1: el mes marca el 25 de diciembre como festivo', await until(`document.querySelector('.calendar__month-cell[data-fecha="${navidad}"]')?.classList.contains('is-festivo')`, 10000));
check('HU-F1: la marca dice «Festivo: <nombre>»', await ev(`/Festivo:\\s*\\S/.test(document.querySelector('.calendar__month-cell[data-fecha="${navidad}"] .calendar__festivo-marca')?.textContent ?? '')`));
await ev(`document.querySelector('.calendar__month-cell[data-fecha="${navidad}"]').click()`);
check('HU-F1: la vista día del festivo muestra la marca y ninguna franja libre', await until(`!!document.querySelector('.calendar__day > .calendar__festivo-marca') && !document.querySelector('.calendar__day .time-slot')`));
// Control: el lunes siguiente (hábil) sí ofrece franjas libres, así que la ausencia de arriba la causa el festivo.
const lunesHabil = await ev(`(() => { const d = new Date(${anio}, 11, 25); while (d.getDay() !== 1) d.setDate(d.getDate() + 1); return DC.ui.fmt.iso(d); })()`);
await ev(`(() => { const tab = document.querySelector('.calendar [data-tab="mes"]'); DC.nav.activateTab(tab); })()`);
await until(`document.querySelector('.calendar__month-cell[data-fecha]')`);
if (!(await ev(`!!document.querySelector('.calendar__month-cell[data-fecha="${lunesHabil}"]')`))) await ev(`document.querySelector('[data-action="cal-mover"][data-paso="1"]').click()`);
await ev(`document.querySelector('.calendar__month-cell[data-fecha="${lunesHabil}"]').click()`);
check('HU-F1 (control): un día hábil sí muestra franjas libres', await until(`!document.querySelector('.calendar__day > .calendar__festivo-marca') && !!document.querySelector('.calendar__day .time-slot')`), lunesHabil);
const semana = await ev(`(() => { const tab = document.querySelector('.calendar [data-tab="semana"]'); DC.nav.activateTab(tab); return true; })()`);
check('HU-F1: la semana marca el día festivo', semana && (await until(`[...document.querySelectorAll('.calendar__weekday.is-festivo')].some((d) => /festivo/i.test(d.getAttribute('aria-label')))`)));

/* ---------- HU-F2: el personal no puede agendar en el festivo ---------- */
await ev(`document.querySelector('[data-dialog-open="dlg-agendar"]').click()`);
await until(`document.getElementById('dlg-agendar').open`);
await ev(`(() => { const f = document.querySelector('#dlg-agendar form'); f.querySelector('[name="id_especialista"]').checked = true; f.fecha.value = '${navidad}'; f.fecha.dispatchEvent(new Event('change', { bubbles: true })); })()`);
check('HU-F2 (recepción): aviso «es festivo» bajo la fecha', await until(`(() => { const a = document.querySelector('#dlg-agendar [data-festivo-aviso]'); return a && !a.hidden && /es festivo/.test(a.textContent); })()`));
check('HU-F2 (recepción): horas deshabilitadas y formulario inválido', await ev(`(() => { const f = document.querySelector('#dlg-agendar form'); return f.hora.disabled && !f.checkValidity(); })()`));
await ev(`(() => { const f = document.querySelector('#dlg-agendar form'); f.fecha.value = '${anio}-12-28'; f.fecha.dispatchEvent(new Event('change', { bubbles: true })); })()`);
check('HU-F2 (recepción): una fecha hábil quita el aviso', await until(`document.querySelector('#dlg-agendar [data-festivo-aviso]').hidden && !document.querySelector('#dlg-agendar [name="hora"]').disabled`));
await ev(`document.getElementById('dlg-agendar').close()`);

/* ---------- HU-F2: el paciente tampoco ---------- */
await como('andres.galvis@gmail.com', 'AndresG2026*');
await go('pages/paciente/agendar.html');
await until(`document.querySelector('form[data-form="agendar"] [name="id_especialista"]')`);
await ev(`(() => { const f = document.querySelector('form[data-form="agendar"]'); f.querySelector('[name="id_especialista"]').checked = true; f.fecha.value = '${navidad}'; f.fecha.dispatchEvent(new Event('change', { bubbles: true })); })()`);
check('HU-F2 (paciente): aviso de festivo y sin horas', await until(`(() => { const f = document.querySelector('form[data-form="agendar"]'); const a = f.querySelector('[data-festivo-aviso]'); return !a.hidden && /festivo/.test(a.textContent) && f.hora.disabled && !f.checkValidity(); })()`, 10000));

/* ---------- HU-F3: caché por año y Nager.Date caído ---------- */
await como('recepcion@dentalcare.com', 'Recep2026*');
await go('pages/asistente/agenda.html');
await until(`sessionStorage.getItem('dc_festivos_CO_${anio}') !== null`, 10000);
await go('pages/asistente/agenda.html');
await until(`document.querySelector('.calendar__week .calendar__weekday')`);
check('HU-F3: con caché no se repite la llamada a Nager.Date', await ev(`performance.getEntriesByType('resource').filter((e) => e.name.includes('date.nager.at')).length === 0`));

await send('Network.enable');
await send('Network.setBlockedURLs', { urls: ['*date.nager.at*'] });
await ev('sessionStorage.clear()');
await go('pages/asistente/agenda.html');
check('HU-F3: Nager.Date caído → bloque de error maquetado', await until(`!document.querySelector('[data-festivos="error"]').hidden`, 10000));
check('HU-F3: la agenda sigue funcionando (semana dibujada, sin marcas)', await ev(`document.querySelectorAll('.calendar__week .calendar__weekday').length === 7 && !document.querySelector('.is-festivo')`));
await send('Network.setBlockedURLs', { urls: [] });

b.finish();
