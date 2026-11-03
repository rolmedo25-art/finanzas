import { useEffect, useRef, useState } from 'react'
import { db, type Cuenta, type Recurrente, type TipoCuenta } from '../db'
import { NOMBRES_CAT } from '../categorias'
import { confirmarRecurrente, estadoTarjeta, hoy, mesDe, patrimonio, ratios, recurrentesPendientes, saldo, type Datos } from '../logic'
import { Icon, Top } from '../ui'
import { exportarCSV, exportarRecordatorios, exportarRespaldo, gs, gsM, importarHistorial, importarRespaldo, nombreMes, parseMonto } from '../util'

type Vista = 'menu' | 'cuentas' | 'recurrentes' | 'presupuestos' | 'ratios' | 'respaldo'

export default function Mas({ d, toast, inicial = 'menu' }: { d: Datos; toast: (s: string) => void; inicial?: Vista }) {
  const [v, setV] = useState<Vista>(inicial)
  const volver = () => setV('menu')
  if (v === 'cuentas') return <Cuentas d={d} onBack={volver} toast={toast} />
  if (v === 'recurrentes') return <Recurrentes d={d} onBack={volver} toast={toast} />
  if (v === 'presupuestos') return <Presupuestos d={d} onBack={volver} toast={toast} />
  if (v === 'ratios') return <Ratios d={d} onBack={volver} />
  if (v === 'respaldo') return <Respaldo onBack={volver} toast={toast} />
  const p = patrimonio(d)
  const op = (id: Vista, t: string, s: string) => (
    <button className="item" onClick={() => setV(id)}>
      <span className="col" style={{ flex: 1 }}><span style={{ fontSize: 15, fontWeight: 500 }}>{t}</span><span className="small muted">{s}</span></span><Icon.chev />
    </button>
  )
  return (
    <>
      <Top title="Más" />
      <main className="page">
        <section className="card dark" style={{ gap: 6 }}>
          <span className="sub">Patrimonio neto hoy</span>
          <span className="big">{gsM(p.neto)} Gs.</span>
          <span className="sub">Activos {gsM(p.activos)} · Pasivos {gsM(p.pasivos)}</span>
        </section>
        <div className="list">
          {op('cuentas', 'Cuentas e inversiones', 'Saldos iniciales, tarjetas y vencimientos')}
          {op('recurrentes', 'Pagos recurrentes', 'Clubes, suscripciones y aportes')}
          {op('presupuestos', 'Presupuesto', 'Tope mensual y límites por categoría')}
          {op('ratios', 'Ratios', 'Liquidez, endeudamiento, ahorro y solvencia')}
          {op('respaldo', 'Respaldo y datos', 'Respaldo, importación, CSV y recordatorios')}
        </div>
      </main>
    </>
  )
}

