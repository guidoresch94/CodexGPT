import { dataTables, db } from './schema'
import type { Category, Settings } from '../types'

export const DATA_VERSION = 5

export const DEFAULT_SETTINGS: Settings = {
  id: 'main',
  monthlyIncome: 0,
  housingTarget: 40,
  theme: 'sistema',
  name: '',
  paymentMethods: ['Tarjeta', 'Bizum', 'Efectivo'],
  dataVersion: DATA_VERSION,
}

/** Categorías de partida para una app vacía; todo se edita después */
const CATS: Omit<Category, 'archived' | 'order'>[] = [
  { id: 'alquiler', name: 'Alquiler', icon: '🏠', color: '#5856d6', monthlyBudget: 0, type: 'fijo', housing: true },
  { id: 'suministros', name: 'Suministros', icon: '💡', color: '#ffcc00', monthlyBudget: 0, type: 'fijo', housing: true },
  { id: 'suscripciones', name: 'Suscripciones', icon: '💳', color: '#ff3b30', monthlyBudget: 0, type: 'fijo' },
  { id: 'super', name: 'Supermercado', icon: '🛒', color: '#30b0c7', monthlyBudget: 0, type: 'variable' },
  { id: 'restaurantes', name: 'Restaurantes y salidas', icon: '🍻', color: '#34c759', monthlyBudget: 0, type: 'variable' },
  { id: 'transporte', name: 'Transporte', icon: '🚲', color: '#007aff', monthlyBudget: 0, type: 'variable' },
  { id: 'compras', name: 'Compras', icon: '🎁', color: '#ff9500', monthlyBudget: 0, type: 'variable' },
  { id: 'salud', name: 'Salud', icon: '🩺', color: '#ff2d55', monthlyBudget: 0, type: 'variable' },
  { id: 'viajes', name: 'Viajes', icon: '✈️', color: '#af52de', monthlyBudget: 0, type: 'variable' },
  { id: 'nomina', name: 'Nómina', icon: '💼', color: '#34c759', monthlyBudget: 0, type: 'ingreso' },
  { id: 'otros-ingresos', name: 'Otros ingresos', icon: '💶', color: '#a2845e', monthlyBudget: 0, type: 'ingreso' },
]

/** Deja la app con las categorías de partida y sin movimientos */
export async function resetAll() {
  await db.transaction('rw', [...dataTables(), db.reports], async () => {
    await Promise.all([...dataTables(), db.reports].map((t) => t.clear()))
    await db.settings.put(DEFAULT_SETTINGS)
    await db.categories.bulkPut(CATS.map((c, i) => ({ ...c, archived: false, order: i })))
  })
}

export async function ensureData() {
  const s = await db.settings.get('main')
  if (!s) return resetAll()
  if ((s.dataVersion ?? 1) >= DATA_VERSION) return
  // v5: solo dinero. Fuera los movimientos de ejemplo y los tipos de categoría que ya no existen.
  await db.transaction('rw', dataTables(), async () => {
    const samples = (await db.transactions.toArray()).filter((t) => (t as { sample?: boolean }).sample).map((t) => t.id)
    await db.transactions.bulkDelete(samples)
    const old = (await db.categories.toArray()).filter((c) => (c.type as string) === 'ahorro').map((c) => c.id)
    await db.categories.bulkDelete(old)
    await db.settings.update('main', { dataVersion: DATA_VERSION })
  })
}
