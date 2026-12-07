import { withTransaction } from '../config/db.js';
import { ApiError, forbidden, noExiste } from '../utils/api-error.js';
import { PERMISOS, puede } from '../utils/permisos.js';
import { validar, reglas, pick, vacio, aId, hoyIso } from '../utils/validators.js';
import * as ventaRepo from '../repositories/venta.repository.js';
import * as pacienteRepo from '../repositories/paciente.repository.js';
import * as servicioRepo from '../repositories/servicio.repository.js';
import * as auditoria from '../repositories/auditoria.repository.js';

/**
 * Ventas y abonos (RF-PAG-01…04). Mismo contrato que el mock de frontend/js/services/ventas.service.js.
 * `sesion` es { user, permisos } del usuario que hace la petición (lo deja verifyToken).
 *
 *   - LEER: el personal con REGISTRAR_PAGO (administrador, recepción) ve todo; el PACIENTE, solo lo suyo.
 *   - ESCRIBIR (crear venta, abonar): REGISTRAR_PAGO, que revisa la ruta.
 *
 * Los montos son pesos ENTEROS: el peso colombiano no usa centavos en la práctica, y así no hay errores
 * de redondeo de punto flotante (0.1 + 0.2 !== 0.3). Un valor con decimales se rechaza, no se redondea.
 */

const ESTADOS = ['PENDIENTE', 'PAGADO'];
const MODALIDADES = ['CONTADO', 'CREDITO'];
const MAX_PESOS = 9_999_999_999; // lo que cabe en DECIMAL(12,2)
const MAX_SERVICIOS = 20;

/** Regla de un monto en pesos: entero, mayor que 0 y dentro de la columna. Acepta 90000 o '90000'. */
const pesos = (mensajeCero) => (valor) => {
  if (vacio(valor)) return null;
  const n = typeof valor === 'number' ? valor : typeof valor === 'string' && /^-?\d+(\.\d+)?$/.test(valor.trim()) ? Number(valor) : NaN;
  if (!Number.isFinite(n)) return 'Ingresa un valor numérico.';
  if (n <= 0) return mensajeCero;
  if (!Number.isInteger(n)) return 'Ingresa el valor en pesos, sin centavos.';
  return n > MAX_PESOS ? 'El valor es demasiado grande.' : null;
};

/** Ver ventas: el personal con REGISTRAR_PAGO, o el paciente (solo las suyas, lo filtra cada función). */
function assertPuedeLeer(sesion) {
  if (sesion.user.rol !== 'PACIENTE' && !puede(sesion, PERMISOS.REGISTRAR_PAGO)) throw forbidden('No tienes permiso para ver pagos.');
}

/** El PACIENTE solo ve lo suyo, sin importar qué filtro mande: se impone desde la sesión. */
const pacienteDeSesion = (sesion) => (sesion.user.rol === 'PACIENTE' ? (sesion.user.id_paciente ?? 0) : null);

/* ------------------------------------------------------------------ */
/* Consultar                                                           */
/* ------------------------------------------------------------------ */

/** GET /ventas?id_paciente=&estado= → ventas con el nombre del paciente, la más reciente primero. */
export async function listar(sesion, query = {}) {
  assertPuedeLeer(sesion);
  const filtros = pick(query, ['id_paciente', 'estado']);
  validar(filtros, { id_paciente: [reglas.id()], estado: [reglas.texto(20), reglas.unoDe(ESTADOS, 'Estado no válido.')] });
  return ventaRepo.listar({
    idPaciente: pacienteDeSesion(sesion) ?? (vacio(filtros.id_paciente) ? null : aId(filtros.id_paciente)),
    estado: vacio(filtros.estado) ? null : filtros.estado,
  });
}

/** Una venta con sus abonos (del primero al último). */
export async function obtener(sesion, idParam) {
  assertPuedeLeer(sesion);
  const id = aId(idParam);
  const venta = id && (await ventaRepo.buscarPorId(id));
  if (!venta) throw noExiste('La venta');
  if (sesion.user.rol === 'PACIENTE' && venta.id_paciente !== sesion.user.id_paciente) throw forbidden('Solo puedes consultar tu propia información.');
  return { ...venta, pagos: await ventaRepo.pagosDeVenta(venta.id_venta) };
}

/**
 * Métricas de los dashboards (RF-PAG-04): ventas pendientes, saldo por cobrar, recaudado hoy y los
 * totales facturado / recaudado. Para el PACIENTE, las mismas cifras pero solo de sus ventas.
 */
export async function resumen(sesion) {
  assertPuedeLeer(sesion);
  return ventaRepo.resumen({ idPaciente: pacienteDeSesion(sesion), hoy: hoyIso() });
}

