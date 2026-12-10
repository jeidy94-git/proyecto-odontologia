/**
 * acceso-paciente.js — Crea o habilita el usuario de inicio de sesión de un paciente (rol PACIENTE).
 *
 * Por qué existe: "Registrar paciente" (POST /api/pacientes) crea la ficha y su historia clínica, pero
 * no un usuario; sin usuario vinculado (paciente.id_usuario) el paciente no puede entrar a ver su
 * historia. Este procedimiento lo hace de forma limpia, en UNA transacción:
 *
 *   - Paciente SIN usuario  → crea el usuario (rol PACIENTE, contraseña con hash bcrypt costo 10) y lo
 *                             vincula. Si la ficha no tuviera historia clínica, la abre.
 *   - Paciente CON usuario  → si está INACTIVO lo activa; si se da una contraseña, la reemplaza.
 *   - Queda en log_auditoria (sin la contraseña).
 *
 * Uso (desde backend/, con el .env de la base que se quiere tocar):
 *   npm run acceso-paciente -- <id_paciente> [correo] [contraseña]
 *   - correo: por defecto el correo de la ficha del paciente.
 *   - contraseña: obligatoria al crear; mín. 8 caracteres con mayúscula, minúscula, número y símbolo.
 *     Para no dejarla en el historial de la terminal se puede pasar en la variable PACIENTE_PASSWORD.
 *   Otra base sin tocar el .env: DB_NAME=dentalcare_bd_e2e npm run acceso-paciente -- 51
 */
import bcrypt from 'bcryptjs';
import { pool, withTransaction } from '../src/config/db.js';
import { PASSWORD_RE } from '../src/services/especialistas.service.js';
import * as auditoria from '../src/repositories/auditoria.repository.js';

const CORREO_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

class Uso extends Error {}

async function main([idArg, correoArg, passArg]) {
  const idPaciente = Number(idArg);
  if (!Number.isInteger(idPaciente) || idPaciente < 1) throw new Uso('Uso: npm run acceso-paciente -- <id_paciente> [correo] [contraseña]');
  const password = passArg ?? process.env.PACIENTE_PASSWORD ?? null;
  if (password !== null && !PASSWORD_RE.test(password)) throw new Uso('La contraseña debe tener mín. 8 caracteres con mayúscula, minúscula, número y símbolo.');
  const hash = password === null ? null : await bcrypt.hash(password, 10);

  return withTransaction(async (conn) => {
    const [[paciente]] = await conn.query('SELECT id_paciente, id_usuario, nombres, apellidos, email FROM paciente WHERE id_paciente = ? FOR UPDATE', [idPaciente]);
    if (!paciente) throw new Uso(`No existe el paciente ${idPaciente}.`);
    const nombre = `${paciente.nombres} ${paciente.apellidos}`;

    const [[rol]] = await conn.query("SELECT id_rol, estado FROM rol WHERE nombre_rol = 'PACIENTE'");
    if (!rol) throw new Uso('No existe el rol PACIENTE en la base de datos.');
    if (rol.estado !== 'ACTIVO') throw new Uso('El rol PACIENTE está inactivo: actívalo en "Roles y permisos" antes de dar acceso.');

    const [[historia]] = await conn.query('SELECT id_historia FROM historia_clinica WHERE id_paciente = ?', [idPaciente]);
    if (!historia) await conn.query("INSERT INTO historia_clinica (id_paciente, observaciones) VALUES (?, 'Historia clínica aperturada en sistema')", [idPaciente]);

    // Ya tiene usuario: se habilita (y opcionalmente se cambia la contraseña), nunca se duplica.
    if (paciente.id_usuario) {
      const [[u]] = await conn.query('SELECT u.id_usuario, u.email, u.estado, r.nombre_rol FROM usuario u JOIN rol r USING (id_rol) WHERE u.id_usuario = ?', [paciente.id_usuario]);
      if (u.nombre_rol !== 'PACIENTE') throw new Uso(`El usuario vinculado (${u.email}) tiene el rol ${u.nombre_rol}, no PACIENTE: revísalo a mano.`);
      const cambios = [];
      if (u.estado !== 'ACTIVO') {
        await conn.query("UPDATE usuario SET estado = 'ACTIVO' WHERE id_usuario = ?", [u.id_usuario]);
        cambios.push('activado');
      }
      if (hash) {
        await conn.query('UPDATE usuario SET password_hash = ? WHERE id_usuario = ?', [hash, u.id_usuario]);
        cambios.push('contraseña nueva');
      }
      if (!historia) cambios.push('historia clínica abierta');
      if (cambios.length) await auditoria.registrar({ accion: 'ACTUALIZAR', tabla: 'usuario', detalles: `Acceso del paciente #${idPaciente} (${u.email}): ${cambios.join(', ')}` }, conn);
      return `${nombre} (paciente ${idPaciente}) ya tenía usuario: ${u.email} · ${cambios.length ? cambios.join(', ') : 'sin cambios (ya estaba activo)'}.`;
    }

    // Sin usuario: se crea y se vincula.
    const correo = String(correoArg ?? paciente.email ?? '').trim().toLowerCase();
    if (!CORREO_RE.test(correo)) throw new Uso('Indica un correo válido (la ficha del paciente no tiene uno).');
    if (!hash) throw new Uso('Para crear el usuario indica la contraseña (argumento o variable PACIENTE_PASSWORD).');
    const [[tomado]] = await conn.query('SELECT id_usuario FROM usuario WHERE email = ?', [correo]);
    if (tomado) throw new Uso(`El correo ${correo} ya pertenece a otro usuario.`);

    const [r] = await conn.query("INSERT INTO usuario (id_rol, email, password_hash, estado) VALUES (?, ?, ?, 'ACTIVO')", [rol.id_rol, correo, hash]);
    await conn.query('UPDATE paciente SET id_usuario = ? WHERE id_paciente = ?', [r.insertId, idPaciente]);
    await auditoria.registrar({ accion: 'CREAR', tabla: 'usuario', detalles: `Usuario #${r.insertId} (${correo}) con rol PACIENTE para el paciente #${idPaciente}` }, conn);
    return `Listo: ${nombre} (paciente ${idPaciente}) ya puede iniciar sesión con ${correo}${historia ? '' : ' · historia clínica abierta'}.`;
  });
}

try {
  console.log(await main(process.argv.slice(2)));
  process.exitCode = 0;
} catch (err) {
  console.error(err instanceof Uso ? err.message : `Error: ${err.message}`);
  process.exitCode = 1;
} finally {
  await pool.end();
}
