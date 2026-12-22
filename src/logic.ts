import { nombrePagoTC } from './cuentas'
import { db, type CompraCuotas, type Cuenta, type CuotaPrestamo, type Movimiento, type Prestamo, type Recurrente, type Valoracion } from './db'

// ---------- fechas ----------
export const pad = (n: number) => String(n).padStart(2, '0')
export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const hoy = () => iso(new Date())
export const mesDe = (f: string) => f.slice(0, 7)
export const parse = (f: string) => { const [y, m, d] = f.split('-').map(Number); return new Date(y, m - 1, d) }
export function sumarMeses(f: string, n: number) {
  const d = parse(f)
  const dia = d.getDate()
  const r = new Date(d.getFullYear(), d.getMonth() + n, 1)
  const ultimo = new Date(r.getFullYear(), r.getMonth() + 1, 0).getDate()
  r.setDate(Math.min(dia, ultimo))
  return iso(r)
}
export const diasDelMes = (mes: string) => { const [y, m] = mes.split('-').map(Number); return new Date(y, m, 0).getDate() }
export const diasEntre = (a: string, b: string) => Math.round((parse(b).getTime() - parse(a).getTime()) / 864e5)

// Feriados nacionales de Paraguay (editables en el futuro desde Ajustes)
export const FERIADOS = new Set([
  '2026-12-08', '2026-12-25', '2027-01-01', '2027-03-01', '2027-03-25', '2027-03-26', '2027-05-01',
  '2027-05-14', '2027-05-15', '2027-06-12', '2027-08-15', '2027-09-29', '2027-12-08', '2027-12-25',
])
export function ultimoDiaHabil(mes: string) {
  const [y, m] = mes.split('-').map(Number)
  const d = new Date(y, m, 0)
  while (d.getDay() === 0 || d.getDay() === 6 || FERIADOS.has(iso(d))) d.setDate(d.getDate() - 1)
  return iso(d)
}

// ---------- datos ----------
export interface Datos {
  cuentas: Cuenta[]
  movs: Movimiento[]
  cuotas: CuotaPrestamo[]
  prestamos: Prestamo[]
  recurrentes: Recurrente[]
  presupuestos: Record<string, number>
  valoraciones: Valoracion[]
  compras: CompraCuotas[]
}

export async function cargarDatos(): Promise<Datos> {
  const [cuentas, movs, cuotas, prestamos, recurrentes, pres, valoraciones, compras] = await Promise.all([
    db.cuentas.orderBy('orden').toArray(), db.movimientos.toArray(), db.cuotasPrestamo.orderBy('numero').toArray(),
    db.prestamos.toArray(), db.recurrentes.toArray(), db.presupuestos.toArray(), db.valoraciones.toArray(), db.comprasCuotas.toArray(),
  ])
  return { cuentas, movs, cuotas, prestamos, recurrentes, presupuestos: Object.fromEntries(pres.map((p) => [p.id, p.monto])), valoraciones, compras }
}

// Efecto de un movimiento sobre una cuenta (con signo)
export function efecto(m: Movimiento, cuentaId: string) {
  if (m.tipo === 'transferencia') {
    if (m.cuentaId === cuentaId) return -m.monto
    if (m.cuentaDestinoId === cuentaId) return m.monto
    return 0
  }
  if (m.cuentaId !== cuentaId) return 0
  if (m.tipo === 'gasto') return -m.monto
  if (m.tipo === 'ajuste') return m.monto
  return m.monto // ingreso, reintegro
}

