import { useEffect, useState } from 'react'
import { cambiosDelMes, fondoEmergencia, mapaCalor, proyeccionPrestamo, simularAdelanto } from '../analisis'
import { Lineas } from '../charts'
import { C, corto } from '../colores'
import { getConfig, setConfig } from '../db'
import { hoy, mesDe, type Datos } from '../logic'
import { fechaCorta, gs, nombreMes, parseMonto } from '../util'

// 4. Lo que más cambió en el mes (también se usa en el cierre)
export function ResumenMes({ d, mes = mesDe(hoy()) }: { d: Datos; mes?: string }) {
  const r = cambiosDelMes(d, mes)
  if (!r.hayAnterior) return null
  return (
    <section className="card" style={{ gap: 10 }}>
      <div className="row base"><h2>Resumen de {nombreMes(mes)}</h2><span className="sub">vs {nombreMes(r.ant)}</span></div>
      <ol className="resumen">
        {r.top.map((t) => <li key={t.texto}><span className={`ind ${t.bueno ? 'ok' : 'mal'}`} aria-label={t.bueno ? 'a favor' : 'en contra'}>{t.bueno ? '▲' : '▼'}</span><span>{t.texto}</span></li>)}
      </ol>
      <div className="row small muted sep"><span>Ingresos {gs(r.ingresos)}</span><span>Gastos {gs(r.gasto)}</span>{r.tasa !== null && <span>Ahorro {r.tasa}%</span>}</div>
    </section>
  )
}

// 1. Fondo de emergencia
export function FondoEmergencia({ d }: { d: Datos }) {
  const [meta, setMeta] = useState(6)
  useEffect(() => { getConfig('metaEmergencia', 6).then(setMeta) }, [])
  const f = fondoEmergencia(d, meta)
  const pct = Math.min(100, (f.meses / meta) * 100)
  const cambiar = (m: number) => { setMeta(m); setConfig('metaEmergencia', m) }
  return (
    <section className="card">
      <div className="row base"><h2>Fondo de emergencia</h2><span className="sub">meta {meta} meses</span></div>
      <div className="col"><span className="mid">{f.meses.toLocaleString('es-PY', { maximumFractionDigits: 1 })} meses</span>
        <span className="small muted">Tu dinero disponible ({corto(f.liquidez)}) cubre ese tiempo de gastos, a {corto(f.gasto)} por mes.</span></div>
      <div className="meta-bar" role="img" aria-label={`${Math.round(pct)}% de la meta`}>
        <div style={{ width: `${pct}%` }} />
        {[1, 2, 3].map((k) => k * 3 < meta && <span key={k} className="marca" style={{ left: `${((k * 3) / meta) * 100}%` }} />)}
      </div>
      <div className="row small"><span className="muted">0</span><span className={f.falta ? 'muted' : 'okc b'}>{f.falta ? `Faltan ${gs(f.falta)} Gs.` : 'Meta cumplida'}</span><span className="muted">{corto(f.meta)}</span></div>
      <div className="chips">{[3, 6, 12].map((m) => <button key={m} className={`chip ${m === meta ? 'on' : ''}`} aria-pressed={m === meta} onClick={() => cambiar(m)}>{m} meses</button>)}</div>
      <span className="small muted">Cuenta las cuentas marcadas como líquidas (caja de ahorro, efectivo y fondos mutuos). El gasto mensual es el promedio de tus últimos meses completos, con gastos fijos.</span>
    </section>
  )
}

