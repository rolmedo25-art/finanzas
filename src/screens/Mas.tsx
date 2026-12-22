import { useEffect, useRef, useState } from 'react'
import { db, type Cuenta, type Recurrente, type TipoCuenta } from '../db'
import { NOMBRES_CAT } from '../categorias'
import { netoRecurrente, confirmarRecurrente, estadoTarjeta, hoy, mesDe, patrimonio, ratios, recurrentesPendientes, saldo, type Datos } from '../logic'
import { Icon, NombreCuenta, Top } from '../ui'
import { nombreCuenta } from '../cuentas'
import { exportarCSV, exportarRecordatorios, exportarRespaldo, gs, gsM, importarHistorial, importarRespaldo, nombreMes, parseMonto } from '../util'
import { ActualizarFondo } from './Fondos'
import Deudas from './Deudas'
import { VERSION, buscarActualizacion } from '../actualizar'

type Vista = 'menu' | 'cuentas' | 'recurrentes' | 'presupuestos' | 'ratios' | 'respaldo' | 'deudas'

export default function Mas({ d, toast, inicial = 'menu' }: { d: Datos; toast: (s: string) => void; inicial?: Vista }) {
  const [v, setV] = useState<Vista>(inicial)
  const volver = () => setV('menu')
  if (v === 'deudas') return <Deudas d={d} toast={toast} onBack={volver} />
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
          {op('deudas', 'Deudas', 'Tarjetas, cuotas y préstamos')}
          {op('cuentas', 'Cuentas e inversiones', 'Saldos iniciales, tarjetas y vencimientos')}
          {op('recurrentes', 'Gastos fijos', 'Préstamos, clubes y aportes: fuera del presupuesto')}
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
  const grupos: [string, string[]][] = [['Cuentas', ['ahorro', 'corriente', 'efectivo']], ['Tarjetas', ['tarjeta']], ['Inversiones y ahorro', ['inversion']]]
  return (
    <>
      <Top title="Cuentas" onBack={onBack} />
      <main className="page">
        <span className="small muted" style={{ padding: '0 4px' }}>Toca una cuenta para modificarla o eliminarla. El saldo inicial es el saldo real a la fecha indicada; desde ahí la app calcula el saldo con tus movimientos.</span>
        <NuevaCuenta d={d} toast={toast} />
        {grupos.map(([t, tipos]) => {
          const lista = d.cuentas.filter((c) => tipos.includes(c.tipo))
          if (!lista.length) return null
          return (
            <section key={t} className="col" style={{ gap: 8 }}>
              <h2 className="section-t">{t}</h2>
              <div className="list">
                {lista.map((c) => {
                  const s = c.tipo === 'tarjeta' ? -estadoTarjeta(d, c).deuda : saldo(d, c)
                  const abierta = edit === c.id
                  return (
                    <div key={c.id} style={{ borderBottom: '1px solid var(--line2)' }}>
                      <button className="item" style={{ borderBottom: 0 }} aria-expanded={abierta} onClick={() => setEdit(abierta ? null : c.id)}>
                        <span className="col" style={{ flex: 1 }}><span style={{ fontSize: 14, fontWeight: 500, opacity: c.activa ? 1 : .5 }}><NombreCuenta c={c} />{c.activa ? '' : ' (inactiva)'}</span><span className="small muted">{[c.cajaPrincipal ? 'Principal' : c.principal ? 'Tarjeta principal' : '', c.restringida ? 'Restringida' : c.liquida ? 'Líquida' : '', c.tipo === 'tarjeta' ? (c.diaVencimiento ? `vence el ${c.diaVencimiento}` : 'sin vencimiento') : c.banco].filter(Boolean).join(' · ')}</span></span>
                        <span className="amt">{gs(s)}</span>
                        <span style={{ display: 'flex', transform: abierta ? 'rotate(90deg)' : undefined }}><Icon.chev /></span>
                      </button>
                      {abierta && <EditarCuenta key={c.id} d={d} c={c} toast={toast} cerrar={() => setEdit(null)} />}
                    </div>
                  )
                })}
              </div>
            </section>
          )
        })}
      </main>
    </>
  )
}

