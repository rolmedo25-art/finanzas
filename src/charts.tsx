import { useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { gs } from './util'
import { C, corto } from './colores'

function escala(min: number, max: number) {
  if (min === max) { max += 1; min -= 1 }
  const paso0 = (max - min) / 4
  const p = Math.pow(10, Math.floor(Math.log10(paso0)))
  const paso = [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= paso0) ?? paso0
  const lo = Math.floor(min / paso) * paso, hi = Math.ceil(max / paso) * paso
  const ticks: number[] = []
  for (let v = lo; v <= hi + paso / 2; v += paso) ticks.push(Math.round(v))
  return { lo, hi, ticks }
}

export function Leyenda({ items }: { items: { nombre: string; color: string; linea?: boolean; punteada?: boolean }[] }) {
  return (
    <div className="leyenda" role="list">
      {items.map((i) => (
        <span key={i.nombre} role="listitem">
          {i.linea ? <svg width="16" height="8" aria-hidden="true"><line x1="1" y1="4" x2="15" y2="4" stroke={i.color} strokeWidth="2" strokeDasharray={i.punteada ? '3 3' : undefined} strokeLinecap="round" /></svg>
            : <span className="sw" style={{ background: i.color }} aria-hidden="true" />}
          {i.nombre}
        </span>
      ))}
    </div>
  )
}

const W = 340, PL = 44, PR = 10, PT = 10, PB = 24

function useHover(n: number) {
  const ref = useRef<SVGSVGElement>(null)
  const [i, setI] = useState<number | null>(null)
  const mover = (e: PointerEvent) => {
    const r = ref.current?.getBoundingClientRect(); if (!r || n === 0) return
    const x = ((e.clientX - r.left) / r.width) * W
    const paso = (W - PL - PR) / Math.max(1, n - 1)
    setI(Math.max(0, Math.min(n - 1, Math.round((x - PL) / paso))))
  }
  return { ref, i, mover, salir: () => setI(null) }
}

function Tooltip({ xPct, children }: { xPct: number; children: ReactNode }) {
  const izq = xPct > 55
  return <div className="tip" style={izq ? { right: `${100 - xPct + 2}%` } : { left: `${xPct + 2}%` }}>{children}</div>
}

export interface Serie { nombre: string; color: string; valores: number[]; grueso?: boolean; punteada?: boolean; area?: boolean }

export function Lineas({ etiquetas, series, alto = 190, refY, titulo, detalle }: {
  etiquetas: string[]; series: Serie[]; alto?: number; refY?: { valor: number; nombre: string }; titulo: string
  detalle?: (i: number) => ReactNode
}) {
  const n = etiquetas.length
  const todos = series.flatMap((s) => s.valores).concat(refY ? [refY.valor] : [])
  const { lo, hi, ticks } = escala(Math.min(0, ...todos), Math.max(0, ...todos))
  const H = alto
  const x = (i: number) => PL + (n <= 1 ? (W - PL - PR) / 2 : (i * (W - PL - PR)) / (n - 1))
  const y = (v: number) => PT + ((hi - v) / (hi - lo)) * (H - PT - PB)
  const { ref: svgRef, i: sel, mover, salir } = useHover(n)
  const cadaN = Math.ceil(n / 5)
  return (
    <div className="chart">
      <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={titulo} onPointerMove={mover} onPointerDown={mover} onPointerLeave={salir} style={{ touchAction: 'pan-y' }}>
        {ticks.map((t) => <g key={t}><line x1={PL} x2={W - PR} y1={y(t)} y2={y(t)} stroke={t === 0 ? '#C9CED6' : '#EEF0F3'} /><text x={PL - 6} y={y(t) + 4} textAnchor="end" className="ax">{corto(t)}</text></g>)}
        {etiquetas.map((e, i) => (i % cadaN === 0 || i === n - 1) && <text key={i} x={x(i)} y={H - 6} textAnchor={i === n - 1 ? 'end' : i === 0 ? 'start' : 'middle'} className="ax">{e}</text>)}
        {refY && <g><line x1={PL} x2={W - PR} y1={y(refY.valor)} y2={y(refY.valor)} stroke={C.gris} strokeDasharray="4 4" /><text x={W - PR} y={y(refY.valor) - 4} textAnchor="end" className="ax">{refY.nombre}</text></g>}
        {series.map((s) => s.area && n > 1 && <path key={`a-${s.nombre}`} d={`M${x(0)},${y(0)} ` + s.valores.map((v, i) => `L${x(i)},${y(v)}`).join(' ') + ` L${x(n - 1)},${y(0)} Z`} fill={s.color} opacity={0.1} />)}
        {series.map((s) => n > 1
          ? <polyline key={s.nombre} points={s.valores.map((v, i) => `${x(i)},${y(v)}`).join(' ')} fill="none" stroke={s.color} strokeWidth={s.grueso ? 2.5 : 2} strokeDasharray={s.punteada ? '4 4' : undefined} strokeLinejoin="round" strokeLinecap="round" />
          : <circle key={s.nombre} cx={x(0)} cy={y(s.valores[0])} r={4} fill={s.color} />)}
        {series.map((s) => !s.punteada && n > 1 && <circle key={`f-${s.nombre}`} cx={x(n - 1)} cy={y(s.valores[n - 1])} r={4} fill={s.color} stroke="#fff" strokeWidth={2} />)}
        {sel !== null && <g>
          <line x1={x(sel)} x2={x(sel)} y1={PT} y2={H - PB} stroke="#C9CED6" />
          {series.map((s) => <circle key={s.nombre} cx={x(sel!)} cy={y(s.valores[sel!])} r={4.5} fill={s.color} stroke="#fff" strokeWidth={2} />)}
        </g>}
      </svg>
      {sel !== null && <Tooltip xPct={(x(sel) / W) * 100}>
        <div className="b">{etiquetas[sel]}</div>
        {detalle ? detalle(sel) : series.map((s) => <div key={s.nombre} className="row" style={{ gap: 10 }}><span><span className="sw" style={{ background: s.color }} />{s.nombre}</span><span className="b">{gs(s.valores[sel!])}</span></div>)}
      </Tooltip>}
    </div>
  )
}

// Barras verticales apiladas (una o más capas)
export function Barras({ etiquetas, capas, alto = 190, refY, titulo }: {
  etiquetas: string[]; capas: { nombre: string; color: string; valores: number[] }[]; alto?: number; refY?: { valor: number; nombre: string }; titulo: string
}) {
  const n = etiquetas.length
  const totales = etiquetas.map((_, i) => capas.reduce((s, c) => s + Math.max(0, c.valores[i]), 0))
  const { lo, hi, ticks } = escala(0, Math.max(...totales, refY?.valor ?? 0))
  const H = alto
  const banda = (W - PL - PR) / Math.max(1, n)
  const bw = Math.min(36, banda * 0.6)
  const x = (i: number) => PL + banda * i + banda / 2
  const y = (v: number) => PT + ((hi - v) / (hi - lo)) * (H - PT - PB)
  const ref = useRef<SVGSVGElement>(null)
  const [sel, setSel] = useState<number | null>(null)
  const elegir = (e: PointerEvent) => {
    const r = ref.current?.getBoundingClientRect(); if (!r) return
    const xx = ((e.clientX - r.left) / r.width) * W
    setSel(Math.max(0, Math.min(n - 1, Math.floor((xx - PL) / banda))))
  }
  return (
    <div className="chart">
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={titulo} onPointerMove={elegir} onPointerDown={elegir} onPointerLeave={() => setSel(null)} style={{ touchAction: 'pan-y' }}>
        {ticks.map((t) => <g key={t}><line x1={PL} x2={W - PR} y1={y(t)} y2={y(t)} stroke={t === 0 ? '#C9CED6' : '#EEF0F3'} /><text x={PL - 6} y={y(t) + 4} textAnchor="end" className="ax">{corto(t)}</text></g>)}
        {etiquetas.map((e, i) => {
          let base = 0
          const visibles = capas.map((c) => Math.max(0, c.valores[i]))
          const ultima = visibles.map((v, k) => (v > 0 ? k : -1)).reduce((a, b) => Math.max(a, b), -1)
          return (
            <g key={e} opacity={sel === null || sel === i ? 1 : 0.45}>
              {capas.map((c, k) => {
                const v = visibles[k]; if (v <= 0) return null
                const y0 = y(base), y1 = y(base + v); base += v
                const gap = k < ultima ? 2 : 0 // separación entre segmentos
                const hgt = Math.max(0, y0 - y1 - gap)
                const r = k === ultima ? Math.min(4, hgt) : 0
                const x0 = x(i) - bw / 2
                const top = y1
                return <path key={c.nombre} fill={c.color} d={r
                  ? `M${x0},${y0} V${top + r} Q${x0},${top} ${x0 + r},${top} H${x0 + bw - r} Q${x0 + bw},${top} ${x0 + bw},${top + r} V${y0} Z`
                  : `M${x0},${y0} V${y0 - hgt} H${x0 + bw} V${y0} Z`} />
              })}
              <text x={x(i)} y={H - 6} textAnchor="middle" className="ax">{e}</text>
            </g>
          )
        })}
        {refY && <g><line x1={PL} x2={W - PR} y1={y(refY.valor)} y2={y(refY.valor)} stroke={C.tinta} strokeDasharray="4 4" opacity={0.6} /><text x={W - PR} y={y(refY.valor) - 4} textAnchor="end" className="ax">{refY.nombre}</text></g>}
      </svg>
      {sel !== null && <Tooltip xPct={(x(sel) / W) * 100}>
        <div className="b">{etiquetas[sel]}</div>
        {capas.map((c) => <div key={c.nombre} className="row" style={{ gap: 10 }}><span><span className="sw" style={{ background: c.color }} />{c.nombre}</span><span className="b">{gs(c.valores[sel])}</span></div>)}
        {capas.length > 1 && <div className="row" style={{ gap: 10, borderTop: '1px solid var(--line2)', paddingTop: 4 }}><span>Total</span><span className="b">{gs(totales[sel])}</span></div>}
      </Tooltip>}
    </div>
  )
}

// Barras horizontales con nombre y monto (composición, categorías)
export function BarrasH({ items, color = C.azul, total }: { items: { nombre: string; valor: number; extra?: string }[]; color?: string; total?: number }) {
  const max = Math.max(1, ...items.map((i) => i.valor))
  const suma = total ?? items.reduce((s, i) => s + i.valor, 0)
  return (
    <div className="col" style={{ gap: 10 }}>
      {items.map((i) => (
        <div key={i.nombre} className="col" style={{ gap: 4 }}>
          <div className="row" style={{ fontSize: 13 }}><span style={{ fontWeight: 500 }}>{i.nombre}</span><span><span className="b">{gs(i.valor)}</span><span className="muted"> · {suma ? Math.round((i.valor / suma) * 100) : 0}%</span></span></div>
          <div className="hbar"><div style={{ width: `${(i.valor / max) * 100}%`, background: color }} /></div>
          {i.extra && <span className="small muted">{i.extra}</span>}
        </div>
      ))}
    </div>
  )
}

// Barra única dividida en partes (activos vs pasivos, etc.)
export function BarraPartes({ partes }: { partes: { nombre: string; valor: number; color: string }[] }) {
  const tot = partes.reduce((s, p) => s + Math.max(0, p.valor), 0) || 1
  return (
    <div className="col" style={{ gap: 8 }}>
      <div className="partes" role="img" aria-label={partes.map((p) => `${p.nombre} ${gs(p.valor)}`).join(', ')}>
        {partes.filter((p) => p.valor > 0).map((p) => <div key={p.nombre} style={{ flex: p.valor / tot, background: p.color }} />)}
      </div>
      <Leyenda items={partes.map((p) => ({ nombre: `${p.nombre} ${Math.round((Math.max(0, p.valor) / tot) * 100)}%`, color: p.color }))} />
    </div>
  )
}
