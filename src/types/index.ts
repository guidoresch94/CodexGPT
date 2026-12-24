export type ID = string

/** Fecha en formato ISO corto: AAAA-MM-DD */
export type DateStr = string

/** variable = día a día (cuenta para el límite); puntual = casa, viajes: no pasa todos los meses */
export type CategoryType = 'fijo' | 'variable' | 'puntual' | 'ingreso'

export interface Category {
  id: ID
  name: string
  icon: string // emoji
  color: string // hex
  parentId?: ID
  /** Tope mensual (0 = sin tope) */
  monthlyBudget: number
  type: CategoryType
  archived: boolean
  order: number
}

/** inversion = plata que pasa a invertida; neutro = devolución de un gasto que ya figura en cero */
export type TxKind = 'gasto' | 'ingreso' | 'inversion' | 'neutro'

export interface SharedInfo {
  total: number
  myShare: number
}

export interface Transaction {
  id: ID
  date: DateStr
  /** Importe positivo. Para gastos compartidos es lo que pagué en total. */
  amount: number
  kind: TxKind
  categoryId?: ID
  note?: string
  paymentMethod?: string
  shared?: SharedInfo
  /** Devolución (ej. Bizum recibido por una cena): resta del gasto de su categoría */
  refund?: boolean
  /** Clasificado con dudas: aparece en «Para revisar» */
  pending?: boolean
  /** Texto original del banco y huella para no importar dos veces */
  merchant?: string
  importHash?: string
  /** Día en que salió del banco (inversiones: la tarjeta tarda unos días) */
  posted?: DateStr
  createdAt: number
}

export type Theme = 'oscuro' | 'claro' | 'sistema'

export interface Settings {
  id: 'main'
  monthlyIncome: number
  /** Límite mensual para el día a día (categorías «variable») */
  dayLimit: number
  /** Saldo del banco al cierre de cada día, según los extractos */
  balances?: { d: DateStr; b: number }[]
  /** Cuánto vale hoy lo invertido, si lo cargaste (si no, se usa lo aportado) */
  investValue?: { amount: number; date: DateStr }
  /** Meta de plata total */
  goal?: number
  theme: Theme
  paymentMethods: string[]
  dataVersion?: number
  /** Comercio normalizado → categoría (o 'ignorar' / 'inversion'), aprendido al clasificar */
  merchantRules?: Record<string, string>
  /** Fecha (AAAA-MM-DD) del último extracto importado */
  lastImport?: string
}

/** Análisis que Claude escribe al recibir un extracto. La app solo lo muestra. */
export interface Report {
  id: ID
  date: DateStr
  from: DateStr
  to: DateStr
  title: string
  points: { text: string; tone?: 'bien' | 'ojo' }[]
  actions?: string[]
}

export interface Backup {
  app: 'mi-vida'
  version: number
  exportedAt: string
  settings: Settings[]
  categories: Category[]
  transactions: Transaction[]
}