/* ------------------------------------------------------------------ */
/* Registrar venta                                                     */
/* ------------------------------------------------------------------ */

const REGLAS_VENTA = {
  id_paciente: [reglas.requerido('Elige el paciente.'), reglas.id('Elige el paciente.')],
  monto_total: [pesos('El monto debe ser mayor a 0.')],
  modalidad_pago: [reglas.requerido('Elige contado o crédito.'), reglas.texto(20), reglas.unoDe(MODALIDADES, 'Elige contado o crédito.')],
};

/** Lista de ids de servicios: [1, 3] o ['1', '3'], sin repetidos y con un tope. */
function idsDeServicios(valor) {
  if (!Array.isArray(valor) || !valor.length || valor.length > MAX_SERVICIOS) return null;
  const ids = valor.map(aId);
  return ids.every(Boolean) && new Set(ids).size === ids.length ? ids : null;
}

/**
 * Plan de pago: CONTADO (una cuota) o CREDITO (2 a 24 cuotas). La venta nace con monto_pagado = 0, es
 * decir PENDIENTE; los pagos se registran después como abonos.
 *
 * `servicios` (opcional) son los tratamientos que se cobran: deben existir (404) y estar ACTIVOS (422). Si no se
 * manda `monto_total`, el total es la suma de sus precios base; si se manda, manda el valor escrito
 * (p. ej. con un descuento). La base no tiene tabla de detalle, así que los tratamientos quedan
 * anotados en la auditoría de la venta.
 */
export async function crearVenta(sesion, body = {}) {
  // El formulario de pagos.html manda un solo tratamiento (id_servicio); la API también acepta servicios: [..].
  const datos = pick(body, ['id_paciente', 'monto_total', 'modalidad_pago', 'numero_cuotas', 'servicios']);
  if (vacio(datos.servicios) && !vacio(body.id_servicio)) datos.servicios = [body.id_servicio];
  const exigeServicio = await ventaRepo.tieneServicio();
  validar(datos, REGLAS_VENTA, (data, fields) => {
    const extra = {};
    if (exigeServicio && vacio(data.servicios)) extra.id_servicio = 'Elige el tratamiento.';
    if (vacio(data.monto_total) && vacio(data.servicios)) extra.monto_total = 'Escribe el valor total o elige los tratamientos.';
    if (!vacio(data.servicios) && !idsDeServicios(data.servicios)) extra.servicios = `Elige entre 1 y ${MAX_SERVICIOS} tratamientos distintos.`;
    if (!fields.modalidad_pago && data.modalidad_pago === 'CREDITO') {
      const cuotas = aId(data.numero_cuotas);
      if (!(cuotas >= 2 && cuotas <= 24)) extra.numero_cuotas = 'Entre 2 y 24 cuotas.';
    }
    return extra;
  });

  // Mismo orden y mismos códigos que al agendar (citas.service.js): paciente, luego tratamientos;
  // uno que no existe → 404, uno INACTIVO → 422 (el dato está bien escrito, la regla no lo acepta).
  const idPaciente = aId(datos.id_paciente);
  if (!(await pacienteRepo.buscarPorId(idPaciente))) throw noExiste('El paciente');
  const ids = vacio(datos.servicios) ? [] : idsDeServicios(datos.servicios);
  const servicios = ids.length ? await servicioRepo.buscarVarios(ids) : [];
  const porId = new Map(servicios.map((s) => [s.id_servicio, s]));
  const faltante = ids.find((id) => !porId.has(id));
  if (faltante) throw noExiste('El tratamiento');
  const inactivo = ids.find((id) => porId.get(id).estado !== 'ACTIVO');
  if (inactivo) throw new ApiError(422, 'Ese tratamiento no está disponible.', { code: 'INACTIVE_SERVICE', fields: { servicios: `${porId.get(inactivo).nombre_servicio} está inactivo.` } });

  const venta = {
    id_paciente: idPaciente,
    id_servicio: ids[0] ?? null, // la venta queda ligada al primer tratamiento (columna de la base del equipo)
    monto_total: vacio(datos.monto_total) ? Math.round(servicios.reduce((suma, s) => suma + s.precio_base, 0)) : Number(datos.monto_total),
    modalidad_pago: datos.modalidad_pago,
    numero_cuotas: datos.modalidad_pago === 'CONTADO' ? 1 : aId(datos.numero_cuotas),
  };

  return withTransaction(async (conn) => {
    const id = await ventaRepo.crear(conn, venta);
    const tratamientos = ids.length ? ` (${ids.map((i) => porId.get(i).nombre_servicio).join(', ')})` : '';
    await auditoria.registrar({ idUsuario: sesion.user.id_usuario, accion: 'CREAR', tabla: 'venta', detalles: `Venta #${id} por ${venta.monto_total}${tratamientos}` }, conn);
    return ventaRepo.buscarPorId(id, conn);
  });
}

