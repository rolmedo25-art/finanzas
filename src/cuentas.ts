import type { Cuenta } from './db'

// Color de cada banco para reconocer cuentas y tarjetas de un vistazo
const COLORES: [RegExp, string][] = [
  [/ita[uú]/i, '#EC7000'], // naranja
  [/gnb/i, '#00843D'], // verde
  [/sudameris/i, '#D52B1E'], // rojo
  [/continental/i, '#0047BB'], // azul
]
export const colorBanco = (banco?: string) => COLORES.find(([r]) => r.test(banco ?? ''))?.[1] ?? '#9AA3AF'

// "Mastercard Plus" + "Sudameris" → "Mastercard Plus Sudameris" (si el nombre ya trae el banco, no lo repite)
export function nombreCuenta(c?: Cuenta) {
  if (!c) return ''
  if (!c.banco || c.nombre.toLowerCase().includes(c.banco.toLowerCase())) return c.nombre
  return `${c.nombre} ${c.banco}`
}

// Nomenclatura de pagos de tarjeta: "Pago TC Sudameris Mastercard Plus"
export const nombrePagoTC = (c?: Cuenta) => (c ? `Pago TC ${c.banco ? `${c.banco} ` : ''}${c.nombre}` : 'Pago TC')
