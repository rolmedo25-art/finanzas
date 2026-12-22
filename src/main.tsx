import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { iniciarActualizaciones } from './actualizar'

async function iniciar() {
  // En la versión de prueba los datos viven solo en memoria: se borran al recargar.
  if (import.meta.env.MODE === 'preview') await import('fake-indexeddb/auto')
  const { default: App } = await import('./App.tsx')
  createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
}
iniciarActualizaciones()
iniciar()
