import { useState } from 'react'
import type { Movimiento } from '../db'
import { hoy, mesDe, resumenMes, sumarMeses, type Datos } from '../logic'
import { Icon, Top, iniciales } from '../ui'
import { nombreCuenta } from '../cuentas'
import { diaSemana, fechaCorta, gs, nombreMes } from '../util'

type Filtro = 'todos' | 'gasto' | 'ingreso' | 'transferencia' | 'fijos' | 'cuotas' | 'revisar'

export default function Movimientos({ d, editar }: { d: Datos; editar: (m: Movimiento) => void }) {
  const [mes, setMes] = useState(mesDe(hoy()))
  const [q, setQ] = useState('')
  const [filtro, setFiltro] = useState<Filtro>('todos')
  const nombre = (id?: string) => (d.cuentas.find((c) => c.id === id) ? nombreCuenta(d.cuentas.find((c) => c.id === id)) : undefined) ?? (id?.startsWith('prestamo-') ? 'Préstamo' : id ?? '')
  const r = resumenMes(d, mes)
  const qq = q.trim().toLowerCase()

  const lista = d.movs
    .filter((m) => mesDe(m.fecha) === mes)
    .filter((m) => filtro === 'todos' || (filtro === 'cuotas' ? !!m.compraCuotasId : filtro === 'fijos' ? !!m.fueraDePresupuesto && m.tipo !== 'ajuste' : filtro === 'revisar' ? m.categoria === 'Por clasificar' : filtro === 'gasto' ? m.tipo === 'gasto' || m.tipo === 'reintegro' : m.tipo === filtro))
    .filter((m) => !qq || `${m.comercio} ${m.descripcion ?? ''} ${m.categoria ?? ''} ${(m.etiquetas ?? []).join(' ')}`.toLowerCase().includes(qq))
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || (b.creado - a.creado))

  const grupos = new Map<string, Movimiento[]>()
  for (const m of lista) grupos.set(m.fecha, [...(grupos.get(m.fecha) ?? []), m])
  const h = hoy()

  const chip = (f: Filtro, t: string) => <button key={f} className={`chip${filtro === f ? ' dark' : ''}`} style={{ height: 36 }} onClick={() => setFiltro(f)}>{t}</button>

  return (
    <>
      <Top title="Movimientos" right={
        <div className="row" style={{ gap: 0 }}>
          <button className="iconbtn plain" aria-label="Mes anterior" onClick={() => setMes(mesDe(sumarMeses(`${mes}-01`, -1)))}><Icon.back /></button>
          <span className="b" style={{ fontSize: 14, minWidth: 92, textAlign: 'center', textTransform: 'capitalize' }}>{nombreMes(mes)} {mes.slice(0, 4)}</span>
          <button className="iconbtn plain" aria-label="Mes siguiente" onClick={() => setMes(mesDe(sumarMeses(`${mes}-01`, 1)))}><span style={{ transform: 'scaleX(-1)', display: 'flex' }}><Icon.back /></span></button>
        </div>} />
      <main className="page">
        <label htmlFor="buscar" className="sr">Buscar</label>
        <input id="buscar" className="field" placeholder="Buscar comercio, categoría o #etiqueta" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="chips scroll">
          {chip('todos', 'Todos')}{chip('gasto', 'Gastos')}{chip('ingreso', 'Ingresos')}{chip('transferencia', 'Transferencias')}{chip('fijos', 'Fijos')}{chip('cuotas', 'Cuotas')}{chip('revisar', 'Por clasificar')}
        </div>
        <div className="card grid3" style={{ padding: 12, display: 'grid' }}>
          <div className="col"><span className="small muted">Gastos</span><span className="b">{gs(r.gastos)}</span></div>
          <div className="col"><span className="small muted">Reintegros</span><span className="b okc">−{gs(r.reintegros)}</span></div>
          <div className="col"><span className="small muted">Gasto neto</span><span style={{ fontWeight: 700 }}>{gs(r.neto)}</span></div>
        </div>
        {r.fijos > 0 && <span className="small muted" style={{ padding: '0 4px' }}>Además, gastos fijos fuera del presupuesto: <b>{gs(r.fijos)}</b> Gs.</span>}

        {lista.length === 0 && <div className="empty">No hay movimientos{qq ? ' con esa búsqueda' : ' en este mes'}.</div>}
        {[...grupos.entries()].map(([fecha, ms]) => (
          <section key={fecha} className="col" style={{ gap: 8 }}>
            <h2 className="section-t">{fecha === h ? 'Hoy' : diaSemana(fecha)} · {fechaCorta(fecha)}{fecha > h ? ' · por facturar' : ''}</h2>
            <div className="list">
              {ms.map((m) => {
                const esT = m.tipo === 'transferencia'
                const signo = m.tipo === 'gasto' ? '−' : m.tipo === 'ajuste' ? (m.monto < 0 ? '−' : '+') : esT ? '' : '+'
                const clase = m.tipo === 'reintegro' || m.tipo === 'ingreso' ? 'okc' : esT ? 'muted' : ''
                const ava = m.tipo === 'reintegro' || m.tipo === 'ingreso' ? 'o' : esT ? '' : m.categoria === 'Salidas y vida social' ? 'w' : 'a'
                const detalle = esT ? `${nombre(m.cuentaId)} → ${nombre(m.cuentaDestinoId)} · no es gasto`
                  : `${m.fueraDePresupuesto && m.tipo !== 'ajuste' ? 'Fijo · ' : ''}${m.subcategoria ? `${m.categoria} › ${m.subcategoria}` : m.categoria ?? ''} · ${nombre(m.cuentaId)}${m.descripcion && m.compraCuotasId ? ` · ${m.descripcion}` : ''}`
                return (
                  <button key={m.id} className="item" onClick={() => editar(m)}>
                    <span className={`ava ${ava}`}>{esT ? <Icon.swap /> : iniciales(m.comercio)}</span>
                    <span className="col" style={{ flex: 1 }}>
                      <span style={{ fontSize: 14, fontWeight: 500 }}>{m.comercio}</span>
                      <span className="small muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{detalle}</span>
                    </span>
                    <span className={`amt ${clase}`} style={esT ? { fontWeight: 400 } : undefined}>{signo}{gs(Math.abs(m.monto))}</span>
                  </button>
                )
              })}
            </div>
          </section>
        ))}
      </main>
    </>
  )
}