function Cuentas({ d, onBack, toast }: { d: Datos; onBack: () => void; toast: (s: string) => void }) {
  const [edit, setEdit] = useState<string | null>(null)
  const [si, setSi] = useState(''); const [fs, setFs] = useState(''); const [vto, setVto] = useState('')
  const grupos: [string, string[]][] = [['Cuentas', ['ahorro', 'corriente', 'efectivo']], ['Tarjetas', ['tarjeta']], ['Inversiones y ahorro', ['inversion']]]
  return (
    <>
      <Top title="Cuentas" onBack={onBack} />
      <main className="page">
        <span className="small muted" style={{ padding: '0 4px' }}>El saldo inicial es el saldo real a la fecha indicada. Desde ahí, la app calcula el saldo con tus movimientos.</span>
        <NuevaCuenta d={d} toast={toast} />
        {grupos.map(([t, tipos]) => (
          <section key={t} className="col" style={{ gap: 8 }}>
            <h2 className="section-t">{t}</h2>
            <div className="list">
              {d.cuentas.filter((c) => tipos.includes(c.tipo)).map((c) => {
                const s = c.tipo === 'tarjeta' ? -estadoTarjeta(d, c).deuda : saldo(d, c)
                return (
                  <div key={c.id} style={{ borderBottom: '1px solid var(--line2)' }}>
                    <button className="item" style={{ borderBottom: 0 }} onClick={() => { setEdit(edit === c.id ? null : c.id); setSi(gs(Math.abs(c.saldoInicial))); setFs(c.fechaSaldoInicial); setVto(String(c.diaVencimiento ?? '')) }}>
                      <span className="col" style={{ flex: 1 }}><span style={{ fontSize: 14, fontWeight: 500, opacity: c.activa ? 1 : .5 }}>{c.nombre}</span><span className="small muted">{c.cajaPrincipal ? 'Principal · ' : c.principal ? 'Tarjeta principal · ' : ''}{c.restringida ? 'Restringida · ' : c.liquida ? 'Líquida · ' : ''}{c.tipo === 'tarjeta' ? (c.diaVencimiento ? `vence el ${c.diaVencimiento}` : 'sin vencimiento') : c.banco}</span></span>
                      <span className="amt">{gs(s)}</span>
                    </button>
                    {edit === c.id && (
                      <div className="col" style={{ gap: 10, paddingBottom: 14 }}>
                        <div className="grid2">
                          <div className="f"><label className="l" htmlFor={`si-${c.id}`}>{c.tipo === 'tarjeta' ? 'Deuda inicial' : 'Saldo inicial'}</label><input id={`si-${c.id}`} className="field" inputMode="numeric" value={si} onChange={(e) => { const x = parseMonto(e.target.value); setSi(x ? gs(x) : '') }} /></div>
                          <div className="f"><label className="l" htmlFor={`fs-${c.id}`}>A la fecha</label><input id={`fs-${c.id}`} className="field" type="date" value={fs} onChange={(e) => setFs(e.target.value)} /></div>
                        </div>
                        {c.tipo !== 'tarjeta' && c.tipo !== 'inversion' && !c.cajaPrincipal && <button className="btn soft sm" onClick={async () => { await db.transaction('rw', db.cuentas, async () => { for (const x of d.cuentas) await db.cuentas.update(x.id, { cajaPrincipal: x.id === c.id }) }); toast(`${c.nombre} es ahora tu cuenta principal`); setEdit(null) }}>Usar como cuenta principal</button>}
                        {c.tipo === 'tarjeta' && !c.principal && <button className="btn soft sm" onClick={async () => { await db.transaction('rw', db.cuentas, async () => { for (const x of d.cuentas.filter((y) => y.tipo === 'tarjeta')) await db.cuentas.update(x.id, { principal: x.id === c.id }) }); toast(`${c.nombre} es ahora tu tarjeta principal`); setEdit(null) }}>Usar como tarjeta principal</button>}
                        {c.tipo === 'tarjeta' && <div className="f"><label className="l" htmlFor={`vt-${c.id}`}>Día de vencimiento</label><input id={`vt-${c.id}`} className="field" inputMode="numeric" value={vto} onChange={(e) => setVto(e.target.value.replace(/\D/g, ''))} /></div>}
                        <div className="grid2">
                          <button className="btn sm" onClick={async () => {
                            const x = parseMonto(si)
                            await db.cuentas.update(c.id, { saldoInicial: c.tipo === 'tarjeta' ? -x : x, fechaSaldoInicial: fs || hoy(), diaVencimiento: vto ? Math.min(31, Number(vto)) : c.diaVencimiento })
                            toast('Cuenta actualizada'); setEdit(null)
                          }}>Guardar</button>
                          <button className="btn soft sm" onClick={async () => { await db.cuentas.update(c.id, { activa: !c.activa }); setEdit(null) }}>{c.activa ? 'Desactivar' : 'Activar'}</button>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </section>
        ))}
      </main>
    </>
  )
}

function Recurrentes({ d, onBack, toast }: { d: Datos; onBack: () => void; toast: (s: string) => void }) {
  const mes = mesDe(hoy())
  const pend = new Set(recurrentesPendientes(d, mes).map((r) => r.id))
  const [montos, setMontos] = useState<Record<string, string>>({})
  return (
    <>
      <Top title="Recurrentes" onBack={onBack} />
      <main className="page">
        <span className="small muted" style={{ padding: '0 4px' }}>Se cuentan como pendientes cada mes hasta que los confirmes. Corrige el monto antes de confirmar si cambió.</span>
        <NuevoRecurrente d={d} toast={toast} />
        {d.recurrentes.length === 0 && <div className="empty">Todavía no cargaste pagos recurrentes.</div>}
        {d.recurrentes.length > 0 && <div className="list">
          {d.recurrentes.map((r) => {
            const cta = d.cuentas.find((c) => c.id === r.cuentaId)?.nombre
            return (
              <div key={r.id} className="col" style={{ padding: '12px 0', borderBottom: '1px solid var(--line2)', gap: 8 }}>
                <div className="row">
                  <div className="col"><span style={{ fontSize: 14, fontWeight: 500, opacity: r.activo ? 1 : .5 }}>{r.nombre}</span><span className="small muted">Día {r.dia} · {cta}{r.tipo === 'transferencia' ? ' · aporte' : ''}</span></div>
                  {!r.activo ? <span className="small muted">Inactivo</span> : pend.has(r.id) ? <span className="badge" style={{ background: 'var(--warn-tint)', color: 'var(--warn-ink)' }}>Pendiente</span> : <span className="badge" style={{ background: 'var(--ok-tint)', color: 'var(--ok-ink)' }}>Hecho</span>}
                </div>
                <div className="row" style={{ gap: 8 }}>
                  <input aria-label={`Monto de ${r.nombre}`} className="field" style={{ height: 40, flex: 1 }} inputMode="numeric" value={montos[r.id] ?? gs(r.monto)} onChange={(e) => { const x = parseMonto(e.target.value); setMontos({ ...montos, [r.id]: x ? gs(x) : '' }) }} />
                  <button className="btn soft sm" onClick={async () => { await db.recurrentes.update(r.id, { monto: parseMonto(montos[r.id] ?? String(r.monto)), activo: !r.activo ? true : r.activo }); toast('Recurrente actualizado') }}>Guardar</button>
                  {r.activo && pend.has(r.id) && <button className="btn sm" onClick={async () => { await confirmarRecurrente(r, mes, parseMonto(montos[r.id] ?? String(r.monto))); toast(`${r.nombre} confirmado`) }}>Confirmar</button>}
                </div>
                {r.activo && <button className="small" style={{ alignSelf: 'flex-start', background: 'none', border: 0, color: 'var(--muted)', padding: 0 }} onClick={() => db.recurrentes.update(r.id, { activo: false })}>Desactivar</button>}
              </div>
            )
          })}
        </div>}
      </main>
    </>
  )
}

function Presupuestos({ d, onBack, toast }: { d: Datos; onBack: () => void; toast: (s: string) => void }) {
  const [vals, setVals] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(d.presupuestos).map(([k, x]) => [k, gs(x)])))
  const campo = (k: string, t: string) => (
    <div key={k} className="row" style={{ padding: '8px 0', borderBottom: '1px solid var(--line2)' }}>
      <label htmlFor={`p-${k}`} style={{ fontSize: 14, flex: 1 }}>{t}</label>
      <input id={`p-${k}`} className="field" style={{ height: 40, width: 140, textAlign: 'right' }} inputMode="numeric" placeholder="Sin límite" value={vals[k] ?? ''} onChange={(e) => { const x = parseMonto(e.target.value); setVals({ ...vals, [k]: x ? gs(x) : '' }) }} />
    </div>
  )
  return (
    <>
      <Top title="Presupuesto" onBack={onBack} />
      <main className="page">
        <section className="card" style={{ gap: 4 }}>
          {campo('total', 'Tope total mensual')}
          <span className="small muted" style={{ padding: '8px 0' }}>Límites opcionales por categoría. Vacío = sin límite.</span>
          {NOMBRES_CAT.filter((c) => c !== 'Por clasificar').map((c) => campo(c, c))}
        </section>
        <button className="btn full" onClick={async () => {
          await db.transaction('rw', db.presupuestos, async () => {
            await db.presupuestos.clear()
            await db.presupuestos.bulkAdd(Object.entries(vals).filter(([, x]) => parseMonto(x) > 0).map(([id, x]) => ({ id, monto: parseMonto(x) })))
          })
          toast('Presupuesto guardado'); onBack()
        }}>Guardar presupuesto</button>
      </main>
    </>
  )
}

const FICHAS = [
  { k: 'liquidez', t: 'Liquidez', mide: 'Cuántos meses aguantas sin ingresos.', f: 'Cuentas líquidas ÷ (gasto promedio de 6 meses + cuotas de préstamos)', ideal: '6 meses o más (mínimo 3)' },
  { k: 'endeudamiento', t: 'Endeudamiento', mide: 'Qué parte del ingreso se va en deudas.', f: '(Cuotas de préstamos + cuotas sin interés del mes) ÷ ingreso del mes', ideal: 'Menos de 30% (mejor menos de 20%)' },
  { k: 'tasaAhorro', t: 'Tasa de ahorro', mide: 'Qué parte del ingreso ahorras de verdad.', f: 'Transferencias del mes a ahorro e inversión ÷ ingreso del mes', ideal: '10% o más (mejor 20%)' },
  { k: 'solvencia', t: 'Solvencia', mide: 'Qué parte de tus activos es realmente tuya.', f: 'Patrimonio neto ÷ activos totales', ideal: 'Más de 50%' },
  { k: 'cobertura', t: 'Cobertura', mide: 'Si tus activos alcanzan para pagar tus deudas.', f: 'Activos totales ÷ pasivos totales', ideal: 'Más de 100%' },
] as const

function Ratios({ d, onBack }: { d: Datos; onBack: () => void }) {
  const r = ratios(d)
  const [abierta, setAbierta] = useState<string | null>(null)
  const valor = (k: string) => {
    const x = r[k as keyof typeof r] as number | null
    if (x === null) return 'Falta el sueldo'
    if (k === 'liquidez') return `${x.toFixed(1)} meses`
    return `${Math.round(x * 100)}%`
  }
  return (
    <>
      <Top title="Ratios" onBack={onBack} />
      <main className="page">
        <div className="list">
          {FICHAS.map((f) => (
            <div key={f.k} style={{ borderBottom: '1px solid var(--line2)' }}>
              <button className="item" style={{ borderBottom: 0 }} onClick={() => setAbierta(abierta === f.k ? null : f.k)}>
                <span className="col" style={{ flex: 1 }}><span style={{ fontSize: 15, fontWeight: 500 }}>{f.t}</span><span className="small muted">Ideal: {f.ideal}</span></span>
                <span className="amt">{valor(f.k)}</span>
              </button>
              {abierta === f.k && <div className="col small" style={{ gap: 6, paddingBottom: 14, lineHeight: 1.45 }}><span><b>Qué mide:</b> {f.mide}</span><span><b>Fórmula:</b> {f.f}</span><span className="muted">Gasto promedio usado: {gs(r.promedioGasto)} Gs. Ingreso usado: {r.ingreso ? `${gs(r.ingreso)} Gs.` : 'sin registrar'}.</span></div>}
            </div>
          ))}
        </div>
        <span className="small muted" style={{ padding: '0 4px' }}>La amortización de préstamos no cuenta como ahorro: es un pago de deuda y se ve en Deudas.</span>
      </main>
    </>
  )
}

function Respaldo({ onBack, toast }: { onBack: () => void; toast: (s: string) => void }) {
  const resp = useRef<HTMLInputElement>(null)
  const hist = useRef<HTMLInputElement>(null)
  const [persistente, setPersistente] = useState<boolean | null>(null)
  const [cierres, setCierres] = useState<{ mes: string; patrimonio: number }[]>([])
  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersistente).catch(() => setPersistente(null))
    db.cierres.toArray().then(setCierres)
  }, [])
  const leer = (f: File) => new Promise<string>((ok, err) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = err; r.readAsText(f) })
  return (
    <>
      <Top title="Respaldo y datos" onBack={onBack} />
      <main className="page">
        <section className="card">
          <h2>Respaldo</h2>
          <span className="small muted">Tus datos viven solo en este iPhone. Guarda el respaldo en Archivos › iCloud Drive al menos una vez por semana.</span>
          <span className="small">{persistente ? 'Almacenamiento persistente activado.' : 'Safari aún no garantiza el almacenamiento: instala la app en la pantalla de inicio y respalda seguido.'}</span>
          <button className="btn" onClick={() => exportarRespaldo().then(() => toast('Respaldo listo'))}>Crear respaldo ahora</button>
          <button className="btn soft" onClick={() => resp.current?.click()}>Restaurar desde un respaldo</button>
          <input ref={resp} type="file" accept="application/json,.json" hidden onChange={async (e) => {
            const f = e.target.files?.[0]; if (!f) return
            try { await importarRespaldo(await leer(f)); toast('Datos restaurados') } catch (er) { toast((er as Error).message) }
          }} />
        </section>
        <section className="card">
          <h2>Historial y exportación</h2>
          <button className="btn soft" onClick={() => hist.current?.click()}>Importar historial (archivo de migración)</button>
          <input ref={hist} type="file" accept="application/json,.json" hidden onChange={async (e) => {
            const f = e.target.files?.[0]; if (!f) return
            try { const n = await importarHistorial(await leer(f)); toast(`${n} movimientos importados`) } catch (er) { toast((er as Error).message) }
          }} />
          <button className="btn soft" onClick={() => exportarCSV()}>Exportar movimientos a Excel (CSV)</button>
        </section>
        <section className="card">
          <h2>Recordatorios</h2>
          <span className="small muted">Descarga un archivo de calendario con el cierre mensual (último día hábil), las cuotas de tus préstamos y los vencimientos de tus tarjetas. Ábrelo y elige "Agregar todo".</span>
          <button className="btn soft" onClick={() => exportarRecordatorios()}>Agregar recordatorios al Calendario</button>
        </section>
        {cierres.length > 0 && (
          <section className="card" style={{ gap: 6 }}>
            <h2>Cierres guardados</h2>
            {cierres.map((c) => <div key={c.mes} className="row small"><span style={{ textTransform: 'capitalize' }}>{nombreMes(c.mes)} {c.mes.slice(0, 4)}</span><span className="b">{gsM(c.patrimonio)}</span></div>)}
          </section>
        )}
      </main>
    </>
  )
}