// Anclas de saldo: el saldo inicial (al empezar su día) y, en inversiones, cada valor cargado (al cerrar su día).
interface Ancla { fecha: string; valor: number; inicio: boolean; orden: number }
function anclas(d: Datos, c: Cuenta): Ancla[] {
  const a: Ancla[] = [{ fecha: c.fechaSaldoInicial, valor: c.saldoInicial, inicio: true, orden: 0 }]
  if (c.tipo === 'inversion') for (const v of d.valoraciones) if (v.cuentaId === c.id) a.push({ fecha: v.fecha, valor: v.valor, inicio: false, orden: v.id ?? 0 })
  return a.sort((x, y) => x.fecha.localeCompare(y.fecha) || Number(x.inicio ? 0 : 1) - Number(y.inicio ? 0 : 1) || x.orden - y.orden)
}

// Saldo a una fecha: parte del dato más reciente (saldo inicial o valor cargado) y suma los movimientos posteriores.
// Para fechas anteriores a todo dato cargado, se reconstruye hacia atrás desde el primero (sirve para los gráficos).
export function saldo(d: Datos, c: Cuenta, hasta = hoy()) {
  const movs = d.movs.filter((m) => m.origen !== 'importado' && (m.cuentaId === c.id || m.cuentaDestinoId === c.id))
  const lista = anclas(d, c)
  const previas = lista.filter((a) => a.fecha <= hasta)
  const a = previas.at(-1)
  if (a) return a.valor + movs.filter((m) => (a.inicio ? m.fecha >= a.fecha : m.fecha > a.fecha) && m.fecha <= hasta).reduce((s, m) => s + efecto(m, c.id), 0)
  const b = lista[0]
  const r = b.valor - movs.filter((m) => m.fecha > hasta && (b.inicio ? m.fecha < b.fecha : m.fecha <= b.fecha)).reduce((s, m) => s + efecto(m, c.id), 0)
  // un fondo abierto después de esa fecha solo deja el rendimiento como resto: se muestra en cero
  return c.tipo === 'inversion' && Math.abs(r) < Math.abs(b.valor) * 0.01 ? 0 : r
}

// ---------- inversiones (fondos mutuos) ----------
// Fecha del último dato cargado del fondo (valor del día o saldo inicial)
export const fechaValorFondo = (d: Datos, c: Cuenta, hasta = hoy()) => anclas(d, c).filter((a) => a.fecha <= hasta).at(-1)?.fecha ?? c.fechaSaldoInicial

// Guarda el valor del fondo a una fecha. Si ya había uno ese día, lo reemplaza.
// El valor debe incluir todo lo invertido hasta ese día (lo que muestra la app de la casa de bolsa).
export async function actualizarValorFondo(cuentaId: string, valor: number, fecha = hoy()) {
  await db.transaction('rw', db.valoraciones, async () => {
    await db.valoraciones.where('cuentaId').equals(cuentaId).filter((v) => v.fecha === fecha).delete()
    await db.valoraciones.add({ cuentaId, fecha, valor })
  })
}

// ---------- tarjetas ----------
export function estadoTarjeta(d: Datos, c: Cuenta, h = hoy()) {
  const s = saldo(d, c, h)
  const futuras = d.movs.filter((m) => m.cuentaId === c.id && m.compraCuotasId && m.fecha > h)
  const porCompra = new Map<number, { compra: CompraCuotas; restantes: number; total: number }>()
  for (const m of futuras) {
    const compra = d.compras.find((x) => x.id === m.compraCuotasId)
    if (!compra) continue
    const e = porCompra.get(compra.id!) ?? { compra, restantes: 0, total: 0 }
    e.restantes += 1; e.total += m.monto
    porCompra.set(compra.id!, e)
  }
  return {
    deuda: Math.max(0, -s), // lo facturado/consumido y no pagado
    saldo: s,
    cuotasPorFacturar: futuras.reduce((a, m) => a + m.monto, 0),
    compras: [...porCompra.values()],
  }
}

export const cuentaCaja = (d: Datos) =>
  d.cuentas.find((c) => c.cajaPrincipal && c.activa) ?? d.cuentas.find((c) => c.operativa && c.activa && c.tipo !== 'tarjeta')