function EditarCuenta({ d, c, toast, cerrar }: { d: Datos; c: Cuenta; toast: (s: string) => void; cerrar: () => void }) {
  const [nombre, setNombre] = useState(c.nombre); const [banco, setBanco] = useState(c.banco)
  const [si, setSi] = useState(gs(Math.abs(c.saldoInicial))); const [fs, setFs] = useState(c.fechaSaldoInicial)
  const [vto, setVto] = useState(String(c.diaVencimiento ?? ''))
  const [diaria, setDiaria] = useState(c.operativa); const [restr, setRestr] = useState(c.restringida)
  const [confirmar, setConfirmar] = useState(false)
  const esT = c.tipo === 'tarjeta', esI = c.tipo === 'inversion'
  const movs = d.movs.filter((m) => m.cuentaId === c.id || m.cuentaDestinoId === c.id)
  const recs = d.recurrentes.filter((r) => r.cuentaId === c.id || r.cuentaDestinoId === c.id)

  async function guardar() {
    const x = parseMonto(si)
    await db.cuentas.update(c.id, {
      nombre: nombre.trim() || c.nombre, banco: banco.trim(), saldoInicial: esT ? -x : x, fechaSaldoInicial: fs || hoy(),
      diaVencimiento: esT ? (vto ? Math.min(31, Number(vto)) : undefined) : c.diaVencimiento,
      operativa: !esT && !esI ? diaria : c.operativa,
      liquida: c.tipo === 'ahorro' ? diaria : esI ? !restr : c.liquida,
      restringida: esI ? restr : c.restringida,
    })
    toast('Cuenta actualizada'); cerrar()
  }
  async function eliminar() {
    if (!confirmar) { setConfirmar(true); return }
    await db.transaction('rw', [db.cuentas, db.movimientos, db.comprasCuotas, db.recurrentes, db.valoraciones], async () => {
      await db.movimientos.bulkDelete(movs.map((m) => m.id!))
      await db.comprasCuotas.where('tarjetaId').equals(c.id).delete()
      await db.recurrentes.bulkDelete(recs.map((r) => r.id))
      await db.valoraciones.where('cuentaId').equals(c.id).delete()
      await db.cuentas.delete(c.id)
    })
    toast(`${c.nombre} eliminada`); cerrar()
  }
  const hacerPrincipal = async () => {
    await db.transaction('rw', db.cuentas, async () => {
      for (const x of d.cuentas) {
        if (esT && x.tipo === 'tarjeta') await db.cuentas.update(x.id, { principal: x.id === c.id })
        if (!esT) await db.cuentas.update(x.id, { cajaPrincipal: x.id === c.id })
      }
    })
    toast(`${c.nombre} es ahora tu ${esT ? 'tarjeta' : 'cuenta'} principal`); cerrar()
  }

  return (
    <div className="col" style={{ gap: 10, paddingBottom: 14 }}>
      {esI && !c.restringida && <div className="col" style={{ gap: 8, paddingBottom: 12, borderBottom: '1px solid var(--line2)' }}>
        <span className="b" style={{ fontSize: 14 }}>Actualizar valor del fondo</span>
        <ActualizarFondo d={d} c={c} toast={toast} listo={cerrar} />
      </div>}
      <div className="grid2">
        <div className="f"><label className="l" htmlFor={`en-${c.id}`}>Nombre</label><input id={`en-${c.id}`} className="field" value={nombre} onChange={(e) => setNombre(e.target.value)} /></div>
        <div className="f"><label className="l" htmlFor={`eb-${c.id}`}>Banco o entidad</label><input id={`eb-${c.id}`} className="field" value={banco} onChange={(e) => setBanco(e.target.value)} /></div>
        <div className="f"><label className="l" htmlFor={`si-${c.id}`}>{esT ? 'Deuda inicial' : 'Saldo inicial'}</label><input id={`si-${c.id}`} className="field" inputMode="numeric" value={si} onChange={(e) => { const x = parseMonto(e.target.value); setSi(x ? gs(x) : '') }} /></div>
        <div className="f"><label className="l" htmlFor={`fs-${c.id}`}>A la fecha</label><input id={`fs-${c.id}`} className="field" type="date" value={fs} onChange={(e) => setFs(e.target.value)} /></div>
      </div>
      {esT && <div className="f"><label className="l" htmlFor={`vt-${c.id}`}>Día de vencimiento</label><input id={`vt-${c.id}`} className="field" inputMode="numeric" value={vto} onChange={(e) => setVto(e.target.value.replace(/\D/g, ''))} /></div>}
      {!esT && !esI && <div className="toggle"><label htmlFor={`ed-${c.id}`} className="b" style={{ fontSize: 14 }}>La uso en el día a día</label><input id={`ed-${c.id}`} type="checkbox" checked={diaria} onChange={(e) => setDiaria(e.target.checked)} /></div>}
      {esI && <div className="toggle"><label htmlFor={`er-${c.id}`} className="b" style={{ fontSize: 14 }}>Es restringida</label><input id={`er-${c.id}`} type="checkbox" checked={restr} onChange={(e) => setRestr(e.target.checked)} /></div>}
      <button className="btn sm" onClick={guardar}>Guardar cambios</button>
      {!esI && !(esT ? c.principal : c.cajaPrincipal) && <button className="btn soft sm" onClick={hacerPrincipal}>Usar como {esT ? 'tarjeta' : 'cuenta'} principal</button>}
      <div className="grid2">
        <button className="btn soft sm" onClick={async () => { await db.cuentas.update(c.id, { activa: !c.activa }); toast(c.activa ? 'Cuenta desactivada' : 'Cuenta activada'); cerrar() }}>{c.activa ? 'Desactivar' : 'Activar'}</button>
        <button className="btn soft sm" style={{ color: 'var(--warn-ink)', background: confirmar ? 'var(--warn-tint)' : undefined }} onClick={eliminar}>{confirmar ? 'Confirmar' : 'Eliminar'}</button>
      </div>
      {confirmar && <span className="small warnc" style={{ lineHeight: 1.4 }}>
        {movs.length || recs.length
          ? `Se eliminarán también ${movs.length} movimiento${movs.length === 1 ? '' : 's'}${recs.length ? ` y ${recs.length} recurrente${recs.length === 1 ? '' : 's'}` : ''} de esta cuenta. Si solo ya no la usas, mejor desactívala.`
          : 'Toca Confirmar para eliminarla. No se puede deshacer.'}
      </span>}
    </div>
  )
}

