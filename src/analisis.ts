import type { Cuenta } from './db'
import { diasDelMes, estadoPrestamo, estadoTarjeta, gastoNeto, hoy, iso, mesDe, parse, patrimonio, resumenMes, saldo, sumarMeses, type Datos } from './logic'

// Fechas de corte para las curvas: cada 7 días desde el primer dato cargado hasta hoy (hoy siempre incluido)
export function cortes(d: Datos, h = hoy(), maxPuntos = 26) {
  const inicios = d.cuentas.filter((c) => c.tipo !== 'inversion' || !c.restringida).map((c) => c.fechaSaldoInicial)
  const primerMov = d.movs.filter((m) => m.origen !== 'importado').map((m) => m.fecha).sort()[0]
  let ini = [...inicios, primerMov].filter(Boolean).sort()[0] ?? h
  // no más de ~6 meses de puntos semanales
  const minimo = (() => { const x = parse(h); x.setDate(x.getDate() - 7 * (maxPuntos - 1)); return iso(x) })()
  if (ini < minimo) ini = minimo
  const out: string[] = []
  const x = parse(ini)
  while (iso(x) < h) { out.push(iso(x)); x.setDate(x.getDate() + 7) }
  out.push(h)
  return out
}

export function seriePatrimonio(d: Datos, fechas: string[]) {
  return fechas.map((f) => { const p = patrimonio(d, f); return { fecha: f, activos: p.activos, pasivos: p.pasivos, neto: p.neto, liquidez: p.liquidez } })
}

export const fondos = (d: Datos) => d.cuentas.filter((c) => c.activa && c.tipo === 'inversion')

export function serieInversiones(d: Datos, fechas: string[]) {
  const fs = fondos(d)
  return { cuentas: fs, valores: fs.map((c) => fechas.map((f) => Math.max(0, saldo(d, c, f)))) }
}

// Lo aportado (neto) a una inversión: transferencias que entran menos las que salen
export function aportado(d: Datos, c: Cuenta, desde: string, hasta = hoy()) {
  return d.movs.filter((m) => m.tipo === 'transferencia' && m.fecha > desde && m.fecha <= hasta && (m.cuentaDestinoId === c.id || m.cuentaId === c.id))
    .reduce((s, m) => s + (m.cuentaDestinoId === c.id ? m.monto : -m.monto), 0)
}

// Rendimiento de un fondo entre dos fechas = cambio de valor − aportes netos del período
export function rendimiento(d: Datos, c: Cuenta, desde: string, hasta = hoy()) {
  const ini = saldo(d, c, desde), fin = saldo(d, c, hasta)
  const ap = aportado(d, c, desde, hasta)
  return { ini, fin, aportes: ap, ganancia: fin - ini - ap }
}

export function meses(d: Datos, h = hoy(), max = 12) {
  const primero = mesDe(d.movs.filter((m) => m.origen !== 'importado').map((m) => m.fecha).sort()[0] ?? h)
  const out: string[] = []
  let m = mesDe(h)
  while (m >= primero && out.length < max) { out.unshift(m); m = mesDe(sumarMeses(`${m}-01`, -1)) }
  return out
}

export function serieMensual(d: Datos, ms: string[], h = hoy()) {
  return ms.map((mes) => {
    const r = resumenMes(d, mes, h)
    const ahorro = d.movs.filter((m) => mesDe(m.fecha) === mes && m.tipo === 'transferencia' && d.cuentas.find((c) => c.id === m.cuentaDestinoId)?.tipo === 'inversion' && d.cuentas.find((c) => c.id === m.cuentaId)?.tipo !== 'inversion')
      .reduce((s, m) => s + m.monto, 0)
    return { mes, variable: r.neto, fijos: r.fijos, gastoTotal: r.neto + r.fijos, ingresos: r.ingresos, ahorro, tope: r.tope, porCat: r.porCat }
  })
}

// Gasto acumulado día a día dentro del tope (este mes y el anterior)
export function ritmoGasto(d: Datos, mes: string) {
  const dias = diasDelMes(mes)
  const porDia = new Array(dias).fill(0)
  for (const m of d.movs) if (mesDe(m.fecha) === mes) porDia[Number(m.fecha.slice(8, 10)) - 1] += gastoNeto(m)
  let acc = 0
  return porDia.map((v) => (acc += v))
}