// ---------- préstamo ----------
export interface ParamsPrestamo {
  entidad: string; capital: number; tasaAnual: number; ivaSobreInteres: number
  plazoMeses: number; mesesSoloInteres: number; primerVencimiento: string; cuotasPagadas: number; cuentaDebitoId: string
}

// Sistema francés con meses iniciales de solo interés (interés mensual = saldo × tasa ÷ 12)
export function generarCuotario(p: ParamsPrestamo, prestamoId: string): CuotaPrestamo[] {
  const i = p.tasaAnual / 100 / 12
  const nAmort = p.plazoMeses - p.mesesSoloInteres
  const cuotaFija = i === 0 ? p.capital / nAmort : (p.capital * i) / (1 - Math.pow(1 + i, -nAmort))
  let saldoK = p.capital
  const out: CuotaPrestamo[] = []
  for (let n = 1; n <= p.plazoMeses; n++) {
    const interes = Math.round(saldoK * i)
    let capital = n <= p.mesesSoloInteres ? 0 : Math.round(cuotaFija - saldoK * i)
    if (n === p.plazoMeses) capital = Math.round(saldoK)
    saldoK -= capital
    out.push({ prestamoId, numero: n, vencimiento: sumarMeses(p.primerVencimiento, n - 1), capital, interes, iva: Math.round((interes * p.ivaSobreInteres) / 100), pagada: n <= p.cuotasPagadas })
  }
  return out
}

export async function crearPrestamo(p: ParamsPrestamo) {
  const id = `${p.entidad.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`
  await db.transaction('rw', db.prestamos, db.cuotasPrestamo, async () => {
    await db.prestamos.add({ id, entidad: p.entidad, capital: p.capital, tasaAnual: p.tasaAnual, ivaSobreInteres: p.ivaSobreInteres, cuentaDebitoId: p.cuentaDebitoId })
    await db.cuotasPrestamo.bulkAdd(generarCuotario(p, id))
  })
}

export async function eliminarPrestamo(id: string) {
  await db.transaction('rw', db.prestamos, db.cuotasPrestamo, async () => {
    await db.prestamos.delete(id)
    await db.cuotasPrestamo.where('prestamoId').equals(id).delete()
  })
}

export function estadoPrestamo(d: Datos, p: Prestamo, h = hoy()) {
  const cuotas = d.cuotas.filter((c) => c.prestamoId === p.id)
  const pendientes = cuotas.filter((c) => !c.pagada)
  const pagadas = cuotas.filter((c) => c.pagada)
  const capitalPendiente = pendientes.reduce((s, c) => s + c.capital, 0)
  const ultimoVto = pagadas.at(-1)?.vencimiento ?? cuotas[0]?.vencimiento ?? h
  const dias = Math.max(0, diasEntre(ultimoVto, h))
  const interesDevengado = Math.round(capitalPendiente * (p.tasaAnual / 100) * (dias / 365) * (1 + p.ivaSobreInteres / 100))
  const proxima = pendientes[0]
  return {
    capitalPendiente, capitalPagado: p.capital - capitalPendiente, interesDevengado, proxima,
    deuda: capitalPendiente + interesDevengado,
    interesesFuturos: pendientes.reduce((s, c) => s + c.interes + c.iva, 0),
    pagadas: pagadas.length, total: cuotas.length,
  }
}

export async function registrarCuotaPrestamo(p: Prestamo, c: CuotaPrestamo, fecha = hoy()) {
  await db.transaction('rw', db.movimientos, db.cuotasPrestamo, async () => {
    const base = { fecha, cuentaId: p.cuentaDebitoId, origen: 'sistema' as const, creado: Date.now(), prestamoCuota: c.numero }
    await db.movimientos.add({ ...base, tipo: 'transferencia', cuentaDestinoId: `prestamo-${p.id}`, monto: c.capital, comercio: `${p.entidad} · capital cuota ${c.numero}`, categoria: 'Pago de deuda' })
    await db.movimientos.add({ ...base, tipo: 'gasto', monto: c.interes + c.iva, comercio: `${p.entidad} · interés e IVA cuota ${c.numero}`, categoria: 'Costos financieros e impuestos', subcategoria: 'Intereses', fueraDePresupuesto: true })
    await db.cuotasPrestamo.update(c.id!, { pagada: true })
  })
}

