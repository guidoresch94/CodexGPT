import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { db } from './schema'
import { DEFAULT_SETTINGS } from './seed'
import { byId, dataSpan } from '../lib/calc'
import type { Category, DateStr, ID, Report, Settings, Transaction } from '../types'

export interface AppData {
  settings: Settings
  categories: Category[]
  catMap: Map<ID, Category>
  transactions: Transaction[]
  reports: Report[]
  /** Primer y último día con movimientos: todo se calcula contra `until`, no contra hoy */
  since: DateStr
  until: DateStr
}

/** Todos los datos en vivo (el volumen es pequeño: cabe en memoria sin problema) */
export function useData(): AppData | undefined {
  const raw = useLiveQuery(async () => {
    const [settings, categories, transactions, reports] = await Promise.all([
      db.settings.get('main'),
      db.categories.orderBy('order').toArray(),
      db.transactions.orderBy('date').reverse().toArray(),
      db.reports.orderBy('date').reverse().toArray(),
    ])
    return { settings: { ...DEFAULT_SETTINGS, ...settings }, categories, transactions, reports }
  })
  return useMemo(() => (raw ? { ...raw, catMap: byId(raw.categories), ...dataSpan(raw.transactions) } : undefined), [raw])
}