// 2. Proyección del préstamo y simulador de pago adelantado
export function ProyeccionPrestamos({ d }: { d: Datos }) {
  const [extra, setExtra] = useState('')
  if (!d.prestamos.length) return null
  return <>{d.prestamos.map((p) => {
    const pr = proyeccionPrestamo(d, p.id)
    if (!pr.pendientes.length) return null
    const x = parseMonto(extra)
    const sim = simularAdelanto(d, p.id, x)!
    const fin = pr.pendientes.at(-1)!.vencimiento
    const et = pr.puntos.map((q) => `${q.fecha.slice(5, 7)}/${q.fecha.slice(2, 4)}`)
    return (
      <section key={p.id} className="card">
        <div className="row base"><h2>Préstamo {p.entidad}</h2><span className="sub">termina {fechaCorta(fin)}/{fin.slice(0, 4)}</span></div>
        <div className="grid2">
          <div className="col"><span className="small muted">Capital por pagar</span><span className="b" style={{ fontSize: 17 }}>{gs(sim.capital)}</span></div>
          <div className="col"><span className="small muted">Interés + IVA por pagar</span><span className="b" style={{ fontSize: 17 }}>{gs(pr.interesFuturo)}</span></div>
        </div>
        <Lineas titulo={`Capital pendiente del préstamo ${p.entidad} por cuota`} etiquetas={et} alto={150} series={[{ nombre: 'Capital pendiente', color: C.naranja, valores: pr.puntos.map((q) => q.capital), area: true, grueso: true }]} />
        <span className="small muted">{pr.pendientes.length} cuotas restantes · cuota actual {gs(sim.cuota.cuotaActual)} con IVA.</span>
        <div className="sep col" style={{ gap: 10 }}>
          <span className="b" style={{ fontSize: 14 }}>¿Y si adelanto un pago a capital?</span>
          <div className="f"><label className="l" htmlFor={`adel-${p.id}`}>Monto a adelantar</label>
            <input id={`adel-${p.id}`} className="field" inputMode="numeric" placeholder="Ej. 10.000.000" value={extra} onChange={(e) => { const v = parseMonto(e.target.value); setExtra(v ? gs(v) : '') }} /></div>
          <div className="chips">{[5e6, 10e6, 20e6].map((v) => <button key={v} className="chip" onClick={() => setExtra(gs(v))}>{corto(v)}</button>)}</div>
          {x > 0 && <div className="grid2">
            <div className="opcion"><span className="small muted b">Misma cuota, terminas antes</span><span className="b okc" style={{ fontSize: 17 }}>Ahorras {corto(sim.plazo.ahorro)}</span><span className="small">{sim.plazo.mesesMenos} cuotas menos · termina {sim.plazo.fin.slice(5, 7)}/{sim.plazo.fin.slice(0, 4)}</span></div>
            <div className="opcion"><span className="small muted b">Mismo plazo, cuota menor</span><span className="b okc" style={{ fontSize: 17 }}>Ahorras {corto(sim.cuota.ahorro)}</span><span className="small">Cuota {gs(sim.cuota.cuotaNueva)} ({gs(sim.cuota.cuotaActual - sim.cuota.cuotaNueva)} menos)</span></div>
          </div>}
          {x > 0 && <span className="small muted">Estimación con tasa {p.tasaAnual}% anual + IVA {p.ivaSobreInteres}% sobre el interés. Confirma con el banco si cobra comisión por adelanto y qué opción aplica.</span>}
        </div>
      </section>
    )
  })}</>
}

// 5. Mapa de calor del gasto diario
const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
const DIAS_L = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados', 'domingos']
const RAMPA = ['#E9ECF0', '#b6d5f8', '#6aabf1', '#257de0', '#1757ac', '#0e3d7e'] // vacío + azul secuencial claro→oscuro
const nivel = (v: number, max: number) => (v <= 0 ? 0 : Math.min(5, 1 + Math.floor((v / max) * 4.999)))

export function MapaCalor({ d }: { d: Datos }) {
  const m = mapaCalor(d, 10)
  const [sel, setSel] = useState<{ fecha: string; valor: number } | null>(null)
  const top = m.prom.indexOf(Math.max(...m.prom))
  const bajo = m.prom.indexOf(Math.min(...m.prom))
  const umbrales = [1, 2, 3, 4].map((k) => (k / 5) * m.max)
  return (
    <section className="card">
      <div className="row base"><h2>Qué días gastas más</h2><span className="sub">últimas 10 semanas</span></div>
      <div className="calor">
        <div className="dias">{DIAS.map((x) => <span key={x}>{x}</span>)}</div>
        <div className="semanas">
          {m.cols.map((col, w) => (
            <div key={w} className="semana">
              {col.map((c) => c.futuro
                ? <span key={c.fecha} className="celda futuro" />
                : <button key={c.fecha} className={`celda ${sel?.fecha === c.fecha ? 'sel' : ''}`} style={{ background: RAMPA[nivel(c.valor, m.max)] }} aria-label={`${fechaCorta(c.fecha)}: ${gs(c.valor)} Gs.`} onClick={() => setSel(c)} />)}
            </div>
          ))}
        </div>
      </div>
      <div className="row small">
        <span className="muted">{sel ? <>El {fechaCorta(sel.fecha)} gastaste <span className="b" style={{ color: 'var(--ink)' }}>{gs(sel.valor)} Gs.</span></> : 'Toca un día para ver el monto.'}</span>
        <span className="escala" aria-hidden="true">Menos{RAMPA.map((c) => <i key={c} style={{ background: c }} />)}Más</span>
      </div>
      <div className="sep col" style={{ gap: 8 }}>
        <span className="small"><span className="b">Los {DIAS_L[top]}</span> son tu día más caro: {gs(m.prom[top])} Gs. en promedio. Los {DIAS_L[bajo]}, el más tranquilo ({gs(m.prom[bajo])}).</span>
        <div className="prom-dias">{m.prom.map((v, k) => (
          <div key={k} className="col" style={{ alignItems: 'center', gap: 4 }}>
            <div className="pbar"><div style={{ height: `${(v / Math.max(1, ...m.prom)) * 100}%`, background: k === top ? C.azul : '#9dc8f7' }} /></div>
            <span className="small muted">{DIAS[k].slice(0, 2)}</span>
          </div>
        ))}</div>
      </div>
      <span className="small muted">Gasto dentro del tope (sin gastos fijos), reintegros descontados. Escala: hasta {corto(umbrales[0])}, {corto(umbrales[1])}, {corto(umbrales[2])}, {corto(umbrales[3])} y más.</span>
    </section>
  )
}