const TIPOS: { v: TipoCuenta; t: string }[] = [
  { v: 'ahorro', t: 'Caja de ahorro' }, { v: 'corriente', t: 'Cuenta corriente' }, { v: 'efectivo', t: 'Efectivo' },
  { v: 'tarjeta', t: 'Tarjeta de crédito' }, { v: 'inversion', t: 'Inversión o ahorro' },
]

function NuevaCuenta({ d, toast }: { d: Datos; toast: (s: string) => void }) {
  const [abierto, setAbierto] = useState(d.cuentas.length === 0)
  const [nombre, setNombre] = useState(''); const [banco, setBanco] = useState('')
  const [tipo, setTipo] = useState<TipoCuenta>('ahorro')
  const [saldoTxt, setSaldoTxt] = useState(''); const [fecha, setFecha] = useState(hoy())
  const [vto, setVto] = useState(''); const [restr, setRestr] = useState(false); const [diaria, setDiaria] = useState(true)
  if (!abierto) return <button className="btn ghost" onClick={() => setAbierto(true)}>+ Agregar cuenta, tarjeta o inversión</button>
  const esT = tipo === 'tarjeta', esI = tipo === 'inversion'
  async function guardar() {
    const x = parseMonto(saldoTxt)
    const yaPrincipal = d.cuentas.some((c) => c.cajaPrincipal)
    const yaTarjeta = d.cuentas.some((c) => c.principal)
    const c: Cuenta = {
      id: `${tipo}-${Date.now().toString(36)}`, nombre: nombre.trim(), banco: banco.trim(), tipo, moneda: 'PYG',
      liquida: (tipo === 'ahorro' && diaria) || (esI && !restr), operativa: !esT && !esI && diaria, restringida: esI && restr,
      cajaPrincipal: tipo === 'ahorro' && diaria && !yaPrincipal, principal: esT && !yaTarjeta,
      saldoInicial: esT ? -x : x, fechaSaldoInicial: fecha || hoy(), activa: true, orden: d.cuentas.length + 1,
      diaVencimiento: esT && vto ? Math.min(31, Number(vto)) : undefined, tan: esT ? 18 : undefined,
    }
    await db.cuentas.add(c)
    toast(`${c.nombre} agregada`)
    setNombre(''); setBanco(''); setSaldoTxt(''); setVto(''); setRestr(false)
  }
  return (
    <section className="card">
      <div className="row"><h2>Nueva cuenta</h2>{d.cuentas.length > 0 && <button className="iconbtn plain" aria-label="Cerrar" onClick={() => setAbierto(false)}><Icon.close /></button>}</div>
      <div className="f"><label className="l" htmlFor="nc-tipo">Tipo</label>
        <select id="nc-tipo" className="field" value={tipo} onChange={(e) => setTipo(e.target.value as TipoCuenta)}>{TIPOS.map((t) => <option key={t.v} value={t.v}>{t.t}</option>)}</select></div>
      <div className="grid2">
        <div className="f"><label className="l" htmlFor="nc-nombre">Nombre</label><input id="nc-nombre" className="field" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder={esT ? 'Ej. Visa Platinum' : esI ? 'Ej. Fondo mutuo' : 'Ej. Caja de ahorro'} /></div>
        <div className="f"><label className="l" htmlFor="nc-banco">Banco o entidad</label><input id="nc-banco" className="field" value={banco} onChange={(e) => setBanco(e.target.value)} /></div>
      </div>
      <div className="grid2">
        <div className="f"><label className="l" htmlFor="nc-saldo">{esT ? 'Deuda de hoy' : esI ? 'Valor de hoy' : 'Saldo de hoy'}</label><input id="nc-saldo" className="field" inputMode="numeric" value={saldoTxt} onChange={(e) => { const x = parseMonto(e.target.value); setSaldoTxt(x ? gs(x) : '') }} placeholder="0" /></div>
        <div className="f"><label className="l" htmlFor="nc-fecha">A la fecha</label><input id="nc-fecha" type="date" className="field" value={fecha} onChange={(e) => setFecha(e.target.value)} /></div>
      </div>
      {esT && <div className="f"><label className="l" htmlFor="nc-vto">Día de vencimiento</label><input id="nc-vto" className="field" inputMode="numeric" value={vto} onChange={(e) => setVto(e.target.value.replace(/\D/g, ''))} placeholder="Ej. 3" /></div>}
      {esT && <span className="small muted">Las compras en cuotas que ya venías pagando se cargan aparte, con el botón + y la opción "En cuotas".</span>}
      {!esT && !esI && <div className="toggle"><label htmlFor="nc-diaria" className="b" style={{ fontSize: 14 }}>La uso en el día a día</label><input id="nc-diaria" type="checkbox" checked={diaria} onChange={(e) => setDiaria(e.target.checked)} /></div>}
      {esI && <div className="toggle"><div className="col"><label htmlFor="nc-restr" className="b" style={{ fontSize: 14 }}>Es restringida</label><span className="small muted">No se puede rescatar al instante (bonos, ahorro programado, cooperativas)</span></div><input id="nc-restr" type="checkbox" checked={restr} onChange={(e) => setRestr(e.target.checked)} /></div>}
      <button className="btn" disabled={!nombre.trim()} onClick={guardar}>Agregar</button>
    </section>
  )
}