/* ------------------------------------------------------------------ */
/* Registrar abono                                                     */
/* ------------------------------------------------------------------ */

const REGLAS_ABONO = {
  id_metodo: [reglas.requerido('Elige un método de pago.'), reglas.id('Elige un método de pago.')],
  monto_abonado: [reglas.requerido('Escribe el valor del abono.'), pesos('Debe ser mayor a 0.')],
};

/**
 * Abono a una venta, en una transacción:
 *   1. bloquea la venta (FOR UPDATE): dos abonos simultáneos se atienden uno detrás del otro;
 *   2. 409 si ya está PAGADO, 400 si el método no existe, 422 si el abono supera el saldo;
 *   3. guarda el pago con su número de cuota, suma el monto a monto_pagado y deja la auditoría.
 * Cuando monto_pagado llega a monto_total, la columna generada estado_venta pasa sola a PAGADO.
 */
export async function registrarAbono(sesion, idParam, body = {}) {
  const idVenta = aId(idParam);
  if (!idVenta) throw noExiste('La venta');
  const datos = pick(body, ['id_metodo', 'monto_abonado']);
  validar(datos, REGLAS_ABONO);
  const idMetodo = aId(datos.id_metodo);
  const monto = Number(datos.monto_abonado);

  return withTransaction(async (conn) => {
    const venta = await ventaRepo.bloquear(conn, idVenta);
    if (!venta) throw noExiste('La venta');
    if (venta.estado_venta === 'PAGADO') throw new ApiError(409, 'Esta venta ya está pagada.', { code: 'ALREADY_PAID' });
    if (!(await ventaRepo.existeMetodo(idMetodo, conn))) throw new ApiError(400, 'Revisa los datos marcados.', { fields: { id_metodo: 'Elige un método de pago.' }, code: 'VALIDATION' });
    if (monto > venta.saldo_pendiente) {
      throw new ApiError(422, 'El abono supera el saldo pendiente.', { fields: { monto_abonado: `El saldo es ${venta.saldo_pendiente}.` }, code: 'EXCEEDS_BALANCE' });
    }

    const idPago = await ventaRepo.registrarPago(conn, { id_venta: idVenta, id_metodo: idMetodo, monto_abonado: monto, numero_cuota_actual: (await ventaRepo.contarPagos(conn, idVenta)) + 1 });
    await ventaRepo.sumarPagado(conn, idVenta, monto);
    const actualizada = await ventaRepo.buscarPorId(idVenta, conn);
    await auditoria.registrar({ idUsuario: sesion.user.id_usuario, accion: 'ABONO', tabla: 'pago_venta', detalles: `Venta #${idVenta}: abono ${monto}, saldo ${actualizada.saldo_pendiente}` }, conn);
    return { venta: { ...actualizada, pagos: await ventaRepo.pagosDeVenta(idVenta, conn) }, pago: await ventaRepo.buscarPago(idPago, conn) };
  });
}

/**
 * Pago en línea del PACIENTE (mis-pagos.html). Es un pago SIMULADO: aún no hay pasarela contratada,
 * así que no se cobra a ninguna tarjeta; queda registrado como un abono más de su venta.
 * Reglas extra sobre registrarAbono: solo el paciente, solo su propia venta y sin EFECTIVO
 * (el efectivo se paga en la caja del consultorio).
 */
export async function pagarEnLinea(sesion, idParam, body = {}) {
  if (sesion.user.rol !== 'PACIENTE') throw forbidden('El pago en línea lo hace el paciente desde su cuenta. En el consultorio usa "Registrar abono".');
  const idVenta = aId(idParam);
  const venta = idVenta && (await ventaRepo.buscarPorId(idVenta));
  if (!venta) throw noExiste('La venta');
  if (venta.id_paciente !== sesion.user.id_paciente) throw forbidden('Solo puedes pagar tus propias ventas.');
  const metodo = (await ventaRepo.metodos()).find((m) => m.id_metodo === aId(body.id_metodo));
  if (metodo?.nombre_metodo === 'EFECTIVO') {
    throw new ApiError(400, 'Revisa los datos marcados.', { fields: { id_metodo: 'El efectivo se paga en el consultorio. Elige tarjeta o transferencia.' }, code: 'VALIDATION' });
  }
  return registrarAbono(sesion, idVenta, body);
}

/** Métodos de pago (efectivo, tarjetas, transferencia): los usa el formulario de abono. */
export const metodos = () => ventaRepo.metodos();
