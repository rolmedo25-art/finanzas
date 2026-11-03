import { db, setConfig } from './db'

// La app arranca vacía: cada persona carga sus cuentas, préstamos y recurrentes desde Más.
let enCurso: Promise<void> | null = null
export function cargarDatosIniciales() {
  enCurso ??= iniciar()
  return enCurso
}

async function iniciar() {
  if (await db.config.get('creado')) return
  await setConfig('aprendidas', {})
  await setConfig('creado', new Date().toISOString())
}