function Recurrentes({ d, onBack, toast }: { d: Datos; onBack: () => void; toast: (s: string) => void }) {
  const mes = mesDe(hoy())
  const pend = new Set(recurrentesPendientes(d, mes).map((r) => r.id))
  const [montos, setMontos] = useState<Record<string, string>>({})
  const [editR, setEditR] = useState<string | null>(null)
  const [borrarR, setBorrarR] = useState<string | null>(null)
  const [nom, setNom] = useState(''); const [dia, setDia] = useState('')
  return (
    <>
      <Top title="Gastos fijos" onBack={onBack} />
      <main className="page">
        <span className="small muted" style={{ padding: '0 4px' }}>Tus gastos fijos no cuentan en el presupuesto del mes. Quedan pendientes hasta que los confirmes (o los cargues con el botón + eligiéndolos como gasto fijo). Corrige el monto antes de confirmar si cambió.</span>
        <NuevoRecurrente d={d} toast={toast} />
        {d.recurrentes.length === 0 && <div className="empty">Todavía no cargaste pagos recurrentes.</div>}
        {d.recurrentes.length > 0 && <div className="list">
          {d.recurrentes.map((r) => {
            const cta = nombreCuenta(d.cuentas.find((c) => c.id === r.cuentaId))
            const desde = r.pagoDesdeId ? nombreCuenta(d.cuentas.find((c) => c.id === r.pagoDesdeId)) : ''
            return (
              <div key={r.id} className="col" style={{ padding: '12px 0', borderBottom: '1px solid var(--line2)', gap: 8 }}>
                <div className="row">
                  <div className="col"><span style={{ fontSize: 14, fontWeight: 500, opacity: r.activo ? 1 : .5 }}>{r.nombre}</span><span className="small muted">Día {r.dia} · {cta}{r.tipo === 'transferencia' ? ' · aporte' : ''}{r.reintegroPct ? ` · reintegro ${r.reintegroPct}% (neto ${gs(netoRecurrente(r))})` : ''}{desde ? ` · se paga desde ${desde}` : ''}</span></div>
                  {!r.activo ? <span className="small muted">Inactivo</span> : pend.has(r.id) ? <span className="badge" style={{ background: 'var(--warn-tint)', color: 'var(--warn-ink)' }}>Pendiente</span> : <span className="badge" style={{ background: 'var(--ok-tint)', color: 'var(--ok-ink)' }}>Hecho</span>}
                </div>
                <div className="row" style={{ gap: 8 }}>
                  <input aria-label={`Monto de ${r.nombre}`} className="field" style={{ height: 40, flex: 1 }} inputMode="numeric" value={montos[r.id] ?? gs(r.monto)} onChange={(e) => { const x = parseMonto(e.target.value); setMontos({ ...montos, [r.id]: x ? gs(x) : '' }) }} />
                  <button className="btn soft sm" onClick={async () => { await db.recurrentes.update(r.id, { monto: parseMonto(montos[r.id] ?? String(r.monto)), activo: !r.activo ? true : r.activo }); toast('Recurrente actualizado') }}>Guardar</button>
                  {r.activo && pend.has(r.id) && <button className="btn sm" onClick={async () => { await confirmarRecurrente(r, mes, parseMonto(montos[r.id] ?? String(r.monto)), d.cuentas); toast(`${r.nombre} confirmado`) }}>Confirmar</button>}
                </div>
                {editR === r.id && (
                  <div className="grid2">
                    <div className="f"><label className="l" htmlFor={`rn-${r.id}`}>Nombre</label><input id={`rn-${r.id}`} className="field" value={nom} onChange={(e) => setNom(e.target.value)} /></div>
                    <div className="f"><label className="l" htmlFor={`rd-${r.id}`}>Día del mes</label><input id={`rd-${r.id}`} className="field" inputMode="numeric" value={dia} onChange={(e) => setDia(e.target.value.replace(/\D/g, ''))} /></div>
                    <button className="btn sm" style={{ gridColumn: '1 / -1' }} onClick={async () => { await db.recurrentes.update(r.id, { nombre: nom.trim() || r.nombre, dia: Math.min(31, Math.max(1, Number(dia) || r.dia)) }); setEditR(null); toast('Recurrente actualizado') }}>Guardar nombre y día</button>
                  </div>
                )}
                <div className="row small" style={{ justifyContent: 'flex-start', gap: 16 }}>
                  <button style={{ background: 'none', border: 0, color: 'var(--accent)', padding: '6px 0' }} onClick={() => { setEditR(editR === r.id ? null : r.id); setNom(r.nombre); setDia(String(r.dia)) }}>Editar</button>
                  <button style={{ background: 'none', border: 0, color: 'var(--muted)', padding: '6px 0' }} onClick={() => db.recurrentes.update(r.id, { activo: !r.activo })}>{r.activo ? 'Desactivar' : 'Activar'}</button>
                  <button style={{ background: 'none', border: 0, color: 'var(--warn-ink)', padding: '6px 0' }} onClick={async () => { if (borrarR !== r.id) { setBorrarR(r.id); return } await db.recurrentes.delete(r.id); setBorrarR(null); toast('Recurrente eliminado') }}>{borrarR === r.id ? 'Toca otra vez para eliminar' : 'Eliminar'}</button>
                </div>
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
          <span className="small muted" style={{ padding: '8px 0' }}>Los gastos marcados como fijos (préstamos, clubes, aportes) no cuentan en el tope. Límites opcionales por categoría: vacío = sin límite.</span>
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
          <h2>Versión de la app</h2>
          <span className="small muted">Versión del {VERSION} (UTC). La app se actualiza sola al abrirla; si acabas de publicar un cambio, búscalo acá.</span>
          <button className="btn soft" onClick={async () => { toast('Buscando actualización…'); const hay = await buscarActualizacion(); toast(hay ? 'Actualizando…' : 'Ya tienes la última versión') }}>Buscar actualización</button>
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
  const [reint, setReint] = useState(''); const [pagoDesde, setPagoDesde] = useState(d.cuentas.find((c) => c.cajaPrincipal)?.id ?? '')
  const esTarjeta = d.cuentas.find((c) => c.id === cuentaId)?.tipo === 'tarjeta'
  if (!abierto) return <button className="btn ghost" onClick={() => setAbierto(true)}>+ Agregar gasto fijo o aporte</button>
  if (!d.cuentas.length) return <div className="empty">Primero carga tus cuentas.</div>
  async function guardar() {
    const r: Recurrente = {
      id: `rec-${Date.now().toString(36)}`, nombre: nombre.trim(), monto: parseMonto(monto), dia: Math.min(31, Math.max(1, Number(dia) || 1)),
      cuentaId, tipo, cuentaDestinoId: tipo === 'transferencia' ? destino : undefined, categoria: tipo === 'transferencia' ? 'Ahorro' : cat, activo: true,
      reintegroPct: tipo === 'gasto' && Number(reint) > 0 ? Number(reint) : undefined, pagoDesdeId: tipo === 'gasto' && esTarjeta ? pagoDesde : undefined,
    }
    await db.recurrentes.add(r)
    toast(`${r.nombre} agregado`); setNombre(''); setMonto(''); setDia(''); setReint('')
  }
  return (
    <section className="card">
      <div className="row"><h2>Nuevo gasto fijo</h2><button className="iconbtn plain" aria-label="Cerrar" onClick={() => setAbierto(false)}><Icon.close /></button></div>
      <div className="seg" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
        <button className={tipo === 'gasto' ? 'on' : ''} onClick={() => setTipo('gasto')}>Gasto fijo</button>
        <button className={tipo === 'transferencia' ? 'on' : ''} onClick={() => setTipo('transferencia')}>Aporte de ahorro</button>
      </div>
      <div className="f"><label className="l" htmlFor="nr-nombre">Nombre</label><input id="nr-nombre" className="field" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder={tipo === 'gasto' ? 'Ej. Cuota del club' : 'Ej. Aporte fondo mutuo'} /></div>
      <div className="grid2">
        <div className="f"><label className="l" htmlFor="nr-monto">Monto</label><input id="nr-monto" className="field" inputMode="numeric" value={monto} onChange={(e) => { const x = parseMonto(e.target.value); setMonto(x ? gs(x) : '') }} /></div>
        <div className="f"><label className="l" htmlFor="nr-dia">Día del mes</label><input id="nr-dia" className="field" inputMode="numeric" value={dia} onChange={(e) => setDia(e.target.value.replace(/\D/g, ''))} /></div>
      </div>
      <div className="f"><label className="l" htmlFor="nr-cta">{tipo === 'gasto' ? 'Se paga con' : 'Sale de'}</label>
        <select id="nr-cta" className="field" value={cuentaId} onChange={(e) => setCuentaId(e.target.value)}>{d.cuentas.filter((c) => c.activa && c.tipo !== 'inversion').map((c) => <option key={c.id} value={c.id}>{nombreCuenta(c)}</option>)}</select></div>
      {tipo === 'gasto' && esTarjeta && (
        <div className="grid2">
          <div className="f"><label className="l" htmlFor="nr-pd">La tarjeta se paga desde</label><select id="nr-pd" className="field" value={pagoDesde} onChange={(e) => setPagoDesde(e.target.value)}>{d.cuentas.filter((c) => c.activa && ['ahorro', 'corriente', 'efectivo'].includes(c.tipo)).map((c) => <option key={c.id} value={c.id}>{nombreCuenta(c)}</option>)}</select></div>
          <div className="f"><label className="l" htmlFor="nr-re">Reintegro %</label><input id="nr-re" className="field" inputMode="numeric" placeholder="0" value={reint} onChange={(e) => setReint(e.target.value.replace(/\D/g, ''))} /></div>
        </div>
      )}
      {tipo === 'gasto'
        ? <div className="f"><label className="l" htmlFor="nr-cat">Categoría</label><select id="nr-cat" className="field" value={cat} onChange={(e) => setCat(e.target.value)}>{NOMBRES_CAT.map((c) => <option key={c}>{c}</option>)}</select></div>
        : <div className="f"><label className="l" htmlFor="nr-dest">Va a</label><select id="nr-dest" className="field" value={destino} onChange={(e) => setDestino(e.target.value)}>{d.cuentas.filter((c) => c.activa && c.tipo === 'inversion').map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select></div>}
      <button className="btn" disabled={!nombre.trim() || !parseMonto(monto) || (tipo === 'transferencia' && !destino)} onClick={guardar}>Agregar</button>
    </section>
  )
}