// ---------- compras en cuotas ----------
export async function agregarCompraCuotas(compra: CompraCuotas, etiquetas: string[] = []) {
  const id = await db.comprasCuotas.add(compra)
  const movs: Movimiento[] = []
  for (let i = 0; i < compra.cantidad; i++) {
    movs.push({
      fecha: sumarMeses(compra.primeraFacturacion, i), tipo: 'gasto', cuentaId: compra.tarjetaId, monto: compra.montoCuota,
      comercio: compra.comercio, descripcion: `Cuota ${i + 1} de ${compra.cantidad}`, categoria: compra.categoria,
      etiquetas: ['cuotas', ...etiquetas], compraCuotasId: id as number, cuotaNumero: i + 1, origen: 'sistema', creado: Date.now(),
    })
  }
  await db.movimientos.bulkAdd(movs)
}

// ---------- presupuesto del mes ----------
export function gastoNeto(m: Movimiento) {
  if (m.fueraDePresupuesto) return 0
  if (m.tipo === 'gasto') return m.monto
  if (m.tipo === 'reintegro') return -m.monto
  return 0
}

export function resumenMes(d: Datos, mes: string, h = hoy()) {
  const delMes = d.movs.filter((m) => mesDe(m.fecha) === mes)
  const porCat: Record<string, number> = {}
  const porCatSinCuotas: Record<string, number> = {}
  let gastos = 0, reintegros = 0, ingresos = 0, cuotasMes = 0, recurrentesHechos = 0, fijos = 0
  for (const m of delMes) {
    const g = gastoNeto(m)
    const k = m.categoria ?? 'Por clasificar'
    if (g !== 0) porCat[k] = (porCat[k] ?? 0) + g
    if (g !== 0 && !m.compraCuotasId) porCatSinCuotas[k] = (porCatSinCuotas[k] ?? 0) + g
    if (m.tipo === 'gasto' && !m.fueraDePresupuesto) gastos += m.monto
    if (m.tipo === 'reintegro' && !m.fueraDePresupuesto) reintegros += m.monto
    if (m.fueraDePresupuesto && m.tipo === 'gasto') fijos += m.monto
    if (m.fueraDePresupuesto && m.tipo === 'reintegro') fijos -= m.monto
    if (m.tipo === 'ingreso') ingresos += m.monto
    if (m.compraCuotasId && !m.fueraDePresupuesto) cuotasMes += m.monto
    if (m.recurrenteId && m.tipo === 'gasto' && !m.fueraDePresupuesto) recurrentesHechos += m.monto
  }
  const neto = gastos - reintegros
  const pendientes = recurrentesPendientes(d, mes)
  // gastos fijos (recurrentes): no cuentan en el tope; se informan aparte
  const fijosPendientes = pendientes.filter((r) => r.tipo === 'gasto').reduce((s, r) => s + netoRecurrente(r), 0)
  // proyección: lo variable se extrapola; las cuotas del mes se suman completas
  const dias = diasDelMes(mes)
  const transcurridos = mesDe(h) === mes ? parse(h).getDate() : dias
  const cuotasYaFacturadas = delMes.filter((m) => m.compraCuotasId && m.fecha <= h).reduce((s, m) => s + m.monto, 0)
  const variable = neto - cuotasMes - recurrentesHechos
  const fijoMes = cuotasMes + recurrentesHechos
  const proyeccion = Math.round((variable / Math.max(1, transcurridos)) * dias + fijoMes)
  return { neto, gastos, reintegros, ingresos, fijos, fijosPendientes, porCat, porCatSinCuotas, cuotasMes, cuotasYaFacturadas, proyeccion, pendientes, tope: d.presupuestos.total ?? 0 }
}

