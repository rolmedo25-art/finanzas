import { useState } from 'react'
import { db } from '../db'
import { actualizarValorFondo, confirmarRecurrente, cuentaCaja, estadoTarjeta, hoy, mesDe, patrimonio, ratios, recurrentesPendientes, resumenMes, saldo, type Datos } from '../logic'
import { Icon, Top } from '../ui'
import { ResumenMes } from './AnalisisExtra'
import { exportarRespaldo, gs, gsM, nombreMes, parseMonto } from '../util'

const PASOS = ['Confirmar sueldo acreditado', 'Conciliar saldos de cuentas', 'Actualizar valor de inversiones', 'Revisar tarjetas y cuotas', 'Confirmar aportes de ahorro', 'Guardar foto del mes y respaldar']

export default function Cierre({ d, onBack, toast }: { d: Datos; onBack: () => void; toast: (s: string) => void }) {
  const h = hoy()
  const mes = mesDe(h)
  const [paso, setPaso] = useState(0)
  const [sueldo, setSueldo] = useState('')
  const [reales, setReales] = useState<Record<string, string>>({})
  const cuentasConc = d.cuentas.filter((c) => c.activa && (c.tipo === 'ahorro' || c.tipo === 'corriente' || c.tipo === 'efectivo'))
  const caja = cuentaCaja(d)
  const fondos = d.cuentas.filter((c) => c.activa && c.tipo === 'inversion' && !c.restringida)
  const [valores, setValores] = useState<Record<string, string>>({})
  const yaSueldo = d.movs.some((m) => m.tipo === 'ingreso' && m.categoria === 'Sueldo' && mesDe(m.fecha) === mes)
  const aportes = recurrentesPendientes(d, mes).filter((r) => r.tipo === 'transferencia')
  const r = resumenMes(d, mes, h)
  const p = patrimonio(d, h)
  const rt = ratios(d, h)

  const siguiente = () => setPaso((x) => Math.min(PASOS.length - 1, x + 1))

  async function guardarSueldo() {
    const v = parseMonto(sueldo)
    if (v > 0) await db.movimientos.add({ fecha: h, tipo: 'ingreso', cuentaId: caja?.id ?? '', monto: v, comercio: 'Sueldo', categoria: 'Sueldo', origen: 'manual', creado: Date.now() })
    siguiente()
  }
  async function conciliar() {
    let n = 0
    for (const c of cuentasConc) {
      const txt = reales[c.id]
      if (!txt) continue
      const dif = parseMonto(txt) - saldo(d, c, h)
      if (dif !== 0) {
        await db.movimientos.add({ fecha: h, tipo: 'ajuste', cuentaId: c.id, monto: dif, comercio: 'Ajuste de conciliación', descripcion: `Cierre ${mes}`, categoria: 'Ajuste', fueraDePresupuesto: true, origen: 'sistema', creado: Date.now() })
        n++
      }
    }
    if (n) toast(`${n} ajuste${n > 1 ? 's' : ''} registrado${n > 1 ? 's' : ''}`)
    siguiente()
  }
  async function guardarFondo() {
    for (const f of fondos) {
      const v = parseMonto(valores[f.id] ?? '')
      if (v > 0) await actualizarValorFondo(f.id, v, h)
    }
    siguiente()
  }
  async function guardarCierre() {
    await db.cierres.put({ mes, fecha: h, patrimonio: p.neto, activos: p.activos, pasivos: p.pasivos, liquidez: p.liquidez, deudaConInteres: p.deudaConInteres, cuotasPorFacturar: p.cuotasPorFacturar, gastoMes: r.neto, ingresoMes: r.ingresos, ahorroMes: rt.ahorro })
    await exportarRespaldo()
    toast(`Cierre de ${nombreMes(mes)} guardado`)
    onBack()
  }

  return (
    <>
      <Top title={`Cierre de ${nombreMes(mes)}`} sub="Último día hábil · día de cobro" onBack={onBack} />
      <main className="page">
        <ol className="steps card" style={{ padding: '14px 16px' }}>
          {PASOS.map((t, i) => (
            <li key={t}>
              <button className={`dot${i < paso ? ' done' : i === paso ? ' on' : ''}`} style={{ cursor: 'pointer' }} aria-label={`Ir al paso ${i + 1}`} onClick={() => setPaso(i)}>{i < paso ? <Icon.check /> : i + 1}</button>
              <span style={{ flex: 1, fontWeight: i === paso ? 600 : 400, color: i > paso ? 'var(--muted)' : undefined }}>{t}</span>
              {i < paso && <span className="small muted">Listo</span>}
              {i === paso && <span className="small" style={{ color: 'var(--accent)' }}>En curso</span>}
            </li>
          ))}
        </ol>

        <section className="card" style={{ gap: 14 }}>
          {paso === 0 && (<>
            <h2>Sueldo de {nombreMes(mes)}</h2>
            {yaSueldo ? <span className="small muted">Ya registraste el sueldo de este mes.</span> : (
              <div className="f"><label htmlFor="sueldo" className="l">Monto acreditado en {caja?.nombre ?? 'tu cuenta principal'}</label>
                <input id="sueldo" className="field" inputMode="numeric" value={sueldo} onChange={(e) => { const v = parseMonto(e.target.value); setSueldo(v ? gs(v) : '') }} /></div>)}
            <button className="btn" onClick={guardarSueldo}>{yaSueldo || !sueldo ? 'Siguiente' : 'Registrar y seguir'}</button>
          </>)}

          {paso === 1 && (<>
            <div className="col" style={{ gap: 4 }}><h2>Saldo real de cada cuenta</h2><span className="small muted">Copia el saldo de la app del banco. Si no coincide, se registra un ajuste visible.</span></div>
            {cuentasConc.map((c) => {
              const calc = saldo(d, c, h)
              const real = reales[c.id]
              const dif = real ? parseMonto(real) - calc : 0
              return (
                <div key={c.id} className="f" style={{ paddingBottom: 12, borderBottom: '1px solid var(--line2)' }}>
                  <div className="row" style={{ fontSize: 14 }}><label htmlFor={`r-${c.id}`} style={{ fontWeight: 500 }}>{c.nombre}</label><span className="small muted">Calculado {gs(calc)}</span></div>
                  <input id={`r-${c.id}`} className="field" inputMode="numeric" placeholder="Saldo real" value={real ?? ''} style={dif ? { borderColor: 'var(--warn)' } : undefined}
                    onChange={(e) => { const v = e.target.value.replace(/[^\d-]/g, ''); setReales({ ...reales, [c.id]: v ? gs(Number(v)) : '' }) }} />
                  {real && dif !== 0 && <span className="small warnc">Diferencia {dif > 0 ? '+' : '−'}{gs(Math.abs(dif))} Gs. Se registrará como ajuste.</span>}
                </div>
              )
            })}
            <button className="btn" onClick={conciliar}>Siguiente: inversiones</button>
          </>)}

          {paso === 2 && (<>
            <h2>Valor de tus inversiones líquidas</h2>
            {fondos.length === 0 && <span className="small muted">No tienes inversiones líquidas cargadas (por ejemplo, un fondo mutuo).</span>}
            {fondos.map((f) => {
              const calc = saldo(d, f, h)
              const v = valores[f.id]
              return (
                <div key={f.id} className="f">
                  <div className="row" style={{ fontSize: 14 }}><label htmlFor={`v-${f.id}`} style={{ fontWeight: 500 }}>{f.nombre}</label><span className="small muted">Calculado {gs(calc)}</span></div>
                  <input id={`v-${f.id}`} className="field" inputMode="numeric" placeholder="Valor que muestra la app del banco" value={v ?? ''} onChange={(e) => { const x = parseMonto(e.target.value); setValores({ ...valores, [f.id]: x ? gs(x) : '' }) }} />
                  {v && <span className="small muted">Rendimiento del período: {gs(parseMonto(v) - calc)} Gs.</span>}
                </div>
              )
            })}
            <button className="btn" onClick={guardarFondo}>Siguiente</button>
          </>)}

          {paso === 3 && (<>
            <h2>Tarjetas y cuotas</h2>
            <span className="small muted">Compara con tus extractos. Si algo no coincide, corrígelo en Movimientos.</span>
            {d.cuentas.filter((c) => c.tipo === 'tarjeta' && c.activa).map((c) => {
              const e = estadoTarjeta(d, c, h)
              if (!e.deuda && !e.cuotasPorFacturar) return null
              return <div key={c.id} className="row" style={{ fontSize: 13 }}><span>{c.nombre}</span><span className="muted">Saldo {gs(e.deuda)} · cuotas {gs(e.cuotasPorFacturar)}</span></div>
            })}
            <button className="btn" onClick={siguiente}>Todo coincide</button>
          </>)}

          {paso === 4 && (<>
            <h2>Aportes de ahorro</h2>
            {aportes.length === 0 && <span className="small muted">Todos los aportes del mes están registrados.</span>}
            {aportes.map((a) => (
              <div key={a.id} className="row">
                <div className="col"><span style={{ fontSize: 14, fontWeight: 500 }}>{a.nombre}</span><span className="small muted">{gs(a.monto)} Gs.</span></div>
                <button className="btn sm" onClick={async () => { await confirmarRecurrente(a, mes, a.monto, d.cuentas); toast('Aporte registrado') }}>Confirmar</button>
              </div>
            ))}
            <button className="btn soft" onClick={siguiente}>Siguiente</button>
          </>)}

          {paso === 5 && (<>
            <h2>Foto de {nombreMes(mes)}</h2>
            <div className="grid2">
              <div className="col"><span className="small muted">Patrimonio neto</span><span className="b" style={{ fontSize: 17 }}>{gsM(p.neto)}</span></div>
              <div className="col"><span className="small muted">Liquidez</span><span className="b" style={{ fontSize: 17 }}>{rt.liquidez.toFixed(1)} meses</span></div>
              <div className="col"><span className="small muted">Gasto neto del mes</span><span className="b" style={{ fontSize: 17 }}>{gs(r.neto)}</span></div>
              <div className="col"><span className="small muted">Tasa de ahorro</span><span className="b" style={{ fontSize: 17 }}>{rt.tasaAhorro === null ? '—' : `${Math.round(rt.tasaAhorro * 100)}%`}</span></div>
            </div>
          </>)}
        </section>
        {paso === 5 && <ResumenMes d={d} mes={mes} />}
        {paso === 5 && <section className="card" style={{ gap: 14 }}>
          <span className="small muted">Al guardar se descarga un respaldo. Guárdalo en Archivos › iCloud Drive.</span>
          <button className="btn full" onClick={guardarCierre}>Guardar cierre y respaldar</button>
        </section>}
      </main>
    </>
  )
}
