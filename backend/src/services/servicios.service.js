import { withTransaction } from '../config/db.js';
import { ApiError, noExiste } from '../utils/api-error.js';
import { validar, reglas, pick, vacio, aId } from '../utils/validators.js';
import * as servicioRepo from '../repositories/servicio.repository.js';
import * as auditoria from '../repositories/auditoria.repository.js';

/**
 * Catálogo de tratamientos (RF-SER). Leer: cualquier sesión (y /api/tratamientos sin sesión, solo los
 * activos). Crear, editar, activar/inactivar y eliminar: GESTIONAR_SERVICIOS (lo revisa la ruta).
 *
 * Un tratamiento que ya se usó en citas o ventas NO se elimina (se perdería la trazabilidad de lo
 * facturado): se INACTIVA, y así deja de ofrecerse al agendar.
 */

const MAX_PESOS = 9_999_999_999; // lo que cabe en DECIMAL(12,2)

/** Precio en pesos enteros ≥ 0 (acepta 90000 o '90000'). */
const precio = () => (valor) => {
  if (vacio(valor)) return null;
  const n = typeof valor === 'number' ? valor : /^\d+(\.\d+)?$/.test(String(valor).trim()) ? Number(valor) : NaN;
  if (!Number.isFinite(n) || n < 0) return 'Ingresa un precio válido.';
  if (!Number.isInteger(n)) return 'Ingresa el precio en pesos, sin centavos.';
  return n > MAX_PESOS ? 'El precio es demasiado grande.' : null;
};

const REGLAS = {
  codigo_servicio: [reglas.requerido('Escribe el código.'), reglas.texto(20), reglas.patron(/^[A-Z0-9-]{3,20}$/, 'Mayúsculas, números y guiones (3 a 20).')],
  nombre_servicio: [reglas.requerido('Escribe el nombre del tratamiento.'), reglas.texto(100)],
  descripcion: [reglas.texto(1000)],
  precio_base: [reglas.requerido('Escribe el precio.'), precio()],
};

const ESTADOS = ['ACTIVO', 'INACTIVO'];

function idDe(valor) {
  const id = aId(valor);
  if (!id) throw noExiste('El tratamiento');
  return id;
}

/** Normaliza lo validado: código en mayúsculas, descripción vacía → NULL, precio como número. */
function limpiar(datos) {
  const out = { ...datos };
  if (out.codigo_servicio !== undefined) out.codigo_servicio = String(out.codigo_servicio).toUpperCase();
  if (out.descripcion !== undefined) out.descripcion = vacio(out.descripcion) ? null : out.descripcion;
  if (out.precio_base !== undefined) out.precio_base = Number(out.precio_base);
  return out;
}

const duplicado = () => new ApiError(409, 'Ya existe un tratamiento con ese código.', { code: 'DUPLICATE', fields: { codigo_servicio: 'Ese código ya está en uso.' } });

export const listar = ({ soloActivos = false } = {}) => servicioRepo.listar({ soloActivos });

export async function obtener(idParam) {
  const servicio = await servicioRepo.buscarPorId(idDe(idParam));
  if (!servicio) throw noExiste('El tratamiento');
  return servicio;
}

export async function crear(sesion, body = {}) {
  // El código se compara en mayúsculas: "serv-006" y "SERV-006" son el mismo.
  const datos = pick(body, servicioRepo.CAMPOS);
  if (typeof datos.codigo_servicio === 'string') datos.codigo_servicio = datos.codigo_servicio.toUpperCase();
  validar(datos, REGLAS);
  const servicio = limpiar(datos);
  if (await servicioRepo.codigoTomado(servicio.codigo_servicio)) throw duplicado();

  return withTransaction(async (conn) => {
    const id = await servicioRepo.crear(conn, servicio);
    await auditoria.registrar({ idUsuario: sesion.user.id_usuario, accion: 'CREAR', tabla: 'servicio', detalles: `Servicio #${id} ${servicio.codigo_servicio} ${servicio.nombre_servicio}` }, conn);
    return servicioRepo.buscarPorId(id, conn);
  });
}

/** PUT: se validan todos los campos obligatorios (reemplazo completo de los datos editables). */
export async function actualizar(sesion, idParam, body = {}) {
  const id = idDe(idParam);
  const datos = pick(body, servicioRepo.CAMPOS);
  if (typeof datos.codigo_servicio === 'string') datos.codigo_servicio = datos.codigo_servicio.toUpperCase();
  validar(datos, REGLAS);
  const cambios = limpiar(datos);
  if (!(await servicioRepo.buscarPorId(id))) throw noExiste('El tratamiento');
  if (await servicioRepo.codigoTomado(cambios.codigo_servicio, id)) throw duplicado();

  return withTransaction(async (conn) => {
    await servicioRepo.actualizar(conn, id, cambios);
    await auditoria.registrar({ idUsuario: sesion.user.id_usuario, accion: 'ACTUALIZAR', tabla: 'servicio', detalles: `Servicio #${id}: ${Object.keys(cambios).join(', ')}` }, conn);
    return servicioRepo.buscarPorId(id, conn);
  });
}

/** PATCH /:id/estado { estado: 'ACTIVO' | 'INACTIVO' } */
export async function cambiarEstado(sesion, idParam, body = {}) {
  const id = idDe(idParam);
  validar(body, { estado: [reglas.requerido('Indica el estado.'), reglas.texto(20), reglas.unoDe(ESTADOS, 'Estado no válido.')] });
  const estado = body.estado.trim();

  return withTransaction(async (conn) => {
    const servicio = await servicioRepo.buscarPorId(id, conn);
    if (!servicio) throw noExiste('El tratamiento');
    await servicioRepo.cambiarEstado(conn, id, estado);
    await auditoria.registrar({ idUsuario: sesion.user.id_usuario, accion: `SERVICIO_${estado}`, tabla: 'servicio', detalles: `Servicio #${id}: ${servicio.estado} → ${estado}` }, conn);
    return servicioRepo.buscarPorId(id, conn);
  });
}

/** DELETE: solo si nunca se usó. Si tiene citas, consultas o ventas → 409 (mejor inactivarlo). */
export async function eliminar(sesion, idParam) {
  const id = idDe(idParam);
  return withTransaction(async (conn) => {
    const servicio = await servicioRepo.buscarPorId(id, conn);
    if (!servicio) throw noExiste('El tratamiento');
    if (await servicioRepo.enUso(id, conn)) {
      throw new ApiError(409, `"${servicio.nombre_servicio}" ya se usó en citas o consultas: no se puede eliminar. Inactívalo para que no se ofrezca más.`, { code: 'HAS_REFERENCES' });
    }
    try {
      await servicioRepo.eliminar(conn, id);
    } catch (error) {
      // Ventas que lo referencian (columna venta.id_servicio): la llave foránea lo impide.
      if (error.code === 'ER_ROW_IS_REFERENCED_2') throw new ApiError(409, `"${servicio.nombre_servicio}" tiene ventas registradas: no se puede eliminar. Inactívalo.`, { code: 'HAS_REFERENCES' });
      throw error;
    }
    await auditoria.registrar({ idUsuario: sesion.user.id_usuario, accion: 'ELIMINAR', tabla: 'servicio', detalles: `Servicio #${id} ${servicio.codigo_servicio}` }, conn);
    return { id_servicio: id };
  });
}
