import { db, TABLAS, setConfig, getConfig } from './db'
import { ultimoDiaHabil, hoy, mesDe, sumarMeses, pad } from './logic'

export const gs = (n: number) => Math.round(n).toLocaleString('es-PY').replace(/,/g, '.')
export const gsM = (n: number) => `${(n / 1e6).toLocaleString('es-PY', { maximumFractionDigits: 1 })} M`
export const fechaCorta = (f: string) => `${f.slice(8, 10)}/${f.slice(5, 7)}`
const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
export const diaSemana = (f: string) => { const [y, m, d] = f.split('-').map(Number); return DIAS[new Date(y, m - 1, d).getDay()] }
export const nombreMes = (mes: string) => MESES[Number(mes.slice(5, 7)) - 1]
export const fechaLarga = (f: string) => `${diaSemana(f)} ${Number(f.slice(8, 10))} de ${nombreMes(mesDe(f))}`
export const parseMonto = (s: string) => Number(s.replace(/[^\d-]/g, '')) || 0

function descargar(nombre: string, contenido: string, tipo: string) {
  const blob = new Blob([contenido], { type: tipo })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = nombre
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

// En iPhone, compartir permite "Guardar en Archivos" → iCloud Drive
async function compartirOdescargar(nombre: string, contenido: string, tipo: string) {
  const file = new File([contenido], nombre, { type: tipo })
  const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean }
  if (nav.canShare && nav.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: nombre }); return } catch { /* cancelado: descarga normal */ }
  }
  descargar(nombre, contenido, tipo)
}

export async function exportarRespaldo() {
  const data: Record<string, unknown[]> = {}
  for (const t of TABLAS) data[t] = await db.table(t).toArray()
  const json = JSON.stringify({ app: 'finanzas-personales', version: 1, fecha: new Date().toISOString(), data })
  await compartirOdescargar(`respaldo-finanzas-${hoy()}.json`, json, 'application/json')
  await setConfig('ultimoRespaldo', hoy())
}

export async function importarRespaldo(texto: string) {
  const j = JSON.parse(texto)
  if (j.app !== 'finanzas-personales' || !j.data) throw new Error('El archivo no es un respaldo de esta app.')
  await db.transaction('rw', db.tables, async () => {
    for (const t of TABLAS) {
      await db.table(t).clear()
      if (j.data[t]?.length) await db.table(t).bulkAdd(j.data[t])
    }
  })
}

// Historial generado por el script de migración: { movimientos: [...] }
export async function importarHistorial(texto: string) {
  const j = JSON.parse(texto)
  const movs = (j.movimientos ?? []) as Record<string, unknown>[]
  if (!movs.length) throw new Error('No encontré movimientos en el archivo.')
  await db.transaction('rw', db.movimientos, async () => {
    await db.movimientos.where('fecha').below('9999').filter((m) => m.origen === 'importado').delete()
    await db.movimientos.bulkAdd(movs.map((m) => ({ ...m, origen: 'importado', creado: Date.now() })) as never[])
  })
  return movs.length
}

export async function exportarCSV() {
  const movs = await db.movimientos.orderBy('fecha').toArray()
  const cuentas = Object.fromEntries((await db.cuentas.toArray()).map((c) => [c.id, c.nombre]))
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const filas = [['ID', 'Fecha', 'Mes/Año', 'Cuenta', 'Destino', 'Tipo', 'Comercio', 'Descripción', 'Categoría', 'Subcategoría', 'Monto', 'Etiquetas', 'Origen']]
  for (const m of movs) {
    const signo = m.tipo === 'gasto' ? -1 : 1
    filas.push([String(m.id), `${m.fecha.slice(8, 10)}/${m.fecha.slice(5, 7)}/${m.fecha.slice(0, 4)}`, `${m.fecha.slice(5, 7)}/${m.fecha.slice(0, 4)}`,
      cuentas[m.cuentaId] ?? m.cuentaId, m.cuentaDestinoId ? cuentas[m.cuentaDestinoId] ?? m.cuentaDestinoId : '', m.tipo, m.comercio, m.descripcion ?? '',
      m.categoria ?? '', m.subcategoria ?? '', String(signo * m.monto), (m.etiquetas ?? []).join(' '), m.origen])
  }
  const csv = '﻿' + filas.map((f) => f.map(esc).join(';')).join('\r\n')
  await compartirOdescargar(`movimientos-${hoy()}.csv`, csv, 'text/csv')
}

// Recordatorios para el Calendario del iPhone (.ics)
export async function exportarRecordatorios() {
  const tarjetas = (await db.cuentas.where('tipo').equals('tarjeta').toArray()).filter((c) => c.activa && c.diaVencimiento)
  const ahora = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z'
  const ev: string[] = []
  const evento = (uid: string, inicio: string, titulo: string, regla: string, desc: string) => ev.push([
    'BEGIN:VEVENT', `UID:${uid}@finanzas-personales`, `DTSTAMP:${ahora}`, `DTSTART;VALUE=DATE:${inicio.replace(/-/g, '')}`,
    `SUMMARY:${titulo}`, `DESCRIPTION:${desc}`, regla,
    'BEGIN:VALARM', 'TRIGGER:PT9H', 'ACTION:DISPLAY', `DESCRIPTION:${titulo}`, 'END:VALARM', 'END:VEVENT',
  ].join('\r\n'))
  const mes = mesDe(hoy())
  // Último día hábil: último día de lunes a viernes del mes (los feriados se ajustan en la app)
  evento('cierre', ultimoDiaHabil(mes), 'Cierre mensual de finanzas', 'RRULE:FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1', 'Cobro del sueldo: abre la app y haz el cierre del mes.')
  const prox = (dia: number) => { const f = `${mes}-${pad(dia)}`; return f >= hoy() ? f : sumarMeses(f, 1) }
  for (const p of await db.prestamos.toArray()) {
    const c = (await db.cuotasPrestamo.where('prestamoId').equals(p.id).toArray()).find((x) => !x.pagada)
    if (!c) continue
    const dia = Number(c.vencimiento.slice(8, 10))
    evento(`prestamo-${p.id}`, c.vencimiento, `Cuota ${p.entidad}`, `RRULE:FREQ=MONTHLY;BYMONTHDAY=${dia}`, 'Registra el pago de la cuota en Deudas.')
  }
  for (const t of tarjetas) evento(`vto-${t.id}`, prox(t.diaVencimiento!), `Vence ${t.nombre}`, `RRULE:FREQ=MONTHLY;BYMONTHDAY=${t.diaVencimiento}`, 'Paga el total para no generar interés.')
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Finanzas Personales//ES', 'CALSCALE:GREGORIAN', ...ev, 'END:VCALENDAR'].join('\r\n')
  descargar('recordatorios-finanzas.ics', ics, 'text/calendar')
}

export async function pedirPersistencia() {
  try { return navigator.storage?.persist ? await navigator.storage.persist() : false } catch { return false }
}

export async function diasSinRespaldo() {
  const u = await getConfig<string | null>('ultimoRespaldo', null)
  if (!u) return null
  const [y, m, d] = u.split('-').map(Number)
  return Math.floor((Date.now() - new Date(y, m - 1, d).getTime()) / 864e5)
}
