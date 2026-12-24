import Dexie, { type EntityTable } from 'dexie'
import type { Category, Report, Settings, Transaction } from '../types'

export class MiVidaDB extends Dexie {
  settings!: EntityTable<Settings, 'id'>
  categories!: EntityTable<Category, 'id'>
  transactions!: EntityTable<Transaction, 'id'>
  reports!: EntityTable<Report, 'id'>

  constructor() {
    super('mi-vida')
    this.version(1).stores({
      settings: 'id',
      categories: 'id, parentId, order',
      transactions: 'id, date, kind, categoryId, fundId, recurringId',
      recurrings: 'id',
      funds: 'id, order',
    })
    this.version(2).stores({ habits: 'id, order', habitLogs: 'id, habitId, date', goals: 'id, status', ideas: 'id, status, createdAt', reviews: 'id' })
    // v3: la app queda solo para dinero
    this.version(3).stores({
      transactions: 'id, date, kind, categoryId, fundId',
      recurrings: null,
      habits: null,
      habitLogs: null,
      goals: null,
      ideas: null,
      reviews: null,
      reports: 'id, date',
    })
    this.version(4).stores({ transactions: 'id, date, kind, categoryId', funds: null })
  }
}

export const db = new MiVidaDB()

/** Tablas con datos del usuario (los informes se leen de la nube y no entran en la copia) */
export const dataTables = () => [db.settings, db.categories, db.transactions]
