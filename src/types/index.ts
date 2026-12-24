export type ID = string

/** Fecha en formato ISO corto: AAAA-MM-DD */
export type DateStr = string

export type CategoryType = 'fijo' | 'variable' | 'ingreso'

export interface Category {
  id: ID
  name: string
  icon: string // emoji
  color: string // hex
  parentId?: ID
  /** Tope mensual (0 = sin tope) */
  monthlyBudget: number
  type: CategoryType
  /** Cuenta para el % del sueldo en vivienda */
  housing?: boolean
  archived: boolean
  order: number
}

export type TxKind = 'gasto' | 'ingreso' | 'transferencia'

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
  /** transferencia → ahorro destino; gasto → pagado desde ese ahorro (no cuenta en los topes del mes) */
  fundId?: ID
  note?: string
  paymentMethod?: string
  shared?: SharedInfo
  /** Devolución (ej. Bizum recibido por una cena): resta del gasto de su categoría */
  refund?: boolean
  /** Texto original del banco y huella para no importar dos veces */
  merchant?: string
  importHash?: string
  createdAt: number
}

export interface Fund {
  id: ID
  name: string
  icon: string
  color: string
  target?: number
  deadline?: DateStr
  initialBalance: number
  note?: string
  archived: boolean
  order: number
}

export type Theme = 'oscuro' | 'claro' | 'sistema'

export interface Settings {
  id: 'main'
  monthlyIncome: number
  housingTarget: number // % máximo del sueldo en vivienda
  theme: Theme
  name: string
  paymentMethods: string[]
  dataVersion?: number
  /** Comercio normalizado → categoría (o 'ignorar'), aprendido al clasificar */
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
  funds: Fund[]
}
