import Dexie, { type EntityTable } from 'dexie'

export type TipoCuenta = 'ahorro' | 'corriente' | 'efectivo' | 'tarjeta' | 'inversion'

export interface Cuenta {
  id: string
  nombre: string
  banco: string
  tipo: TipoCuenta
  moneda: 'PYG' | 'USD'
  liquida: boolean // cuenta para liquidez (caja de ahorro + fondo mutuo)
  operativa: boolean // de donde sale el dia a dia (flujo libre)
  cajaPrincipal?: boolean // donde entra el sueldo y desde donde se pagan las tarjetas
  restringida: boolean
  saldoInicial: number // positivo = activo; negativo = deuda (tarjetas)
  fechaSaldoInicial: string // YYYY-MM-DD
  activa: boolean
  orden: number
  // tarjetas
  diaVencimiento?: number
  principal?: boolean
  costoAnual?: number
  tan?: number
}

export type TipoMov = 'gasto' | 'ingreso' | 'transferencia' | 'reintegro' | 'ajuste'

export interface Movimiento {
  id?: number
  fecha: string // YYYY-MM-DD
  tipo: TipoMov
  cuentaId: string
  cuentaDestinoId?: string // transferencias
  monto: number // siempre positivo, salvo ajuste (con signo)
  comercio: string
  descripcion?: string
  categoria?: string
  subcategoria?: string
  etiquetas?: string[]
  compraCuotasId?: number
  cuotaNumero?: number
  recurrenteId?: string
  prestamoCuota?: number
  fueraDePresupuesto?: boolean
  origen: 'manual' | 'importado' | 'sistema'
  creado: number
}

export interface CompraCuotas {
  id?: number
  tarjetaId: string
  comercio: string
  categoria: string
  fechaCompra: string
  montoCuota: number
  cantidad: number
  primeraFacturacion: string // YYYY-MM-DD de la primera cuota
}

export interface CuotaPrestamo {
  id?: number
  prestamoId: string
  numero: number
  vencimiento: string
  capital: number
  interes: number
  iva: number
  pagada: boolean
}

export interface Prestamo {
  id: string
  entidad: string
  capital: number
  tasaAnual: number
  ivaSobreInteres: number
  cuentaDebitoId: string
}

export interface Recurrente {
  id: string
  nombre: string
  monto: number
  dia: number
  cuentaId: string
  categoria: string
  subcategoria?: string
  tipo: 'gasto' | 'transferencia'
  cuentaDestinoId?: string
  activo: boolean
  reintegroPct?: number // reintegro que devuelve la tarjeta (ej. 10%)
  pagoDesdeId?: string // si se cobra en una tarjeta: cuenta desde la que se paga esa tarjeta
}

export interface Presupuesto {
  id: string // 'total' o nombre de categoria
  monto: number
}

export interface Valoracion {
  id?: number
  cuentaId: string
  fecha: string
  valor: number
}

export interface Cierre {
  mes: string // YYYY-MM
  fecha: string
  patrimonio: number
  activos: number
  pasivos: number
  liquidez: number
  deudaConInteres: number
  cuotasPorFacturar: number
  gastoMes: number
  ingresoMes: number
  ahorroMes: number
}

export interface Config {
  clave: string
  valor: unknown
}

export const db = new Dexie('finanzas') as Dexie & {
  cuentas: EntityTable<Cuenta, 'id'>
  movimientos: EntityTable<Movimiento, 'id'>
  comprasCuotas: EntityTable<CompraCuotas, 'id'>
  prestamos: EntityTable<Prestamo, 'id'>
  cuotasPrestamo: EntityTable<CuotaPrestamo, 'id'>
  recurrentes: EntityTable<Recurrente, 'id'>
  presupuestos: EntityTable<Presupuesto, 'id'>
  valoraciones: EntityTable<Valoracion, 'id'>
  cierres: EntityTable<Cierre, 'mes'>
  config: EntityTable<Config, 'clave'>
}

db.version(1).stores({
  cuentas: 'id, tipo, orden',
  movimientos: '++id, fecha, tipo, cuentaId, cuentaDestinoId, categoria, compraCuotasId, recurrenteId',
  comprasCuotas: '++id, tarjetaId',
  prestamos: 'id',
  cuotasPrestamo: '++id, prestamoId, numero, vencimiento',
  recurrentes: 'id',
  presupuestos: 'id',
  valoraciones: '++id, cuentaId, fecha',
  cierres: 'mes',
  config: 'clave',
})

export const TABLAS = [
  'cuentas', 'movimientos', 'comprasCuotas', 'prestamos', 'cuotasPrestamo',
  'recurrentes', 'presupuestos', 'valoraciones', 'cierres', 'config',
] as const

export async function getConfig<T>(clave: string, def: T): Promise<T> {
  const c = await db.config.get(clave)
  return (c?.valor as T) ?? def
}
export async function setConfig(clave: string, valor: unknown) {
  await db.config.put({ clave, valor })
}
