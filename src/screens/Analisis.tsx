import { useMemo, useState } from 'react'
import { composicion, cortes, fondos, meses, rendimiento, ritmoGasto, serieInversiones, seriePatrimonio, serieMensual } from '../analisis'
import { BarraPartes, Barras, BarrasH, Leyenda, Lineas } from '../charts'
import { C, ORDEN, corto } from '../colores'
import { hoy, mesDe, parse, sumarMeses, type Datos } from '../logic'
import { Top } from '../ui'
import { FondoEmergencia, MapaCalor, ProyeccionPrestamos, ResumenMes } from './AnalisisExtra'
import { fechaCorta, gs, nombreMes } from '../util'

const mesCorto = (m: string) => `${nombreMes(m).slice(0, 3)}${m.slice(2, 4) !== hoy().slice(2, 4) ? ` ${m.slice(2, 4)}` : ''}`

export default function Analisis({ d }: { d: Datos }) {
  const h = hoy()
  const mesActual = mesDe(h)
  const fechas = useMemo(() => cortes(d, h), [d, h])
  const pat = useMemo(() => seriePatrimonio(d, fechas), [d, fechas])
  const ms = useMemo(() => meses(d, h), [d, h])
  const mens = useMemo(() => serieMensual(d, ms, h), [d, ms, h])
  const comp = useMemo(() => composicion(d, h), [d, h])
  const inv = useMemo(() => serieInversiones(d, fechas), [d, fechas])
  const [mesCat, setMesCat] = useState(mesActual)

  if (!d.cuentas.length) return (<><Top title="Gráficos" /><main className="page"><div className="empty">Carga tus cuentas para ver los gráficos.</div></main></>)

  const hoyP = pat.at(-1)!, iniP = pat[0]
  const varNeto = hoyP.neto - iniP.neto
  const etiq = fechas.map(fechaCorta)

  // ritmo del mes: este mes vs anterior, hasta el día de hoy
  const dia = parse(h).getDate()
  const mesAnt = mesDe(sumarMeses(`${mesActual}-01`, -1))
  const rEste = ritmoGasto(d, mesActual).slice(0, dia)
  const rAnt = ritmoGasto(d, mesAnt).slice(0, dia)
  const hayAnt = ms.includes(mesAnt)
  const tope = d.presupuestos.total ?? 0

  // categorías del mes elegido vs el anterior
  const iCat = ms.indexOf(mesCat)
  const cats = Object.entries(mens[iCat]?.porCat ?? {}).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1])
  const prevCat = iCat > 0 ? mens[iCat - 1].porCat : null

  const totalInv = inv.valores.reduce((s, v) => s + (v.at(-1) ?? 0), 0)
  const iniMes = sumarMeses(`${mesActual}-01`, 0) // primer día del mes
  const finMesAnt = (() => { const x = parse(iniMes); x.setDate(0); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}` })()

  return (
    <>
      <Top title="Gráficos" sub="Tu dinero en el tiempo" />
      <main className="page">
        <ResumenMes d={d} />

        {/* Patrimonio */}
        <section className="card">
          <div className="col"><span className="small muted b">Patrimonio neto</span>
            <span className="mid">{gs(hoyP.neto)} Gs.</span>
            <span className={`small ${varNeto >= 0 ? 'okc' : 'warnc'}`}>{varNeto >= 0 ? '▲' : '▼'} {gs(Math.abs(varNeto))} desde el {fechaCorta(iniP.fecha)}</span>
          </div>
          <Leyenda items={[{ nombre: 'Activos', color: C.azul, linea: true }, { nombre: 'Pasivos', color: C.naranja, linea: true }, { nombre: 'Patrimonio neto', color: C.tinta, linea: true }]} />
          <Lineas titulo="Activos, pasivos y patrimonio neto por semana" etiquetas={etiq} series={[
            { nombre: 'Activos', color: C.azul, valores: pat.map((p) => p.activos) },
            { nombre: 'Pasivos', color: C.naranja, valores: pat.map((p) => p.pasivos) },
            { nombre: 'Patrimonio neto', color: C.tinta, valores: pat.map((p) => p.neto), grueso: true },
          ]} />
          <span className="small muted">Toca el gráfico para ver cada semana. Los pasivos incluyen el préstamo y lo que debes en tarjetas.</span>
        </section>

        <FondoEmergencia d={d} />

        {/* Composición */}
        <section className="card">
          <div className="row base"><h2>Qué tienes</h2><span className="sub">{gs(hoyP.activos)} Gs.</span></div>
          <BarrasH items={comp.activos} color={C.azul} />
          <div className="row base sep"><h2>Qué debes</h2><span className="sub">{gs(hoyP.pasivos)} Gs.</span></div>
          <BarrasH items={comp.pasivos} color={C.naranja} />
          <div className="sep col" style={{ gap: 8 }}><span className="small muted b">Activos frente a pasivos</span>
            <BarraPartes partes={[{ nombre: 'Activos', valor: hoyP.activos, color: C.azul }, { nombre: 'Pasivos', valor: hoyP.pasivos, color: C.naranja }]} />
          </div>
        </section>

        {/* Gastos por mes */}
        <section className="card">
          <div className="row base"><h2>Gastos por mes</h2><span className="sub">{mesCorto(mesActual)}: {gs(mens.at(-1)?.gastoTotal ?? 0)}</span></div>
          <Leyenda items={[{ nombre: 'Dentro del tope', color: C.azul }, { nombre: 'Gastos fijos', color: C.naranja }, ...(tope ? [{ nombre: `Tope ${corto(tope)}`, color: C.tinta, linea: true, punteada: true }] : [])]} />
          <Barras titulo="Gastos por mes, dentro del tope y fijos" etiquetas={ms.map(mesCorto)} refY={tope ? { valor: tope, nombre: 'tope' } : undefined} capas={[
            { nombre: 'Dentro del tope', color: C.azul, valores: mens.map((m) => m.variable) },
            { nombre: 'Gastos fijos', color: C.naranja, valores: mens.map((m) => m.fijos) },
          ]} />
          {ms.length < 3 && <span className="small muted">Con cada mes que cargues la curva se vuelve más útil.</span>}
        </section>

        {/* Ritmo del mes */}
        <section className="card">
          <div className="row base"><h2>Ritmo de gasto de {nombreMes(mesActual)}</h2><span className="sub">día {dia}</span></div>
          <Leyenda items={[{ nombre: nombreMes(mesActual), color: C.azul, linea: true }, ...(hayAnt ? [{ nombre: `${nombreMes(mesAnt)} (a esta altura)`, color: C.gris, linea: true }] : []), ...(tope ? [{ nombre: 'Tope', color: C.gris, linea: true, punteada: true }] : [])]} />
          <Lineas titulo="Gasto acumulado del mes día a día" etiquetas={rEste.map((_, i) => String(i + 1))} refY={tope ? { valor: tope, nombre: 'tope' } : undefined} series={[
            ...(hayAnt ? [{ nombre: nombreMes(mesAnt), color: C.gris, valores: rAnt }] : []),
            { nombre: nombreMes(mesActual), color: C.azul, valores: rEste, grueso: true, area: true },
          ]} />
          {hayAnt && <span className="small muted">Llevas {gs(rEste.at(-1) ?? 0)} Gs.; en {nombreMes(mesAnt)} al día {dia} llevabas {gs(rAnt.at(-1) ?? 0)}.</span>}
        </section>

        <MapaCalor d={d} />

        {/* Ingresos, gastos y ahorro */}
        <section className="card">
          <h2>Qué hiciste con tus ingresos</h2>
          {mens.slice().reverse().map((m) => {
            const resto = Math.max(0, m.ingresos - m.gastoTotal - m.ahorro)
            const tasa = m.ingresos ? Math.round((m.ahorro / m.ingresos) * 100) : null
            return (
              <div key={m.mes} className="col" style={{ gap: 6, paddingBottom: 10, borderBottom: '1px solid var(--line2)' }}>
                <div className="row" style={{ fontSize: 13 }}><span className="b">{nombreMes(m.mes)}</span><span className="muted">Ingresos {gs(m.ingresos)}{tasa !== null ? ` · ahorro ${tasa}%` : ''}</span></div>
                <BarraPartes partes={[{ nombre: 'Gastos', valor: m.gastoTotal, color: C.naranja }, { nombre: 'Invertido', valor: m.ahorro, color: C.azul }, { nombre: 'Quedó en cuenta', valor: resto, color: '#C9CED6' }]} />
              </div>
            )
          })}
          <span className="small muted">"Invertido" son las transferencias a fondos y otras inversiones.</span>
        </section>

        {/* Categorías */}
        <section className="card">
          <div className="row base"><h2>Gasto por categoría</h2><span className="sub">{gs(cats.reduce((s, [, v]) => s + v, 0))} Gs.</span></div>
          <div className="chips scroll" role="tablist">{ms.slice().reverse().map((m) => <button key={m} role="tab" aria-selected={m === mesCat} className={`chip ${m === mesCat ? 'on' : ''}`} onClick={() => setMesCat(m)}>{nombreMes(m)}</button>)}</div>
          {cats.length === 0 ? <span className="small muted">Sin gastos en este mes.</span> : <BarrasH color={C.azul} items={cats.map(([k, v]) => {
            const ant = prevCat?.[k] ?? 0
            const extra = prevCat ? (ant ? `${v >= ant ? '+' : '−'}${Math.abs(Math.round(((v - ant) / ant) * 100))}% vs ${nombreMes(ms[iCat - 1])}` : `nuevo vs ${nombreMes(ms[iCat - 1])}`) : undefined
            return { nombre: k, valor: v, extra }
          })} />}
          <span className="small muted">Incluye gastos fijos. Reintegros ya descontados.</span>
        </section>

        {/* Inversiones */}
        {inv.cuentas.length > 0 && <section className="card">
          <div className="row base"><h2>Ahorros e inversiones</h2><span className="sub">{gs(totalInv)} Gs.</span></div>
          <Leyenda items={inv.cuentas.map((c, i) => ({ nombre: c.nombre, color: ORDEN[i % ORDEN.length], linea: true }))} />
          <Lineas titulo="Valor de cada inversión por semana" etiquetas={etiq} series={inv.cuentas.map((c, i) => ({ nombre: c.nombre, color: ORDEN[i % ORDEN.length], valores: inv.valores[i] }))} />
          <div className="col" style={{ gap: 0 }}>
            {fondos(d).map((c) => {
              const r = rendimiento(d, c, finMesAnt, h)
              return (
                <div key={c.id} className="row" style={{ padding: '10px 0', borderTop: '1px solid var(--line2)', fontSize: 13 }}>
                  <div className="col"><span className="b">{c.nombre}</span><span className="small muted">{c.restringida ? 'A plazo' : 'Líquido'}{r.aportes ? ` · aportaste ${gs(r.aportes)} este mes` : ''}</span></div>
                  <div className="col" style={{ alignItems: 'flex-end' }}><span className="b">{gs(r.fin)}</span><span className={`small ${r.ganancia >= 0 ? 'okc' : 'warnc'}`}>{r.ganancia >= 0 ? '+' : '−'}{gs(Math.abs(r.ganancia))} en {nombreMes(mesActual)}</span></div>
                </div>
              )
            })}
          </div>
          <span className="small muted">El rendimiento del mes es el cambio de valor sin contar lo que aportaste. Actualiza los fondos desde Inicio para que sea exacto.</span>
        </section>}
        <ProyeccionPrestamos d={d} />
      </main>
    </>
  )
}
