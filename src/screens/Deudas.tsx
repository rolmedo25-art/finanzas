import { useState } from 'react'
import { db } from '../db'
import { crearPrestamo, cuentaCaja, eliminarPrestamo, estadoPrestamo, estadoTarjeta, generarCuotario, hoy, patrimonio, registrarCuotaPrestamo, type Datos } from '../logic'
import { Bar, Icon, Top, NombreCuenta } from '../ui'
import { nombrePagoTC } from '../cuentas'
import { fechaCorta, gs, gsM, parseMonto } from '../util'

export default function Deudas({ d, toast, onBack }: { d: Datos; toast: (s: string) => void; onBack?: () => void }) {
  const h = hoy()
  const p = patrimonio(d, h)
  const [verCuotario, setVerCuotario] = useState(false)
  const [borrar, setBorrar] = useState<string | null>(null)
  const [borrarCompra, setBorrarCompra] = useState<number | null>(null)
  async function eliminarCompra(id: number) {
    if (borrarCompra !== id) { setBorrarCompra(id); return }
    await db.transaction('rw', db.comprasCuotas, db.movimientos, async () => {
      await db.movimientos.where('compraCuotasId').equals(id).delete()
      await db.comprasCuotas.delete(id)
    })
    setBorrarCompra(null); toast('Compra en cuotas eliminada')
  }
  const tarjetas = d.cuentas.filter((c) => c.tipo === 'tarjeta' && c.activa).map((c) => ({ c, e: estadoTarjeta(d, c, h) }))
  const conMovimiento = tarjetas.filter((t) => t.e.deuda > 0 || t.e.cuotasPorFacturar > 0 || t.c.principal)
  const sinMovimiento = tarjetas.filter((t) => !conMovimiento.includes(t))

  async function pagar(cuentaId: string, monto: number, nombre: string) {
    await db.movimientos.add({ fecha: h, tipo: 'transferencia', cuentaId: cuentaCaja(d)?.id ?? '', cuentaDestinoId: cuentaId, monto, comercio: nombre, categoria: 'Pago de tarjeta', origen: 'manual', creado: Date.now() })
    toast(`Pago de ${gs(monto)} registrado`)
  }

  return (
    <>
      <Top title="Deudas" onBack={onBack} />
      <main className="page">
        <section className="grid3">
          <div className={`card ${p.deudaConInteres === 0 ? 'tint-ok' : ''}`} style={{ padding: 12, gap: 4 }}><span className="small b">Con interés</span><span className="b" style={{ fontSize: 17 }}>{gs(p.deudaConInteres)}</span></div>
          <div className="card" style={{ padding: 12, gap: 4 }}><span className="small muted b">Cuotas sin interés</span><span className="b" style={{ fontSize: 17 }}>{gs(p.cuotasPorFacturar)}</span></div>
          <div className="card" style={{ padding: 12, gap: 4 }}><span className="small muted b">Préstamos</span><span className="b" style={{ fontSize: 17 }}>{gsM(p.prestamos)}</span></div>
        </section>

        <h2 className="section-t">Tarjetas</h2>
        {conMovimiento.map(({ c, e }) => (
          <section key={c.id} className="card">
            <div className="row">
              <div className="col"><span className="b" style={{ fontSize: 15 }}><NombreCuenta c={c} /></span><span className="small muted">{c.principal ? 'Principal · ' : ''}{c.diaVencimiento ? `vence el ${c.diaVencimiento} de cada mes` : 'vencimiento sin cargar'}</span></div>
              {e.deuda > 0
                ? <span className="badge" style={{ background: 'var(--warn-tint)', color: 'var(--warn-ink)' }}>Por pagar</span>
                : <span className="badge" style={{ background: 'var(--ok-tint)', color: 'var(--ok-ink)' }}>Al día</span>}
            </div>
            <div className="row" style={{ fontSize: 13 }}><span className="muted">Pagar para no generar interés</span><span className="b">{gs(e.deuda)} Gs.</span></div>
            {e.deuda > 0 && <button className="btn ghost sm" onClick={() => pagar(c.id, e.deuda, nombrePagoTC(c))}>Registrar pago desde caja de ahorro</button>}
            {e.compras.length > 0 && (
              <div className="sep col" style={{ gap: 8 }}>
                <span className="small b" style={{ color: '#3B4350' }}>Cuotas por facturar</span>
                {e.compras.map((x) => (
                  <div key={x.compra.id} className="col" style={{ gap: 2 }}>
                    <div className="row" style={{ fontSize: 13 }}>
                      <span>{x.compra.comercio} <span className="muted">· {x.restantes} de {gs(x.compra.montoCuota)}</span></span>
                      <span className="b">{gs(x.total)}</span>
                    </div>
                    <button className="small" style={{ alignSelf: 'flex-start', background: 'none', border: 0, padding: '4px 0', color: borrarCompra === x.compra.id ? 'var(--warn-ink)' : 'var(--muted)' }} onClick={() => eliminarCompra(x.compra.id!)}>{borrarCompra === x.compra.id ? 'Toca otra vez para eliminar la compra y sus cuotas' : 'Eliminar compra'}</button>
                  </div>
                ))}
              </div>
            )}
          </section>
        ))}
        {tarjetas.length === 0 && <span className="small muted" style={{ padding: '0 4px' }}>No tienes tarjetas cargadas. Agrégalas en Más › Cuentas.</span>}
        {sinMovimiento.length > 0 && <span className="small muted" style={{ padding: '0 4px' }}>Sin saldo: {sinMovimiento.map((t) => t.c.nombre).join(', ')}.</span>}

        <h2 className="section-t">Préstamos</h2>
        <NuevoPrestamo d={d} toast={toast} />
        {d.prestamos.map((pr) => {
          const e = estadoPrestamo(d, pr, h)
          const prox = e.proxima
          return (
            <section key={pr.id} className="card">
              <div className="row base"><span className="b" style={{ fontSize: 15 }}>{pr.entidad}</span><span className="small muted">{pr.tasaAnual}% + IVA</span></div>
              <div className="col"><span className="small muted">Capital pendiente</span><span style={{ fontSize: 26, fontWeight: 700 }}>{gs(e.capitalPendiente)} Gs.</span></div>
              <div className="col" style={{ gap: 6 }}>
                <Bar pct={(e.capitalPagado / pr.capital) * 100} thin />
                <div className="row small muted"><span>Capital pagado {gs(e.capitalPagado)} ({Math.round((e.capitalPagado / pr.capital) * 100)}%)</span><span>de {gs(pr.capital)}</span></div>
              </div>
              <div className="grid2" style={{ gap: 8 }}>
                <div className="col" style={{ background: 'var(--bg)', borderRadius: 12, padding: '10px 12px' }}>
                  <span className="small muted">Próxima cuota{prox ? ` · ${fechaCorta(prox.vencimiento)}` : ''}</span>
                  <span className="b" style={{ fontSize: 15 }}>{prox ? gs(prox.capital + prox.interes + prox.iva) : '—'}</span>
                  {prox && <span className="small muted">Capital {gs(prox.capital)}</span>}
                </div>
                <div className="col" style={{ background: 'var(--bg)', borderRadius: 12, padding: '10px 12px' }}>
                  <span className="small muted">Interés devengado hoy</span>
                  <span className="b" style={{ fontSize: 15 }}>{gs(e.interesDevengado)}</span>
                  <span className="small muted">Con IVA, desde el último vencimiento</span>
                </div>
              </div>
              <span className="small muted">Cuotas pagadas: {e.pagadas} de {e.total}. Intereses futuros (no son deuda hoy): {gs(e.interesesFuturos)} Gs.</span>
              {prox && <button className="btn sm" onClick={async () => { await registrarCuotaPrestamo(pr, prox); toast(`Cuota ${prox.numero} registrada`) }}>Registrar pago de la cuota {prox.numero}</button>}
              <button className="small" style={{ background: 'none', border: 0, color: 'var(--muted)', alignSelf: 'flex-start', padding: 0 }} onClick={async () => { if (borrar !== pr.id) { setBorrar(pr.id); return } await eliminarPrestamo(pr.id); setBorrar(null); toast('Préstamo eliminado') }}>{borrar === pr.id ? 'Toca otra vez para eliminar el préstamo y su cuotario' : 'Eliminar préstamo'}</button>
              <button className="btn soft sm" onClick={() => setVerCuotario(!verCuotario)}>{verCuotario ? 'Ocultar cuotario' : 'Ver cuotario completo'}</button>
              {verCuotario && (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                    <thead><tr style={{ textAlign: 'right', color: 'var(--muted)' }}><th style={{ textAlign: 'left' }}>N°</th><th style={{ textAlign: 'left' }}>Vence</th><th>Capital</th><th>Interés+IVA</th><th>Estado</th></tr></thead>
                    <tbody>
                      {d.cuotas.filter((c) => c.prestamoId === pr.id).map((c) => (
                        <tr key={c.numero} style={{ textAlign: 'right', borderTop: '1px solid var(--line2)', color: c.pagada ? 'var(--muted)' : undefined }}>
                          <td style={{ textAlign: 'left', padding: '6px 0' }}>{c.numero}</td><td style={{ textAlign: 'left' }}>{fechaCorta(c.vencimiento)}/{c.vencimiento.slice(2, 4)}</td>
                          <td>{gs(c.capital)}</td><td>{gs(c.interes + c.iva)}</td><td>{c.pagada ? 'Pagada' : 'Pendiente'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )
        })}
      </main>
    </>
  )
}

function NuevoPrestamo({ d, toast }: { d: Datos; toast: (s: string) => void }) {
  const [abierto, setAbierto] = useState(false)
  const [f, setF] = useState({ entidad: '', capital: '', tasa: '', iva: '10', plazo: '', gracia: '0', primer: hoy(), pagadas: '0' })
  const caja = cuentaCaja(d)
  if (!abierto) return <button className="btn ghost" onClick={() => setAbierto(true)}>+ Agregar préstamo</button>
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const num = (k: keyof typeof f) => (e: { target: { value: string } }) => { const x = parseMonto(e.target.value); setF({ ...f, [k]: x ? gs(x) : '' }) }
  const params = {
    entidad: f.entidad.trim(), capital: parseMonto(f.capital), tasaAnual: Number(f.tasa.replace(',', '.')) || 0, ivaSobreInteres: Number(f.iva) || 0,
    plazoMeses: Number(f.plazo) || 0, mesesSoloInteres: Number(f.gracia) || 0, primerVencimiento: f.primer, cuotasPagadas: Number(f.pagadas) || 0, cuentaDebitoId: caja?.id ?? '',
  }
  const valido = params.entidad && params.capital > 0 && params.plazoMeses > params.mesesSoloInteres && params.primerVencimiento
  const muestra = valido ? generarCuotario(params, 'x') : []
  const cuotaTipo = muestra.find((c) => c.capital > 0)
  return (
    <section className="card">
      <div className="row"><h2>Nuevo préstamo</h2><button className="iconbtn plain" aria-label="Cerrar" onClick={() => setAbierto(false)}><Icon.close /></button></div>
      <span className="small muted">Con estos datos la app arma el cuotario (sistema francés). Compara la cuota que calcula con la de tu banco antes de guardar.</span>
      <div className="f"><label className="l" htmlFor="np-ent">Entidad</label><input id="np-ent" className="field" value={f.entidad} onChange={set('entidad')} /></div>
      <div className="grid2">
        <div className="f"><label className="l" htmlFor="np-cap">Monto prestado</label><input id="np-cap" className="field" inputMode="numeric" value={f.capital} onChange={num('capital')} /></div>
        <div className="f"><label className="l" htmlFor="np-tasa">Tasa anual %</label><input id="np-tasa" className="field" inputMode="decimal" value={f.tasa} onChange={set('tasa')} /></div>
        <div className="f"><label className="l" htmlFor="np-iva">IVA sobre interés %</label><input id="np-iva" className="field" inputMode="numeric" value={f.iva} onChange={set('iva')} /></div>
        <div className="f"><label className="l" htmlFor="np-plazo">Plazo total (meses)</label><input id="np-plazo" className="field" inputMode="numeric" value={f.plazo} onChange={set('plazo')} /></div>
        <div className="f"><label className="l" htmlFor="np-gracia">Meses solo interés</label><input id="np-gracia" className="field" inputMode="numeric" value={f.gracia} onChange={set('gracia')} /></div>
        <div className="f"><label className="l" htmlFor="np-pag">Cuotas ya pagadas</label><input id="np-pag" className="field" inputMode="numeric" value={f.pagadas} onChange={set('pagadas')} /></div>
      </div>
      <div className="f"><label className="l" htmlFor="np-primer">Vencimiento de la primera cuota</label><input id="np-primer" type="date" className="field" value={f.primer} onChange={set('primer')} /></div>
      {cuotaTipo && <div className="col small" style={{ background: 'var(--bg)', borderRadius: 12, padding: '10px 12px', gap: 4 }}>
        <span>Cuota calculada (capital + interés + IVA): <b>{gs(cuotaTipo.capital + cuotaTipo.interes + cuotaTipo.iva)}</b> en la cuota {cuotaTipo.numero}</span>
        <span className="muted">Se debita de {caja?.nombre ?? 'tu cuenta principal'}.</span>
      </div>}
      <button className="btn" disabled={!valido} onClick={async () => { await crearPrestamo(params); toast('Préstamo agregado'); setAbierto(false) }}>Agregar préstamo</button>
    </section>
  )
}