export function composicion(d: Datos, h = hoy()) {
  const grupos: Record<string, number> = {}
  const suma = (k: string, v: number) => { if (v > 0) grupos[k] = (grupos[k] ?? 0) + v }
  for (const c of d.cuentas.filter((x) => x.activa && x.tipo !== 'tarjeta')) {
    const s = saldo(d, c, h)
    if (c.tipo === 'inversion') suma(c.restringida ? 'Inversiones a plazo' : 'Fondos mutuos', s)
    else if (c.tipo === 'efectivo') suma('Efectivo', s)
    else suma('Cuentas bancarias', s)
  }
  const pas: { nombre: string; valor: number }[] = []
  for (const p of d.prestamos) { const e = estadoPrestamo(d, p, h); if (e.deuda > 0) pas.push({ nombre: `Préstamo ${p.entidad}`, valor: e.deuda }) }
  let tarjetas = 0
  for (const c of d.cuentas.filter((x) => x.activa && x.tipo === 'tarjeta')) { const e = estadoTarjeta(d, c, h); tarjetas += e.deuda + e.cuotasPorFacturar }
  if (tarjetas > 0) pas.push({ nombre: 'Tarjetas', valor: tarjetas })
  return {
    activos: Object.entries(grupos).map(([nombre, valor]) => ({ nombre, valor })).sort((a, b) => b.valor - a.valor),
    pasivos: pas.sort((a, b) => b.valor - a.valor),
  }
}

// ---------- 1. Fondo de emergencia ----------
// Gasto mensual de referencia: promedio de los últimos meses completos (gastos dentro del tope + fijos)
export function gastoMensualRef(d: Datos, h = hoy(), n = 3) {
  const ms = meses(d, h).filter((m) => m < mesDe(h)).slice(-n)
  const vals = serieMensual(d, ms, h).map((m) => m.gastoTotal).filter((v) => v > 0)
  if (vals.length) return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length)
  const r = resumenMes(d, mesDe(h), h)
  return r.proyeccion + r.fijos + r.fijosPendientes
}

export function fondoEmergencia(d: Datos, metaMeses: number, h = hoy()) {
  const p = patrimonio(d, h)
  const gasto = gastoMensualRef(d, h)
  const meta = gasto * metaMeses
  return { liquidez: p.liquidez, gasto, meses: gasto ? p.liquidez / gasto : 0, meta, falta: Math.max(0, meta - p.liquidez) }
}

// ---------- 2. Proyección del préstamo y pago adelantado ----------
export function proyeccionPrestamo(d: Datos, prestamoId: string) {
  const pend = d.cuotas.filter((c) => c.prestamoId === prestamoId && !c.pagada).sort((a, b) => a.numero - b.numero)
  let saldoK = pend.reduce((s, c) => s + c.capital, 0)
  const puntos = [{ fecha: pend[0]?.vencimiento ?? hoy(), capital: saldoK }]
  for (const c of pend) { saldoK -= c.capital; puntos.push({ fecha: c.vencimiento, capital: Math.max(0, saldoK) }) }
  return { pendientes: pend, puntos, interesFuturo: pend.reduce((s, c) => s + c.interes + c.iva, 0) }
}

// Simula un pago extra a capital hoy. Dos opciones: mantener la cuota y terminar antes, o mantener el plazo y bajar la cuota.
export function simularAdelanto(d: Datos, prestamoId: string, extra: number) {
  const pr = d.prestamos.find((x) => x.id === prestamoId)
  const { pendientes, interesFuturo } = proyeccionPrestamo(d, prestamoId)
  if (!pr || !pendientes.length) return null
  const i = pr.tasaAnual / 100 / 12, iva = pr.ivaSobreInteres / 100
  const capital = pendientes.reduce((s, c) => s + c.capital, 0)
  const nuevo = Math.max(0, capital - extra)
  const primera = pendientes.find((c) => c.capital > 0) ?? pendientes[0]
  const cuotaBase = primera.capital + primera.interes // cuota sin IVA (sistema francés)
  // A) misma cuota, menos meses
  let s = nuevo, mesesA = 0, intA = 0
  while (s > 0.5 && mesesA < 600) { const int = s * i; intA += int * (1 + iva); s -= Math.max(1, cuotaBase - int); mesesA++ }
  // B) mismo plazo, cuota menor
  const n = pendientes.length
  const cuotaB = i === 0 ? nuevo / n : (nuevo * i) / (1 - Math.pow(1 + i, -n))
  let sb = nuevo, intB = 0
  for (let k = 0; k < n; k++) { const int = sb * i; intB += int * (1 + iva); sb -= cuotaB - int }
  const finA = pendientes[Math.max(0, mesesA - 1)]?.vencimiento ?? pendientes[0].vencimiento
  return {
    capital, interesFuturo, nuevo,
    plazo: { meses: mesesA, mesesMenos: n - mesesA, ahorro: Math.round(interesFuturo - intA), fin: finA },
    cuota: { cuotaActual: Math.round(cuotaBase + primera.interes * iva), cuotaNueva: Math.round(cuotaB + nuevo * i * iva), ahorro: Math.round(interesFuturo - intB) },
    finActual: pendientes.at(-1)!.vencimiento,
  }
}

