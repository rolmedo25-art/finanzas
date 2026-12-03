export interface Sub { nombre: string; necesidad: boolean; fija: boolean }
export interface Cat { nombre: string; color: string; subs: Sub[] }

const s = (nombre: string, necesidad = false, fija = false): Sub => ({ nombre, necesidad, fija })

export const CATEGORIAS: Cat[] = [
  { nombre: 'Alimentación', color: '#0F5C2C', subs: [s('Supermercado', true), s('Almuerzos y cafés'), s('Delivery')] },
  { nombre: 'Salidas y vida social', color: '#7A3A06', subs: [s('Restaurantes y cenas'), s('Bares y noches'), s('Eventos y entradas'), s('Asados y juntadas'), s('Noches en hoteles y Airbnb')] },
  { nombre: 'Transporte', color: '#08506F', subs: [s('Combustible', true), s('Mantenimiento y lavado', true), s('Estacionamiento y peajes', true), s('Seguros', true, true), s('Bolt y Uber')] },
  { nombre: 'Salud y bienestar', color: '#0F5C2C', subs: [s('Farmacia', true), s('Consultas y nutrición', true), s('Gimnasio', false, true), s('Fútbol', false, true), s('Peluquería')] },
  { nombre: 'Membresías y suscripciones', color: '#08506F', subs: [s('Clubes y asociaciones', false, true), s('Streaming y música', false, true), s('Apps y software', false, true), s('Almacenamiento en la nube', false, true)] },
  { nombre: 'Compras personales', color: '#3B4350', subs: [s('Ropa'), s('Tecnología'), s('Accesorios')] },
  { nombre: 'Regalos y familia', color: '#3B4350', subs: [s('Regalos'), s('Casamientos y cumpleaños'), s('Mascotas', true)] },
  { nombre: 'Viajes y escapadas', color: '#3B4350', subs: [s('Pasajes'), s('Hoteles y Airbnb'), s('Gastos en destino')] },
  { nombre: 'Hobbies, deporte y desarrollo', color: '#3B4350', subs: [s('Pádel'), s('Rally'), s('Juegos'), s('Cursos y libros')] },
  { nombre: 'Costos financieros e impuestos', color: '#3B4350', subs: [s('Contador', true, true), s('Cuotas anuales y mantenimiento', true, true), s('Seguros de deuda', true, true), s('Intereses', true), s('IVA de intereses', true), s('Cuota de préstamo', true, true), s('Aportes y contribuciones', true, true)] },
  { nombre: 'Por clasificar', color: '#5B6472', subs: [] },
]

export const CATEGORIAS_INGRESO = ['Sueldo', 'Aguinaldo', 'Ingreso por inversión', 'Otros ingresos']

export const NOMBRES_CAT = CATEGORIAS.map((c) => c.nombre)

interface Regla { patron: RegExp; categoria: string; subcategoria?: string }

