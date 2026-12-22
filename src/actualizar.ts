import { registerSW } from 'virtual:pwa-register'

// Mantiene la app al día: al publicar una versión nueva, se instala y la app se recarga sola.
// Además busca actualizaciones cada vez que vuelves a abrir la app desde el inicio del iPhone.
let registro: ServiceWorkerRegistration | undefined
export function iniciarActualizaciones() {
  if (import.meta.env.MODE === 'preview' || !('serviceWorker' in navigator)) return
  registerSW({
    immediate: true,
    onRegisteredSW(_url, r) { registro = r },
  })
  let recargando = false
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (recargando) return
    recargando = true
    window.location.reload()
  })
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') registro?.update().catch(() => {})
  })
}

// Botón "Buscar actualización" en Más: true si encontró una versión nueva (la app se recarga sola)
export async function buscarActualizacion() {
  if (!registro) return false
  await registro.update()
  return Boolean(registro.installing || registro.waiting)
}

export const VERSION = __APP_VERSION__