export function recurrentesPendientes(d: Datos, mes: string) {
  return d.recurrentes.filter((r) => r.activo && r.monto > 0 && !d.movs.some((m) => m.recurrenteId === r.id && mesDe(m.fecha) === mes))
}

export const netoRecurrente = (r: Recurrente) => r.monto - Math.round((r.monto * (r.reintegroPct ?? 0)) / 100)

// Confirma un gasto fijo (o aporte) del mes: el gasto queda fuera del tope; si se cobra en una tarjeta,
// registra el reintegro y el pago de la tarjeta desde la cuenta elegida.
export async function confirmarRecurrente(r: Recurrente, mes: string, monto = r.monto, cuentas: Cuenta[] = []) {
  const dia = Math.min(r.dia, diasDelMes(mes))
  const f = `${mes}-${pad(dia)}`
  const fecha = f > hoy() ? hoy() : f
  const base = { fecha, origen: 'manual' as const, creado: Date.now() }
  await db.transaction('rw', db.movimientos, async () => {
    if (r.tipo === 'transferencia') {
      await db.movimientos.add({ ...base, tipo: 'transferencia', cuentaId: r.cuentaId, cuentaDestinoId: r.cuentaDestinoId, monto, comercio: r.nombre, categoria: r.categoria, recurrenteId: r.id })
      return
    }
    await db.movimientos.add({ ...base, tipo: 'gasto', cuentaId: r.cuentaId, monto, comercio: r.nombre, categoria: r.categoria, subcategoria: r.subcategoria, recurrenteId: r.id, fueraDePresupuesto: true })
    const reint = Math.round((monto * (r.reintegroPct ?? 0)) / 100)
    if (reint > 0) await db.movimientos.add({ ...base, tipo: 'reintegro', cuentaId: r.cuentaId, monto: reint, comercio: `Reintegro ${r.nombre}`, categoria: r.categoria, subcategoria: r.subcategoria, descripcion: `Reintegro ${r.reintegroPct}%`, recurrenteId: r.id, fueraDePresupuesto: true })
    const tarjeta = cuentas.find((c) => c.id === r.cuentaId && c.tipo === 'tarjeta')
    if (tarjeta && r.pagoDesdeId) await db.movimientos.add({ ...base, tipo: 'transferencia', cuentaId: r.pagoDesdeId, cuentaDestinoId: tarjeta.id, monto: monto - reint, comercio: nombrePagoTC(tarjeta), categoria: 'Pago de tarjeta', descripcion: `Pago de ${r.nombre}` })
  })
}

// ---------- flujo libre, patrimonio, ratios ----------
export function flujoLibre(d: Datos, h = hoy()) {
  const mes = mesDe(h)
  const sueldo = ultimoDiaHabil(mes)
  const operativas = d.cuentas.filter((c) => c.operativa && c.activa)
  const enCuenta = operativas.reduce((s, c) => s + saldo(d, c, h), 0)
  const idsOp = new Set(operativas.map((c) => c.id))
  const tarjetas = d.cuentas.filter((c) => c.tipo === 'tarjeta')
  const porPagarTarjetas = tarjetas.reduce((s, c) => s + estadoTarjeta(d, c, h).deuda, 0)
  const recPend = recurrentesPendientes(d, mes).filter((r) => idsOp.has(r.cuentaId) || (r.pagoDesdeId && idsOp.has(r.pagoDesdeId))).reduce((s, r) => s + netoRecurrente(r), 0)
  let cuotasPrestamos = 0
  for (const p of d.prestamos) {
    const e = estadoPrestamo(d, p, h)
    if (e.proxima && e.proxima.vencimiento <= sueldo) cuotasPrestamos += e.proxima.capital + e.proxima.interes + e.proxima.iva
  }
  const pendiente = porPagarTarjetas + recPend + cuotasPrestamos
  const libre = enCuenta - pendiente
  const diasRest = Math.max(1, diasEntre(h, sueldo))
  return { enCuenta, pendiente, libre, sueldo, diasRest, porDia: Math.round(libre / diasRest), detalle: { porPagarTarjetas, recPend, cuotasPrestamos } }
}

