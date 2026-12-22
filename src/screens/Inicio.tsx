import { netoRecurrente, flujoLibre, hoy, mesDe, patrimonio, resumenMes, estadoPrestamo, sumarMeses, type Datos } from '../logic'
import { Bar, Icon, Top } from '../ui'
import { fechaCorta, fechaLarga, gs, nombreMes } from '../util'
import { TarjetaFondos } from './Fondos'
import { cortes, seriePatrimonio } from '../analisis'
import { Lineas } from '../charts'
import { C } from '../colores'

export default function Inicio({ d, irCierre, avisoRespaldo, configurar, toast, verGraficos }: { d: Datos; irCierre: () => void; avisoRespaldo: string | null; configurar: (v: 'cuentas' | 'presupuestos' | 'recurrentes' | 'deudas') => void; toast: (s: string) => void; verGraficos: () => void }) {
  const h = hoy()
  const mes = mesDe(h)
  const f = flujoLibre(d, h)
  const r = resumenMes(d, mes, h)
  const p = patrimonio(d, h)
  const pct = r.tope ? (r.neto / r.tope) * 100 : 0
  const exceso = r.proyeccion - r.tope
  const limites = Object.entries(d.presupuestos).filter(([k]) => k !== 'total')

  // próximos pagos: recurrentes pendientes + cuota de préstamo + vencimientos de tarjetas con saldo
  const proximos: { nombre: string; detalle: string; fecha: string; monto: number }[] = []
  for (const rec of r.pendientes) {
    const cta = d.cuentas.find((c) => c.id === rec.cuentaId)
    proximos.push({ nombre: rec.nombre, fecha: `${mes}-${String(rec.dia).padStart(2, '0')}`, detalle: `${rec.tipo === 'gasto' ? 'gasto fijo · ' : ''}${cta?.nombre ?? ''}`, monto: netoRecurrente(rec) })
  }
  for (const pr of d.prestamos) {
    const e = estadoPrestamo(d, pr, h)
    if (e.proxima && e.proxima.vencimiento <= sumarMeses(h, 1)) proximos.push({ nombre: `Cuota ${pr.entidad}`, fecha: e.proxima.vencimiento, detalle: 'capital + interés + IVA', monto: e.proxima.capital + e.proxima.interes + e.proxima.iva })
  }
  proximos.sort((a, b) => a.fecha.localeCompare(b.fecha))

  return (
    <>
      <Top title="Hola" sub={fechaLarga(h)} right={<button className="iconbtn" aria-label="Cierre mensual" onClick={irCierre}><Icon.cal /></button>} />
      <main className="page">
        {d.cuentas.length === 0 && (
          <section className="card">
            <h2>Empecemos</h2>
            <span className="small muted" style={{ lineHeight: 1.45 }}>La app está vacía. Tus datos se guardan solo en este teléfono. Cárgalos en este orden:</span>
            <ol className="small" style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7 }}>
              <li>Cuentas, tarjetas e inversiones, con su saldo de hoy</li>
              <li>Préstamos (en Más › Deudas) y compras en cuotas (con el botón +)</li>
              <li>Gastos fijos y presupuesto</li>
            </ol>
            <button className="btn" onClick={() => configurar('cuentas')}>Cargar mis cuentas</button>
          </section>
        )}
        {d.cuentas.length > 0 && !r.tope && (
          <button className="tint-warn" style={{ border: 0, textAlign: 'left' }} onClick={() => configurar('presupuestos')}><Icon.warn /><span>Todavía no definiste tu tope mensual. Tócalo para cargarlo.</span></button>
        )}
        {avisoRespaldo && d.cuentas.length > 0 && <div className="tint-warn"><Icon.warn /><span>{avisoRespaldo}</span></div>}

        <section className="card dark" style={{ gap: 6 }}>
          <span className="sub">Flujo libre hasta el sueldo ({fechaCorta(f.sueldo)})</span>
          <span className="big">{gs(f.libre)} Gs.</span>
          <span className="sub">{f.diasRest} días · unos {gs(Math.max(0, f.porDia))} Gs. por día</span>
          <div className="row small soft" style={{ marginTop: 10, paddingTop: 12, borderTop: '1px solid #343B46', justifyContent: 'flex-start', gap: 16 }}>
            <span>En cuenta <strong style={{ color: '#fff' }}>{gs(f.enCuenta)}</strong></span>
            <span>Pendiente del mes <strong style={{ color: '#fff' }}>{gs(f.pendiente)}</strong></span>
          </div>
        </section>

        <section className="card">
          <div className="row base"><h2>Tope de {nombreMes(mes)}</h2><span className="sub">{gs(r.tope)} Gs.</span></div>
          <div className="row base" style={{ justifyContent: 'flex-start', gap: 6 }}><span className="mid" style={{ fontSize: 26 }}>{gs(r.neto)}</span><span className="sub">gastado · {Math.round(pct)}%</span></div>
          <Bar pct={pct} warn={pct > 100} />
          {r.tope > 0 && exceso > 0
            ? <div className="tint-warn"><Icon.warn /><span>Al ritmo actual cierras en <strong>{gs(r.proyeccion)} Gs.</strong>, {gs(exceso)} por encima del tope.</span></div>
            : <span className="small muted">Proyección de cierre: {gs(r.proyeccion)} Gs. (incluye las cuotas del mes)</span>}
          {(r.fijos > 0 || r.fijosPendientes > 0) && <div className="row small sep"><span className="muted">Gastos fijos (fuera del tope)</span><span><span className="b">{gs(r.fijos)}</span>{r.fijosPendientes > 0 && <span className="muted"> · faltan {gs(r.fijosPendientes)}</span>}</span></div>}
        </section>

        {limites.length > 0 && (
          <section className="card" style={{ gap: 14 }}>
            <div className="row base"><h2>Límites por categoría</h2><span className="small muted">sin contar cuotas</span></div>
            {limites.map(([cat, lim]) => {
              const g = r.porCatSinCuotas[cat] ?? 0
              const pc = lim ? (g / lim) * 100 : 0
              const alerta = pc >= 80
              return (
                <div key={cat} className="col" style={{ gap: 6 }}>
                  <div className="row" style={{ fontSize: 13 }}><span style={{ fontWeight: 500 }}>{cat}</span><span className={alerta ? 'warnc b' : 'muted'}>{gs(g)} / {gs(lim)}</span></div>
                  <Bar pct={pc} warn={alerta} thin />
                </div>
              )
            })}
          </section>
        )}

        <section className="grid2">
          <button className={`card ${p.deudaConInteres === 0 ? 'tint-ok' : ''}`} style={{ gap: 6, textAlign: 'left', font: 'inherit' }} onClick={() => configurar('deudas')}>
            <span className="small b">Deuda con interés</span>
            <span className="mid">{gs(p.deudaConInteres)} Gs.</span>
            <span className="small">{p.deudaConInteres === 0 ? 'Todas las tarjetas al día' : 'Págala primero: cuesta ~18% TAN'}</span>
          </button>
          <div className="card" style={{ gap: 6 }}>
            <span className="small muted b">Cuotas por facturar</span>
            <span className="mid">{gs(p.cuotasPorFacturar)}</span>
            <span className="small muted">Sin interés</span>
          </div>
        </section>

        {d.cuentas.length > 0 && <MiniPatrimonio d={d} ver={verGraficos} />}

        <TarjetaFondos d={d} toast={toast} />

        <section className="card" style={{ gap: 4 }}>
          <h2 style={{ marginBottom: 8 }}>Próximos pagos</h2>
          {proximos.length === 0 && <span className="small muted">No hay pagos pendientes este mes.</span>}
          {proximos.slice(0, 6).map((x, i) => (
            <div key={i} className="row" style={{ padding: '10px 0', borderBottom: i < Math.min(proximos.length, 6) - 1 ? '1px solid var(--line2)' : 0 }}>
              <div className="col"><span style={{ fontSize: 14, fontWeight: 500 }}>{x.nombre}</span><span className="small muted">{fechaCorta(x.fecha)} · {x.detalle}</span></div>
              <span className="amt">{gs(x.monto)}</span>
            </div>
          ))}
        </section>
      </main>
    </>
  )
}

function MiniPatrimonio({ d, ver }: { d: Datos; ver: () => void }) {
  const fechas = cortes(d)
  const serie = seriePatrimonio(d, fechas)
  const ult = serie.at(-1)!, ant = serie.at(-2) ?? ult
  const dif = ult.neto - ant.neto
  return (
    <section className="card" style={{ gap: 8 }}>
      <div className="row base">
        <div className="col"><span className="small muted b">Patrimonio neto</span><span className="mid">{gs(ult.neto)}</span>
          <span className={`small ${dif >= 0 ? 'okc' : 'warnc'}`}>{dif >= 0 ? '▲' : '▼'} {gs(Math.abs(dif))} en la última semana</span></div>
        <button className="btn soft sm" onClick={ver}>Ver gráficos</button>
      </div>
      <Lineas titulo="Patrimonio neto por semana" alto={120} etiquetas={fechas.map(fechaCorta)} series={[{ nombre: 'Patrimonio neto', color: C.azul, valores: serie.map((x) => x.neto), area: true, grueso: true }]} />
    </section>
  )
}
