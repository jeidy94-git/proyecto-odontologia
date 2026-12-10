/**
 * historia-permisos.test.mjs — Matriz de permisos de la historia clínica y el odontograma contra la API real.
 *
 *   PACIENTE       → solo SU historia, en lectura (403 en la de otro y en cualquier escritura).
 *   RECEPCIÓN      → sin acceso a la historia (no tiene VER_HISTORIA_CLINICA).
 *   ADMINISTRADOR  → consulta y escribe en cualquier historia.
 *   ESPECIALISTA   → consulta cualquiera; escribe solo en la de sus pacientes (RN-01).
 *   Sin sesión     → 401.
 *
 * Usa las cuentas de backend/README.md (paciente 11 tiene cita con el especialista 1; el 12, no).
 * Deja los datos como estaban: devuelve las observaciones originales y crea/borra hallazgos solo en
 * caras sin hallazgo. Aun así, mejor contra una base de prueba:
 *   API_URL=http://localhost:3099/api node tests/e2e/historia-permisos.test.mjs
 */
const API = process.env.API_URL ?? 'http://localhost:3000/api';
let total = 0;
let fails = 0;

async function req(token, metodo, ruta, body) {
  const r = await fetch(API + ruta, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body && JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  return { status: r.status, data: j && typeof j === 'object' && 'data' in j ? j.data : j };
}

async function login(email, password) {
  const r = await req(null, 'POST', '/auth/login', { email, password });
  if (r.status !== 200) throw new Error(`No se pudo iniciar sesión con ${email} (${r.status}).`);
  return r.data.token;
}

function check(nombre, ok, detalle = '') {
  total++;
  if (!ok) fails++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${nombre}${ok ? '' : `  · ${detalle}`}`);
}

async function caso(nombre, token, metodo, ruta, esperado, body) {
  const r = await req(token, metodo, ruta, body);
  check(`${nombre}: ${metodo} ${ruta} → ${esperado}`, r.status === esperado, `respondió ${r.status}`);
  return r.data;
}

/** Una pieza y cara del paciente sin hallazgo: crear y borrar ahí no pisa datos reales. */
async function caraLibre(token, idPaciente) {
  const hallazgos = (await req(token, 'GET', `/odontograma/${idPaciente}`)).data ?? [];
  const ocupadas = new Set(hallazgos.map((h) => `${h.id_diente}-${h.cara_diente}`));
  for (const d of [18, 28, 38, 48, 17, 27, 37, 47]) if (!ocupadas.has(`${d}-OCLUSAL`)) return { id_diente: d, cara_diente: 'OCLUSAL', diagnostico: 'Prueba de permisos', estado_tratamiento: 'PENDIENTE' };
  throw new Error(`El paciente ${idPaciente} no tiene caras libres para la prueba.`);
}

const T = {
  paciente: await login('andres.galvis@gmail.com', 'AndresG2026*'), // paciente 11
  recepcion: await login('recepcion@dentalcare.com', 'Recep2026*'),
  admin: await login('admin@dentalcare.com', 'Admin2026*'),
  doctor: await login('dr.roberto@dentalcare.com', 'DocRoberto2026*'), // especialista 1, asignado al 11
};

// Paciente: su historia en lectura
await caso('paciente', T.paciente, 'GET', '/historias/11', 200);
await caso('paciente', T.paciente, 'GET', '/odontograma/11', 200);
await caso('paciente', T.paciente, 'GET', '/pacientes/11', 200);
const citas = await caso('paciente', T.paciente, 'GET', '/citas?id_paciente=12', 200);
check('paciente: /citas ignora el id_paciente ajeno y devuelve solo las suyas', Array.isArray(citas) && citas.every((c) => c.id_paciente === 11));
// Paciente: nada de otros pacientes ni escrituras
await caso('paciente', T.paciente, 'GET', '/historias/12', 403);
await caso('paciente', T.paciente, 'GET', '/odontograma/12', 403);
await caso('paciente', T.paciente, 'GET', '/pacientes/12', 403);
await caso('paciente', T.paciente, 'PUT', '/historias/11', 403, { observaciones: 'no debe guardarse' });
await caso('paciente', T.paciente, 'POST', '/historias/11/consultas', 403, { id_cita: 1, motivo_consulta: 'x', diagnostico: 'x', procedimiento_realizado: 'x' });
await caso('paciente', T.paciente, 'POST', '/odontograma/11', 403, await caraLibre(T.admin, 11));
const [hallazgoAjeno] = (await req(T.admin, 'GET', '/odontograma/11')).data ?? [];
if (hallazgoAjeno) await caso('paciente', T.paciente, 'DELETE', `/odontograma/hallazgos/${hallazgoAjeno.id_odontograma}`, 403);

// Sin sesión y recepción
await caso('sin sesión', null, 'GET', '/historias/11', 401);
await caso('recepción', T.recepcion, 'GET', '/historias/11', 403);
await caso('recepción', T.recepcion, 'PUT', '/historias/11', 403, { observaciones: 'no debe guardarse' });

// Administrador: acceso completo (y se devuelven los datos originales)
const h12 = await caso('admin', T.admin, 'GET', '/historias/12', 200);
await caso('admin', T.admin, 'PUT', '/historias/12', 200, { observaciones: 'Revisión de permisos (admin)' });
await req(T.admin, 'PUT', '/historias/12', { observaciones: h12?.observaciones ?? '' });
const nuevoAdmin = await caso('admin', T.admin, 'POST', '/odontograma/12', 201, await caraLibre(T.admin, 12));
if (nuevoAdmin?.id_odontograma) await caso('admin', T.admin, 'DELETE', `/odontograma/hallazgos/${nuevoAdmin.id_odontograma}`, 200);

// Especialista: lee todas; escribe solo en las de sus pacientes (RN-01)
await caso('odontólogo', T.doctor, 'GET', '/historias/12', 200);
const h11 = (await req(T.admin, 'GET', '/historias/11')).data;
await caso('odontólogo asignado', T.doctor, 'PUT', '/historias/11', 200, { observaciones: 'Revisión de permisos (odontólogo)' });
await req(T.admin, 'PUT', '/historias/11', { observaciones: h11?.observaciones ?? '' });
const nuevoDoc = await caso('odontólogo asignado', T.doctor, 'POST', '/odontograma/11', 201, await caraLibre(T.admin, 11));
if (nuevoDoc?.id_odontograma) await caso('odontólogo asignado', T.doctor, 'DELETE', `/odontograma/hallazgos/${nuevoDoc.id_odontograma}`, 200);
await caso('odontólogo no asignado (RN-01)', T.doctor, 'PUT', '/historias/12', 403, { observaciones: 'no debe guardarse' });
await caso('odontólogo no asignado (RN-01)', T.doctor, 'POST', '/odontograma/12', 403, await caraLibre(T.admin, 12));

console.log(`\nTOTAL ${total} · FAILS ${fails}`);
process.exitCode = fails ? 1 : 0;