export function patrimonio(d: Datos, h = hoy()) {
  let activos = 0, pasivos = 0, liquidez = 0, deudaConInteres = 0, cuotasPorFacturar = 0
  for (const c of d.cuentas.filter((x) => x.activa)) {
    if (c.tipo === 'tarjeta') {
      const e = estadoTarjeta(d, c, h)
      pasivos += e.deuda + e.cuotasPorFacturar
      cuotasPorFacturar += e.cuotasPorFacturar
      if (c.diaVencimiento && e.deuda > 0 && vencioSinPagar(c, h)) deudaConInteres += e.deuda
    } else {
      const s = saldo(d, c, h)
      if (s >= 0) activos += s; else pasivos += -s
      if (c.liquida) liquidez += s
    }
  }
  let prestamos = 0
  for (const p of d.prestamos) prestamos += estadoPrestamo(d, p, h).deuda
  pasivos += prestamos
  return { activos, pasivos, neto: activos - pasivos, liquidez, deudaConInteres, cuotasPorFacturar, prestamos }
}

// Aproximación: si hoy es posterior al día de vencimiento del mes y la tarjeta tiene saldo, ese saldo ya genera interés.
function vencioSinPagar(c: Cuenta, h: string) {
  return parse(h).getDate() > (c.diaVencimiento ?? 31)
}

export function gastoPromedio(d: Datos, meses = 6, h = hoy()) {
  const mesActual = mesDe(h)
  const lista: number[] = []
  for (let i = 1; i <= meses; i++) {
    const mes = mesDe(sumarMeses(`${mesActual}-01`, -i))
    const t = d.movs.filter((m) => mesDe(m.fecha) === mes).reduce((s, m) => s + gastoNeto(m), 0)
    if (t > 0) lista.push(t)
  }
  return lista.length ? Math.round(lista.reduce((a, b) => a + b, 0) / lista.length) : 0
}

export function ratios(d: Datos, h = hoy()) {
  const p = patrimonio(d, h)
  const mes = mesDe(h)
  const r = resumenMes(d, mes, h)
  const cuotasPrestamos = d.prestamos.map((x) => estadoPrestamo(d, x, h).proxima).reduce((s, c) => s + (c ? c.capital + c.interes + c.iva : 0), 0)
  const prom = gastoPromedio(d, 6, h) || r.tope
  const ingreso = r.ingresos || ultimoIngreso(d)
  const ahorro = d.movs.filter((m) => mesDe(m.fecha) === mes && m.tipo === 'transferencia' && d.cuentas.find((c) => c.id === m.cuentaDestinoId)?.tipo === 'inversion').reduce((s, m) => s + m.monto, 0)
  return {
    liquidez: prom + cuotasPrestamos > 0 ? p.liquidez / (prom + cuotasPrestamos) : 0,
    endeudamiento: ingreso ? (cuotasPrestamos + r.cuotasMes) / ingreso : null,
    tasaAhorro: ingreso ? ahorro / ingreso : null,
    solvencia: p.activos ? p.neto / p.activos : 0,
    cobertura: p.pasivos ? p.activos / p.pasivos : 0,
    deudaConInteres: p.deudaConInteres,
    promedioGasto: prom, ingreso, ahorro,
  }
}

function ultimoIngreso(d: Datos) {
  const ing = d.movs.filter((m) => m.tipo === 'ingreso' && m.categoria === 'Sueldo').sort((a, b) => b.fecha.localeCompare(a.fecha))
  return ing[0]?.monto ?? 0
}
