// Paleta categórica validada (modo claro), en orden fijo
export const C = { azul: '#257de0', naranja: '#f47230', aqua: '#00b894', amarillo: '#f2a600', magenta: '#ee7fac', verde: '#008a17', violeta: '#6a4ce2', rojo: '#ec4647', tinta: '#14181F', gris: '#9AA3AF' }
export const ORDEN = [C.azul, C.naranja, C.aqua, C.amarillo, C.magenta, C.verde, C.violeta, C.rojo]

// 15.052.111 → "15,1 M"; 850.000 → "850 mil"
export function corto(n: number) {
  const a = Math.abs(n), s = n < 0 ? '−' : ''
  if (a >= 1e6) return `${s}${(a / 1e6).toLocaleString('es-PY', { maximumFractionDigits: a >= 1e8 ? 0 : 1 })} M`
  if (a >= 1e3) return `${s}${Math.round(a / 1e3)} mil`
  return `${s}${Math.round(a)}`
}