// ---------- 4. Resumen del mes: lo que más cambió ----------
export function cambiosDelMes(d: Datos, mes: string, h = hoy()) {
  const ant = mesDe(sumarMeses(`${mes}-01`, -1))
  const [a, b] = serieMensual(d, [ant, mes], h)
  const finMes = (m: string) => { const x = `${m}-${String(diasDelMes(m)).padStart(2, '0')}`; return x > h ? h : x }
  const pA = patrimonio(d, finMes(ant)), pB = patrimonio(d, finMes(mes))
  const items: { texto: string; peso: number; bueno: boolean }[] = []
  const pct = (x: number, y: number) => (y ? Math.round(((x - y) / Math.abs(y)) * 100) : null)
  const dPat = pB.neto - pA.neto
  items.push({ texto: `Patrimonio neto ${dPat >= 0 ? 'subió' : 'bajó'} ${gsTxt(Math.abs(dPat))} Gs.`, peso: Math.abs(dPat), bueno: dPat >= 0 })
  const dG = b.gastoTotal - a.gastoTotal
  if (a.gastoTotal) items.push({ texto: `Gastaste ${gsTxt(Math.abs(dG))} Gs. ${dG >= 0 ? 'más' : 'menos'} que en ${nombre(ant)} (${pct(b.gastoTotal, a.gastoTotal)! >= 0 ? '+' : ''}${pct(b.gastoTotal, a.gastoTotal)}%)`, peso: Math.abs(dG), bueno: dG <= 0 })
  const dAh = b.ahorro - a.ahorro
  if (b.ahorro || a.ahorro) items.push({ texto: `Invertiste ${gsTxt(b.ahorro)} Gs. (${dAh >= 0 ? '+' : '−'}${gsTxt(Math.abs(dAh))} vs ${nombre(ant)})`, peso: Math.abs(dAh), bueno: dAh >= 0 })
  const cats = new Set([...Object.keys(a.porCat), ...Object.keys(b.porCat)])
  for (const c of cats) {
    const x = b.porCat[c] ?? 0, y = a.porCat[c] ?? 0, dif = x - y
    if (Math.abs(dif) < 50000) continue
    items.push({ texto: `${c}: ${gsTxt(x)} Gs. (${dif >= 0 ? '+' : '−'}${gsTxt(Math.abs(dif))} vs ${nombre(ant)})`, peso: Math.abs(dif), bueno: dif <= 0 })
  }
  const tasa = b.ingresos ? Math.round((b.ahorro / b.ingresos) * 100) : null
  return { mes, ant, top: items.sort((x, y) => y.peso - x.peso).slice(0, 3), tasa, ingresos: b.ingresos, gasto: b.gastoTotal, hayAnterior: a.gastoTotal > 0 || a.ingresos > 0 }
}
const MESES_N = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const nombre = (m: string) => MESES_N[Number(m.slice(5, 7)) - 1]
const gsTxt = (n: number) => Math.round(n).toLocaleString('es-PY').replace(/,/g, '.')

// ---------- 5. Mapa de calor: gasto por día ----------
// Semanas de lunes a domingo; gasto dentro del tope (sin fijos), reintegros descontados
export function mapaCalor(d: Datos, semanas = 10, h = hoy()) {
  const porDia = new Map<string, number>()
  for (const m of d.movs) { const g = gastoNeto(m); if (g) porDia.set(m.fecha, (porDia.get(m.fecha) ?? 0) + g) }
  const fin = parse(h)
  const lunes = new Date(fin); lunes.setDate(fin.getDate() - ((fin.getDay() + 6) % 7) - 7 * (semanas - 1))
  const cols: { fecha: string; valor: number; futuro: boolean }[][] = []
  const x = new Date(lunes)
  for (let w = 0; w < semanas; w++) {
    const col = []
    for (let k = 0; k < 7; k++) { const f = iso(x); col.push({ fecha: f, valor: Math.max(0, porDia.get(f) ?? 0), futuro: f > h }); x.setDate(x.getDate() + 1) }
    cols.push(col)
  }
  // promedio por día de la semana (solo días ya transcurridos)
  const prom = [0, 1, 2, 3, 4, 5, 6].map((k) => { const v = cols.map((c) => c[k]).filter((c) => !c.futuro); return v.length ? v.reduce((s, c) => s + c.valor, 0) / v.length : 0 })
  return { cols, prom, max: Math.max(1, ...cols.flat().map((c) => c.valor)) }
}
