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
