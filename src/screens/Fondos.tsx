import { useState } from 'react'
import type { Cuenta } from '../db'
import { actualizarValorFondo, fechaValorFondo, hoy, saldo, type Datos } from '../logic'
import { Icon, NombreCuenta } from '../ui'
import { fechaCorta, gs, parseMonto } from '../util'

// Fondos mutuos e inversiones líquidas: se actualizan con el valor del día que muestra la casa de bolsa.
const fondosLiquidos = (d: Datos) => d.cuentas.filter((c) => c.activa && c.tipo === 'inversion' && !c.restringida)

export function ActualizarFondo({ d, c, toast, listo }: { d: Datos; c: Cuenta; toast: (s: string) => void; listo?: () => void }) {
  const [valor, setValor] = useState('')
  const [fecha, setFecha] = useState(hoy())
  const calc = saldo(d, c, fecha)
  const v = parseMonto(valor)
  const dif = v ? v - calc : 0

  async function guardar() {
    if (v <= 0) return
    await actualizarValorFondo(c.id, v, fecha || hoy())
    toast(`${c.nombre}: ${gs(v)} Gs. al ${fechaCorta(fecha || hoy())}`)
    setValor('')
    listo?.()
  }

  return (
    <div className="col" style={{ gap: 8 }}>
      <div className="grid2">
        <div className="f"><label className="l" htmlFor={`fv-${c.id}`}>Valor de hoy</label>
          <input id={`fv-${c.id}`} className="field" inputMode="numeric" placeholder={gs(calc)} value={valor} onChange={(e) => { const x = parseMonto(e.target.value); setValor(x ? gs(x) : '') }} /></div>
        <div className="f"><label className="l" htmlFor={`ff-${c.id}`}>Fecha</label>
          <input id={`ff-${c.id}`} className="field" type="date" value={fecha} max={hoy()} onChange={(e) => setFecha(e.target.value)} /></div>
      </div>
      <span className="small muted">Copia el valor total que muestra la casa de bolsa (incluye lo que invertiste hasta ese día).</span>
      {v > 0 && <span className="small" style={{ color: dif >= 0 ? 'var(--ok-ink)' : 'var(--warn-ink)' }}>Rendimiento desde el {fechaCorta(fechaValorFondo(d, c, fecha))}: {dif >= 0 ? '+' : '−'}{gs(Math.abs(dif))} Gs.</span>}
      <button className="btn sm" disabled={!v} onClick={guardar}>Actualizar valor</button>
    </div>
  )
}

// Tarjeta de Inicio: valor de cada fondo y botón para actualizarlo al día
export function TarjetaFondos({ d, toast }: { d: Datos; toast: (s: string) => void }) {
  const [abierto, setAbierto] = useState<string | null>(null)
  const fondos = fondosLiquidos(d)
  if (!fondos.length) return null
  const total = fondos.reduce((s, c) => s + saldo(d, c), 0)
  return (
    <section className="card" style={{ gap: 4 }}>
      <div className="row base" style={{ marginBottom: 6 }}><h2>Fondos mutuos</h2><span className="sub">{gs(total)} Gs.</span></div>
      {fondos.map((c, i) => {
        const abierta = abierto === c.id
        return (
          <div key={c.id} style={{ borderBottom: i < fondos.length - 1 ? '1px solid var(--line2)' : 0, paddingBottom: abierta ? 12 : 0 }}>
            <button className="item" style={{ borderBottom: 0, width: '100%' }} aria-expanded={abierta} onClick={() => setAbierto(abierta ? null : c.id)}>
              <span className="col" style={{ flex: 1, textAlign: 'left' }}>
                <span style={{ fontSize: 14, fontWeight: 500 }}><NombreCuenta c={c} /></span>
                <span className="small muted">Actualizado al {fechaCorta(fechaValorFondo(d, c))} · tocar para actualizar</span>
              </span>
              <span className="amt">{gs(saldo(d, c))}</span>
              <span style={{ display: 'flex', transform: abierta ? 'rotate(90deg)' : undefined }}><Icon.chev /></span>
            </button>
            {abierta && <ActualizarFondo d={d} c={c} toast={toast} listo={() => setAbierto(null)} />}
          </div>
        )
      })}
    </section>
  )
}