function NuevoRecurrente({ d, toast }: { d: Datos; toast: (s: string) => void }) {
  const [abierto, setAbierto] = useState(false)
  const [nombre, setNombre] = useState(''); const [monto, setMonto] = useState(''); const [dia, setDia] = useState('')
  const [tipo, setTipo] = useState<'gasto' | 'transferencia'>('gasto')
  const [cuentaId, setCuentaId] = useState(d.cuentas.find((c) => c.cajaPrincipal)?.id ?? d.cuentas[0]?.id ?? '')
  const [destino, setDestino] = useState(d.cuentas.find((c) => c.tipo === 'inversion')?.id ?? '')
  const [cat, setCat] = useState('Membresías y suscripciones')
  if (!abierto) return <button className="btn ghost" onClick={() => setAbierto(true)}>+ Agregar pago recurrente</button>
  if (!d.cuentas.length) return <div className="empty">Primero carga tus cuentas.</div>
  async function guardar() {
    const r: Recurrente = {
      id: `rec-${Date.now().toString(36)}`, nombre: nombre.trim(), monto: parseMonto(monto), dia: Math.min(31, Math.max(1, Number(dia) || 1)),
      cuentaId, tipo, cuentaDestinoId: tipo === 'transferencia' ? destino : undefined, categoria: tipo === 'transferencia' ? 'Ahorro' : cat, activo: true,
    }
    await db.recurrentes.add(r)
    toast(`${r.nombre} agregado`); setNombre(''); setMonto(''); setDia('')
  }
  return (
    <section className="card">
      <div className="row"><h2>Nuevo recurrente</h2><button className="iconbtn plain" aria-label="Cerrar" onClick={() => setAbierto(false)}><Icon.close /></button></div>
      <div className="seg" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
        <button className={tipo === 'gasto' ? 'on' : ''} onClick={() => setTipo('gasto')}>Pago</button>
        <button className={tipo === 'transferencia' ? 'on' : ''} onClick={() => setTipo('transferencia')}>Aporte de ahorro</button>
      </div>
      <div className="f"><label className="l" htmlFor="nr-nombre">Nombre</label><input id="nr-nombre" className="field" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder={tipo === 'gasto' ? 'Ej. Cuota del club' : 'Ej. Aporte fondo mutuo'} /></div>
      <div className="grid2">
        <div className="f"><label className="l" htmlFor="nr-monto">Monto</label><input id="nr-monto" className="field" inputMode="numeric" value={monto} onChange={(e) => { const x = parseMonto(e.target.value); setMonto(x ? gs(x) : '') }} /></div>
        <div className="f"><label className="l" htmlFor="nr-dia">Día del mes</label><input id="nr-dia" className="field" inputMode="numeric" value={dia} onChange={(e) => setDia(e.target.value.replace(/\D/g, ''))} /></div>
      </div>
      <div className="f"><label className="l" htmlFor="nr-cta">{tipo === 'gasto' ? 'Se paga con' : 'Sale de'}</label>
        <select id="nr-cta" className="field" value={cuentaId} onChange={(e) => setCuentaId(e.target.value)}>{d.cuentas.filter((c) => c.activa && c.tipo !== 'inversion').map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select></div>
      {tipo === 'gasto'
        ? <div className="f"><label className="l" htmlFor="nr-cat">Categoría</label><select id="nr-cat" className="field" value={cat} onChange={(e) => setCat(e.target.value)}>{NOMBRES_CAT.map((c) => <option key={c}>{c}</option>)}</select></div>
        : <div className="f"><label className="l" htmlFor="nr-dest">Va a</label><select id="nr-dest" className="field" value={destino} onChange={(e) => setDestino(e.target.value)}>{d.cuentas.filter((c) => c.activa && c.tipo === 'inversion').map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select></div>}
      <button className="btn" disabled={!nombre.trim() || !parseMonto(monto) || (tipo === 'transferencia' && !destino)} onClick={guardar}>Agregar</button>
    </section>
  )
}
