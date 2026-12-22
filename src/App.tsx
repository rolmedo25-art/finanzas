import { useEffect, useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import type { Movimiento } from './db'
import { cargarDatos } from './logic'
import { cargarDatosIniciales } from './seed'
import { Icon } from './ui'
import { diasSinRespaldo, pedirPersistencia } from './util'
import Inicio from './screens/Inicio'
import Cargar from './screens/Cargar'
import Movimientos from './screens/Movimientos'
import Cierre from './screens/Cierre'
import Mas from './screens/Mas'
import Analisis from './screens/Analisis'

type Tab = 'inicio' | 'movimientos' | 'graficos' | 'mas' | 'cierre'

export default function App() {
  const [listo, setListo] = useState(false)
  const [tab, setTab] = useState<Tab>('inicio')
  const [masVista, setMasVista] = useState<'menu' | 'cuentas' | 'presupuestos' | 'recurrentes' | 'deudas'>('menu')
  const [masN, setMasN] = useState(0)
  const [sheet, setSheet] = useState<{ mov?: Movimiento } | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)

  useEffect(() => {
    cargarDatosIniciales().then(() => setListo(true))
    pedirPersistencia()
    diasSinRespaldo().then((n) => {
      if (n === null) setAviso('Aún no hiciste ningún respaldo. Créalo en Más › Respaldo y datos.')
      else if (n > 7) setAviso(`Pasaron ${n} días desde tu último respaldo.`)
    })
  }, [])
  const d = useLiveQuery(() => (listo ? cargarDatos() : undefined), [listo])

  const toast = (s: string) => { setMsg(s); setTimeout(() => setMsg(null), 2600) }
  useEffect(() => { window.scrollTo(0, 0) }, [tab])

  if (!d) return <div className="empty" style={{ paddingTop: 120 }}>Cargando…</div>

  const navBtn = (t: Tab, label: string, icon: ReactNode) => (
    <button className={tab === t ? 'on' : ''} aria-current={tab === t ? 'page' : undefined} onClick={() => { setTab(t); if (t === 'mas') { setMasVista('menu'); setMasN((n) => n + 1) } }}>{icon}{label}</button>
  )

  return (
    <div className="app">
      {import.meta.env.MODE === 'preview' && <div className="tint-warn" style={{ borderRadius: 0, justifyContent: 'center', fontSize: 12 }}>Versión de prueba: los datos se borran al recargar la página.</div>}
      {tab === 'inicio' && <Inicio d={d} irCierre={() => setTab('cierre')} avisoRespaldo={aviso} configurar={(v) => { setMasVista(v); setTab('mas') }} toast={toast} verGraficos={() => setTab('graficos')} />}
      {tab === 'graficos' && <Analisis d={d} />}
      {tab === 'movimientos' && <Movimientos d={d} editar={(m) => setSheet({ mov: m })} />}
      {tab === 'mas' && <Mas key={`${masVista}-${masN}`} d={d} toast={toast} inicial={masVista} />}
      {tab === 'cierre' && <Cierre d={d} onBack={() => setTab('inicio')} toast={toast} />}

      <nav className="nav" aria-label="Navegación principal">
        <div>
          {navBtn('inicio', 'Inicio', <Icon.home />)}
          {navBtn('movimientos', 'Movimientos', <Icon.list />)}
          <button className="plus" aria-label="Cargar gasto" onClick={() => setSheet({})}><span><Icon.plus /></span></button>
          {navBtn('graficos', 'Gráficos', <Icon.chart />)}
          {navBtn('mas', 'Más', <Icon.more />)}
        </div>
      </nav>

      {sheet && <Cargar d={d} mov={sheet.mov} onClose={() => setSheet(null)} toast={toast} />}
      {msg && <div className="toast" role="status">{msg}</div>}
    </div>
  )
}