// Orden = prioridad: la primera que coincide gana.
const REGLAS: Regla[] = [
  { patron: /biggie.*(pod|asado|bebida|vino|cena)|\bpod\b/i, categoria: 'Salidas y vida social', subcategoria: 'Bares y noches' },
  { patron: /biggie|stock|superseis|salemma|casa rica|supermerc/i, categoria: 'Alimentación', subcategoria: 'Supermercado' },
  { patron: /asado|cerveza|fernet/i, categoria: 'Salidas y vida social', subcategoria: 'Asados y juntadas' },
  { patron: /(copetrol|enex|shell|petrobras|energ[ií]a 365|puma).*(agua|empanada|almuerzo|caf[eé])/i, categoria: 'Alimentación', subcategoria: 'Almuerzos y cafés' },
  { patron: /copetrol|enex|shell|petrobras|energ[ií]a 365|puma|nafta|combustible/i, categoria: 'Transporte', subcategoria: 'Combustible' },
  { patron: /club|asociaci[oó]n|cuota social/i, categoria: 'Membresías y suscripciones', subcategoria: 'Clubes y asociaciones' },
  { patron: /youtube|netflix|spotify|disney|hbo|prime video/i, categoria: 'Membresías y suscripciones', subcategoria: 'Streaming y música' },
  { patron: /google one|icloud|dropbox/i, categoria: 'Membresías y suscripciones', subcategoria: 'Almacenamiento en la nube' },
  { patron: /openai|chatgpt|microsoft|adobe|app store/i, categoria: 'Membresías y suscripciones', subcategoria: 'Apps y software' },
  { patron: /hotel|airbnb|motel/i, categoria: 'Salidas y vida social', subcategoria: 'Noches en hoteles y Airbnb' },
  { patron: /pasaje|vuelo|aerol[ií]nea|agencia de viaje|latam|paranair/i, categoria: 'Viajes y escapadas', subcategoria: 'Pasajes' },
  { patron: /iphone|celular|tecno|electr[oó]nica/i, categoria: 'Compras personales', subcategoria: 'Tecnología' },
  { patron: /amazon.*(regalo)/i, categoria: 'Regalos y familia', subcategoria: 'Regalos' },
  { patron: /amazon.*(libro)/i, categoria: 'Hobbies, deporte y desarrollo', subcategoria: 'Cursos y libros' },
  { patron: /amazon|ropa|zapat|remera|camisa/i, categoria: 'Compras personales', subcategoria: 'Ropa' },
  { patron: /farmac|remedio|drugstore|punto farma/i, categoria: 'Salud y bienestar', subcategoria: 'Farmacia' },
  { patron: /consulta|nutri|m[eé]dic|odont/i, categoria: 'Salud y bienestar', subcategoria: 'Consultas y nutrición' },
  { patron: /f[uú]tbol|cancha/i, categoria: 'Salud y bienestar', subcategoria: 'Fútbol' },
  { patron: /pelu|barber/i, categoria: 'Salud y bienestar', subcategoria: 'Peluquería' },
  { patron: /p[aá]del/i, categoria: 'Hobbies, deporte y desarrollo', subcategoria: 'Pádel' },
  { patron: /rally/i, categoria: 'Hobbies, deporte y desarrollo', subcategoria: 'Rally' },
  { patron: /curso|libro|fiuna|tasaci/i, categoria: 'Hobbies, deporte y desarrollo', subcategoria: 'Cursos y libros' },
  { patron: /regalo|flores|florer|casamiento|cumple/i, categoria: 'Regalos y familia', subcategoria: 'Regalos' },
  { patron: /veterin|mascota/i, categoria: 'Regalos y familia', subcategoria: 'Mascotas' },
  { patron: /peaje|estacionam|mopc/i, categoria: 'Transporte', subcategoria: 'Estacionamiento y peajes' },
  { patron: /bolt|uber|muv/i, categoria: 'Transporte', subcategoria: 'Bolt y Uber' },
  { patron: /lavad|taller|mantenim.*auto|repuesto/i, categoria: 'Transporte', subcategoria: 'Mantenimiento y lavado' },
  { patron: /seguro/i, categoria: 'Transporte', subcategoria: 'Seguros' },
  { patron: /contador/i, categoria: 'Costos financieros e impuestos', subcategoria: 'Contador' },
  { patron: /cuota anual|mantenimiento|comisi/i, categoria: 'Costos financieros e impuestos', subcategoria: 'Cuotas anuales y mantenimiento' },
  { patron: /inter[eé]s/i, categoria: 'Costos financieros e impuestos', subcategoria: 'Intereses' },
  { patron: /ticketea|entrada|recital|cine|asuncionico/i, categoria: 'Salidas y vida social', subcategoria: 'Eventos y entradas' },
  { patron: /cena|bar\b|pizza|sushi|restaur|helado|vermut|propina/i, categoria: 'Salidas y vida social', subcategoria: 'Restaurantes y cenas' },
  { patron: /almuerzo|caf[eé]|empanada/i, categoria: 'Alimentación', subcategoria: 'Almuerzos y cafés' },
  { patron: /pedidos ya|delivery|monchis/i, categoria: 'Alimentación', subcategoria: 'Delivery' },
]

export function sugerirCategoria(texto: string, aprendidas: Record<string, { categoria: string; subcategoria?: string }> = {}) {
  const clave = texto.trim().toLowerCase()
  if (aprendidas[clave]) return aprendidas[clave]
  for (const r of REGLAS) if (r.patron.test(texto)) return { categoria: r.categoria, subcategoria: r.subcategoria }
  return null
}
