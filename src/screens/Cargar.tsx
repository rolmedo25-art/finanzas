import { useEffect, useMemo, useState } from 'react'
import { db, getConfig, setConfig, type Movimiento } from '../db'
import { CATEGORIAS, CATEGORIAS_INGRESO, NOMBRES_CAT, sugerirCategoria } from '../categorias'
import { agregarCompraCuotas, cuentaCaja, hoy, mesDe, resumenMes, sumarMeses, type Datos } from '../logic'
import { Icon, NombreCuenta } from '../ui'
import { nombrePagoTC } from '../cuentas'
import { gs, parseMonto } from '../util'

type Tipo = 'gasto' | 'ingreso' | 'transferencia'

export default function Cargar({ d, mov, onClose, toast }: { d: Datos; mov?: Movimiento; onClose: () => void; toast: (s: string) => void }) {
  const editando = !!mov?.id
  const [tipo, setTipo] = useState<Tipo>(mov && (mov.tipo === 'ingreso' || mov.tipo === 'transferencia') ? mov.tipo : 'gasto')
  const [monto, setMonto] = useState(mov ? gs(mov.monto) : '')
  const [comercio, setComercio] = useState(mov?.comercio ?? '')
  const [cat, setCat] = useState(mov?.categoria ?? '')
  const [sub, setSub] = useState(mov?.subcategoria ?? '')
  const [catManual, setCatManual] = useState(!!mov)
  const [fecha, setFecha] = useState(mov?.fecha ?? hoy())
  const caja = cuentaCaja(d)?.id ?? ''
  const principal = d.cuentas.find((c) => c.principal && c.activa)?.id ?? caja
  const [cuentaId, setCuentaId] = useState(mov?.cuentaId ?? (tipo === 'gasto' ? principal : caja))
  const [destino, setDestino] = useState(mov?.cuentaDestinoId ?? (d.cuentas.find((c) => c.tipo === 'inversion' && c.activa)?.id ?? ''))
  const [primeraCuota, setPrimeraCuota] = useState(sumarMeses(hoy(), 1))
  const [pagarYa, setPagarYa] = useState(!editando)
  const [cuotas, setCuotas] = useState(false)
  const [nCuotas, setNCuotas] = useState('3')
  const [reint, setReint] = useState(false)
  const [reintPct, setReintPct] = useState('10')
  const [etiquetas, setEtiquetas] = useState((mov?.etiquetas ?? []).filter((e) => e !== 'cuotas').map((e) => `#${e}`).join(' '))
  const [aprendidas, setAprendidas] = useState<Record<string, { categoria: string; subcategoria?: string }>>({})
  const [todas, setTodas] = useState(false)
  // Gasto fijo = uno de tus gastos fijos (Más › Gastos fijos). null = se elige solo por el nombre del comercio
  const [recElegido, setRec] = useState<string | null>(mov ? (mov.recurrenteId ?? (mov.fueraDePresupuesto ? 'otro' : '')) : null)
  const [pagoDesde, setPagoDesde] = useState('')

  useEffect(() => { getConfig('aprendidas', {}).then(setAprendidas) }, [])
  const recsGasto = d.recurrentes.filter((r) => r.activo && r.tipo === 'gasto')
  const recId = recElegido ?? recsGasto.find((r) => r.nombre.trim().toLowerCase() === comercio.trim().toLowerCase())?.id ?? ''
  const recSel = d.recurrentes.find((r) => r.id === recId)
  const fijo = !!recSel || recId === 'otro'

  const sugerida = useMemo(() => (comercio.length > 2 ? sugerirCategoria(comercio, aprendidas) : null), [comercio, aprendidas])
  useEffect(() => {
    if (!catManual && sugerida && tipo === 'gasto') { setCat(sugerida.categoria); setSub(sugerida.subcategoria ?? '') }
  }, [sugerida, catManual, tipo])
  useEffect(() => { if (!editando) setCuentaId(tipo === 'gasto' ? principal : caja) }, [tipo, editando, principal, caja])

  const cuenta = d.cuentas.find((c) => c.id === cuentaId)
  const esTarjeta = cuenta?.tipo === 'tarjeta'
  const valor = parseMonto(monto)
  const subs = CATEGORIAS.find((c) => c.nombre === cat)?.subs ?? []
  const lim = d.presupuestos[cat]
  const r = resumenMes(d, mesDe(fecha))
  const restante = lim && !fijo ? lim - (r.porCatSinCuotas[cat] ?? 0) - (editando ? 0 : valor) : null

  const cuentasPago = d.cuentas.filter((c) => c.activa && (tipo === 'gasto' ? c.tipo !== 'inversion' : true))
  const visibles = todas ? cuentasPago : cuentasPago.filter((c) => c.principal || c.operativa || c.id === cuentaId)

  const cuentasOrigenPago = d.cuentas.filter((c) => c.activa && (c.tipo === 'ahorro' || c.tipo === 'corriente' || c.tipo === 'efectivo'))
  const origenPago = pagoDesde || caja
  const tipoFinal = editando && (mov!.tipo === 'reintegro' || mov!.tipo === 'ajuste') ? mov!.tipo : tipo
  const esGastoLike = tipo === 'gasto' && tipoFinal !== 'ajuste'

  const puedeGuardar = valor > 0 && comercio.trim() && (tipo !== 'gasto' || cat) && (tipo !== 'transferencia' || destino !== cuentaId)

  async function guardar() {
    const tags = etiquetas.split(/[\s,]+/).map((t) => t.replace(/^#/, '').trim().toLowerCase()).filter(Boolean)
    const base = { fecha, comercio: comercio.trim(), etiquetas: tags, origen: 'manual' as const, creado: Date.now() }
    if (tipo === 'gasto' && cat && sugerida?.categoria !== cat) {
      const a = { ...aprendidas, [comercio.trim().toLowerCase()]: { categoria: cat, subcategoria: sub || undefined } }
      await setConfig('aprendidas', a)
    }
    const fuera = esGastoLike ? (fijo || undefined) : mov?.fueraDePresupuesto
    if (editando) {
      await db.movimientos.update(mov!.id!, {
        ...base, tipo: tipoFinal, monto: valor, fueraDePresupuesto: fuera, recurrenteId: esGastoLike ? (recSel?.id) : mov!.recurrenteId, cuentaId, cuentaDestinoId: tipo === 'transferencia' ? destino : undefined,
        categoria: tipo === 'transferencia' ? undefined : cat, subcategoria: sub || undefined, creado: mov!.creado,
      })
      toast('Movimiento actualizado'); onClose(); return
    }
    if (tipo === 'gasto' && cuotas && esTarjeta) {
      const n = Math.max(2, Number(nCuotas) || 2)
      await agregarCompraCuotas({ tarjetaId: cuentaId, comercio: base.comercio, categoria: cat, fechaCompra: fecha, montoCuota: Math.round(valor / n), cantidad: n, primeraFacturacion: primeraCuota || sumarMeses(fecha, 1) }, tags)
      toast(`Compra en ${n} cuotas de ${gs(Math.round(valor / n))} registrada`); onClose(); return
    }
    await db.transaction('rw', db.movimientos, async () => {
      const id = await db.movimientos.add({
        ...base, tipo, monto: valor, cuentaId, cuentaDestinoId: tipo === 'transferencia' ? destino : undefined,
        categoria: tipo === 'transferencia' ? (d.cuentas.find((c) => c.id === destino)?.tipo === 'tarjeta' ? 'Pago de tarjeta' : 'Transferencia interna') : cat, subcategoria: sub || undefined,
        comercio: tipo === 'transferencia' && d.cuentas.find((c) => c.id === destino)?.tipo === 'tarjeta' && /^pago\b/i.test(base.comercio) ? nombrePagoTC(d.cuentas.find((c) => c.id === destino)) : base.comercio,
        fueraDePresupuesto: tipo === 'gasto' ? fuera : undefined, recurrenteId: tipo === 'gasto' ? recSel?.id : undefined,
      })
      if (tipo === 'gasto' && reint) {
        const pct = Number(reintPct) || 0
        if (pct > 0) await db.movimientos.add({ ...base, tipo: 'reintegro', monto: Math.round((valor * pct) / 100), cuentaId, categoria: cat, subcategoria: sub || undefined, descripcion: `Reintegro ${pct}%`, comercio: `Reintegro ${base.comercio}`, fueraDePresupuesto: fuera, recurrenteId: recSel?.id })
      }
      if (tipo === 'gasto' && esTarjeta && pagarYa && origenPago) {
        const neto = reint ? valor - Math.round((valor * (Number(reintPct) || 0)) / 100) : valor
        await db.movimientos.add({ ...base, tipo: 'transferencia', monto: neto, cuentaId: origenPago, cuentaDestinoId: cuentaId, comercio: nombrePagoTC(cuenta), categoria: 'Pago de tarjeta', descripcion: `Pago al momento de ${base.comercio}` })
      }
      return id
    })
    toast('Guardado'); onClose()
  }

  async function eliminar() {
    if (!mov?.id) return
    await db.movimientos.delete(mov.id)
    toast('Movimiento eliminado'); onClose()
  }

  const titulo = editando ? (tipoFinal === 'ajuste' ? 'Editar ajuste' : tipoFinal === 'reintegro' ? 'Editar reintegro' : 'Editar movimiento') : tipo === 'gasto' ? 'Nuevo gasto' : tipo === 'ingreso' ? 'Nuevo ingreso' : 'Nueva transferencia'

  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet" role="dialog" aria-label={titulo} onClick={(e) => e.stopPropagation()}>
        <header className="top">
          <h1 style={{ fontSize: 20 }}>{titulo}</h1>
          <button className="iconbtn plain" aria-label="Cerrar" onClick={onClose}><Icon.close /></button>
        </header>

        <div className="seg">
          {(['gasto', 'ingreso', 'transferencia'] as Tipo[]).map((t) => (
            <button key={t} className={tipo === t ? 'on' : ''} onClick={() => setTipo(t)}>{t[0].toUpperCase() + t.slice(1)}</button>
          ))}
        </div>

        <div className="f" style={{ alignItems: 'center' }}>
          <label htmlFor="monto" className="sub">Monto en Gs.</label>
          <input id="monto" className="monto-in" inputMode="numeric" placeholder="0" value={monto} autoFocus={!editando}
            onChange={(e) => { const v = parseMonto(e.target.value); setMonto(v ? gs(v) : '') }} />
        </div>

        <div className="f">
          <label htmlFor="comercio" className="l">{tipo === 'ingreso' ? 'Concepto' : tipo === 'transferencia' ? 'Descripción' : 'Comercio'}</label>
          <input id="comercio" className="field" value={comercio} onChange={(e) => setComercio(e.target.value)} placeholder={tipo === 'gasto' ? 'Ej. Biggie, Copetrol' : ''} autoComplete="off" />
          {tipo === 'gasto' && sugerida && !catManual && <span className="small" style={{ color: 'var(--accent)' }}>Regla reconocida: va a {sugerida.categoria}{sugerida.subcategoria ? ` › ${sugerida.subcategoria}` : ''}</span>}
        </div>

        {tipo !== 'transferencia' && (
          <div className="grid2">
            <div className="f">
              <label htmlFor="cat" className="l">Categoría</label>
              <select id="cat" className="field" style={{ fontSize: 14 }} value={cat} onChange={(e) => { setCat(e.target.value); setSub(''); setCatManual(true) }}>
                <option value="">Elegir…</option>
                {(tipo === 'ingreso' ? CATEGORIAS_INGRESO : NOMBRES_CAT).map((c) => <option key={c}>{c}</option>)}
              </select>
            </div>
            <div className="f">
              <label htmlFor="fecha" className="l">Fecha</label>
              <input id="fecha" type="date" className="field" style={{ fontSize: 14 }} value={fecha} onChange={(e) => setFecha(e.target.value)} />
            </div>
          </div>
        )}
        {tipo === 'gasto' && subs.length > 0 && (
          <div className="f">
            <label htmlFor="sub" className="l">Subcategoría</label>
            <select id="sub" className="field" style={{ fontSize: 14 }} value={sub} onChange={(e) => { setSub(e.target.value); setCatManual(true) }}>
              <option value="">Sin subcategoría</option>
              {subs.map((s) => <option key={s.nombre}>{s.nombre}</option>)}
            </select>
          </div>
        )}

        <div className="f">
          <span className="l">{tipo === 'gasto' ? 'Medio de pago' : tipo === 'ingreso' ? 'Cuenta donde entra' : 'Desde'}</span>
          <div className="chips">
            {visibles.filter((c) => tipo === 'gasto' || c.tipo !== 'tarjeta').map((c) => (
              <button key={c.id} className={`chip${cuentaId === c.id ? ' on' : ''}`} onClick={() => setCuentaId(c.id)}><NombreCuenta c={c} /></button>
            ))}
            {!todas && <button className="chip" onClick={() => setTodas(true)}>Más</button>}
          </div>
        </div>

        {tipo === 'transferencia' && (
          <>
            <div className="f">
              <span className="l">Hacia</span>
              <div className="chips">
                {d.cuentas.filter((c) => c.activa && c.id !== cuentaId).map((c) => (
                  <button key={c.id} className={`chip${destino === c.id ? ' on' : ''}`} onClick={() => setDestino(c.id)}><NombreCuenta c={c} /></button>
                ))}
              </div>
            </div>
            <div className="f">
              <label htmlFor="fecha2" className="l">Fecha</label>
              <input id="fecha2" type="date" className="field" value={fecha} onChange={(e) => setFecha(e.target.value)} />
            </div>
            <span className="small muted">Las transferencias entre tus cuentas (aportes, pagos de tarjeta, retiros a efectivo) no cuentan como gasto ni ingreso. Si escribes "Pago" hacia una tarjeta, se nombra solo como "Pago TC Banco Tarjeta".</span>
          </>
        )}

        {tipo === 'gasto' && esTarjeta && !editando && !cuotas && (
          <div className="toggle">
            <div className="col"><label htmlFor="pagarya" className="b" style={{ fontSize: 14 }}>Pagar ya la tarjeta</label><span className="small muted">Crea el pago a la tarjeta en el mismo paso</span></div>
            <input id="pagarya" type="checkbox" checked={pagarYa} onChange={(e) => setPagarYa(e.target.checked)} />
          </div>
        )}
        {tipo === 'gasto' && esTarjeta && !editando && !cuotas && pagarYa && cuentasOrigenPago.length > 1 && (
          <div className="f">
            <span className="l">Pagar desde</span>
            <div className="chips">
              {cuentasOrigenPago.map((c) => <button key={c.id} className={`chip${origenPago === c.id ? ' on' : ''}`} onClick={() => setPagoDesde(c.id)}><NombreCuenta c={c} /></button>)}
            </div>
          </div>
        )}

        {esGastoLike && !cuotas && (recsGasto.length > 0 || recId === 'otro') && (
          <div className="f">
            <label htmlFor="fijo" className="l">¿Es uno de tus gastos fijos?</label>
            <select id="fijo" className="field" style={{ fontSize: 14 }} value={recId} onChange={(e) => {
              const r = d.recurrentes.find((x) => x.id === e.target.value)
              setRec(e.target.value)
              if (r) { if (!comercio.trim()) setComercio(r.nombre); if (!valor) setMonto(gs(r.monto)); setCat(r.categoria); setSub(r.subcategoria ?? ''); setCatManual(true) }
            }}>
              <option value="">No, cuenta en el presupuesto</option>
              {recsGasto.map((r) => <option key={r.id} value={r.id}>{r.nombre}</option>)}
              {recId === 'otro' && <option value="otro">Fuera del presupuesto (sin gasto fijo asociado)</option>}
            </select>
            {fijo && <span className="small muted">Queda fuera del presupuesto y marca este gasto fijo como pagado este mes.</span>}
          </div>
        )}

        {tipo === 'gasto' && !editando && (
          <div className="col" style={{ gap: 10 }}>
            <div className="chips">
              {esTarjeta && <button className={`chip${cuotas ? ' on' : ''}`} onClick={() => { setCuotas(!cuotas); setReint(false) }}>En cuotas</button>}
              {!cuotas && <button className={`chip${reint ? ' on' : ''}`} onClick={() => setReint(!reint)}>Con reintegro</button>}
            </div>
            {cuotas && (
              <div className="grid2">
                <div className="f"><label htmlFor="nc" className="l">Cantidad de cuotas</label><input id="nc" className="field" inputMode="numeric" value={nCuotas} onChange={(e) => setNCuotas(e.target.value.replace(/\D/g, ''))} /></div>
                <div className="f"><span className="l">Cuota mensual</span><span className="field" style={{ display: 'flex', alignItems: 'center', background: 'var(--bg)' }}>{gs(Math.round(valor / Math.max(1, Number(nCuotas) || 1)))}</span></div>
                <div className="f" style={{ gridColumn: '1 / -1' }}><label htmlFor="pc" className="l">Primera cuota se factura el</label><input id="pc" type="date" className="field" value={primeraCuota} onChange={(e) => setPrimeraCuota(e.target.value)} /></div>
                <span className="small muted" style={{ gridColumn: '1 / -1' }}>Para una compra que ya venías pagando: pon como monto lo que falta (cuota × cuotas restantes) y la cantidad de cuotas restantes.</span>
              </div>
            )}
            {reint && (
              <div className="grid2">
                <div className="f"><label htmlFor="rp" className="l">Reintegro %</label><input id="rp" className="field" inputMode="numeric" value={reintPct} onChange={(e) => setReintPct(e.target.value.replace(/\D/g, ''))} /></div>
                <div className="f"><span className="l">Monto</span><span className="field" style={{ display: 'flex', alignItems: 'center', background: 'var(--bg)' }}>{gs(Math.round((valor * (Number(reintPct) || 0)) / 100))}</span></div>
              </div>
            )}
          </div>
        )}

        <div className="f">
          <label htmlFor="tags" className="l">Etiquetas</label>
          <input id="tags" className="field" value={etiquetas} onChange={(e) => setEtiquetas(e.target.value)} placeholder="#rio-2026 #viaje" autoComplete="off" />
        </div>

        <div className="col" style={{ gap: 8 }}>
          {tipo === 'gasto' && restante !== null && <span className="small muted" style={{ textAlign: 'center' }}>{cat}: {restante >= 0 ? `quedan ${gs(restante)} Gs. este mes` : `te pasas por ${gs(-restante)} Gs.`}</span>}
          <button className="btn full" disabled={!puedeGuardar} onClick={guardar}>{editando ? 'Guardar cambios' : 'Guardar'}</button>
          {editando && <button className="btn full soft" style={{ color: 'var(--warn-ink)' }} onClick={eliminar}>Eliminar movimiento</button>}
        </div>
      </div>
    </div>
  )
}
