import { liveQuery } from 'dexie'
import { useSyncExternalStore } from 'react'
import { dataTables, db } from './schema'
import { capability, inArtifact } from '../lib/platform'
import type { Category, Fund, Report, Settings, Transaction } from '../types'

/**
 * Copia en la nube (base de datos privada del artefacto de Claude).
 * IndexedDB es el almacén de trabajo; acá se refleja en documentos:
 *   data/users/<id>/config      → ajustes, categorías, ahorros
 *   data/users/<id>/tx-AAAA-MM  → movimientos de ese mes
 *   data/users/<id>/informes    → análisis escritos por Claude (la app solo los lee)
 * Cualquier otro documento se ignora y no se toca.
 */

interface DocRef {
  set(data: Record<string, unknown>): Promise<void>
  delete(): Promise<void>
}
interface Snap {
  id: string
  exists: boolean
  data(): Record<string, unknown> | undefined
}
interface Coll {
  doc(id: string): DocRef
  get(): Promise<{ docs: Snap[] }>
}
interface CloudDB {
  collection(path: string): Coll
}
interface UserCap {
  id(): Promise<string | null>
}

export type SyncStatus = 'local' | 'conectando' | 'guardado' | 'guardando' | 'error'

let status: SyncStatus = inArtifact() ? 'conectando' : 'local'
const listeners = new Set<() => void>()
const setStatus = (s: SyncStatus) => {
  status = s
  listeners.forEach((l) => l())
}
export const useSyncStatus = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => status,
  )

type Bodies = Map<string, Record<string, unknown>>

const byIdSort = <T extends { id: string }>(a: T[]) => [...a].sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0))
/** JSON con las claves ordenadas: el orden puede cambiar al ir y volver de la nube */
const stable = (v: unknown) => JSON.stringify(v, (_, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x))

function toBodies(settings: Settings[], categories: Category[], funds: Fund[], transactions: Transaction[]): Bodies {
  const out: Bodies = new Map()
  out.set('config', { v: 3, settings, categories: byIdSort(categories), funds: byIdSort(funds) })
  const months = new Map<string, Transaction[]>()
  for (const t of transactions) {
    const m = t.date.slice(0, 7)
    months.set(m, [...(months.get(m) ?? []), t])
  }
  for (const [m, items] of months) out.set(`tx-${m}`, { items: byIdSort(items) })
  return out
}

const localBodies = async () => toBodies(await db.settings.toArray(), await db.categories.toArray(), await db.funds.toArray(), await db.transactions.toArray())

let coll: Coll | null = null
/** Lo último que sabemos que hay en la nube, por documento */
const written = new Map<string, string>()

/** Conecta con la base de datos del artefacto. Devuelve true si hay nube. */
export async function connectCloud(): Promise<boolean> {
  if (!inArtifact()) return false
  const [cloud, user] = await Promise.all([capability<CloudDB>('db'), capability<UserCap>('user')])
  const uid = await user?.id().catch(() => null)
  if (!cloud || !uid) {
    setStatus('local')
    return false
  }
  coll = cloud.collection(`data/users/${uid}`)
  return true
}

export type PullResult = 'ok' | 'vacia' | 'error'

/** Trae los datos de la nube a IndexedDB. Con `onlyIfClean`, solo si acá no hay cambios sin subir. */
export async function pullFromCloud(onlyIfClean = false): Promise<PullResult> {
  if (!coll) return 'error'
  let docs: Map<string, Record<string, unknown>>
  try {
    const snap = await coll.get()
    docs = new Map(snap.docs.filter((d) => d.exists).map((d) => [d.id, d.data() ?? {}]))
  } catch {
    setStatus('error')
    return 'error'
  }
  const config = docs.get('config') as { settings?: Settings[]; categories?: Category[]; funds?: Fund[] } | undefined
  if (!config) return 'vacia'
  const transactions: Transaction[] = []
  for (const [id, body] of docs) if (id.startsWith('tx-')) transactions.push(...((body.items as Transaction[]) ?? []))
  const remote = toBodies(config.settings ?? [], config.categories ?? [], config.funds ?? [], transactions)
  const reports = ((docs.get('informes')?.items as Report[]) ?? []).filter((r) => r?.id && r.date)

  if (onlyIfClean) {
    const local = await localBodies()
    const dirty = pushing || local.size !== written.size || [...local].some(([id, b]) => written.get(id) !== stable(b))
    if (dirty) return 'ok'
  }
  await db.transaction('rw', [...dataTables(), db.reports], async () => {
    await Promise.all([...dataTables(), db.reports].map((t) => t.clear()))
    await db.settings.bulkPut(config.settings ?? [])
    await db.categories.bulkPut(config.categories ?? [])
    await db.funds.bulkPut(config.funds ?? [])
    await db.transactions.bulkPut(transactions)
    await db.reports.bulkPut(reports)
  })
  written.clear()
  for (const [id, body] of remote) written.set(id, stable(body))
  for (const id of docs.keys()) if (id.startsWith('tx-') && !written.has(id)) written.set(id, '')
  return 'ok'
}

let pushing = false
let again = false

async function push() {
  if (!coll) return
  if (pushing) {
    again = true
    return
  }
  pushing = true
  try {
    const bodies = await localBodies()
    // Sin configuración local no hay nada fiable que subir: nunca se vacía la nube
    if (!(bodies.get('config')?.settings as unknown[])?.length) return
    const changed = [...bodies].filter(([id, b]) => written.get(id) !== stable(b))
    const removed = [...written.keys()].filter((id) => !bodies.has(id))
    if (changed.length || removed.length) {
      setStatus('guardando')
      for (const [id, b] of changed) {
        await coll.doc(id).set(b)
        written.set(id, stable(b))
      }
      for (const id of removed) {
        await coll.doc(id).delete()
        written.delete(id)
      }
    }
    setStatus('guardado')
  } catch {
    setStatus('error')
  } finally {
    pushing = false
    if (again) {
      again = false
      void push()
    }
  }
}

/** Sube los cambios (agrupados) y, al volver a la app, trae lo que haya cambiado en otro lado */
export function startAutoSave() {
  if (!coll) return
  let timer: number | undefined
  let first = true
  liveQuery(() => Promise.all(dataTables().map((t) => t.toArray()))).subscribe(() => {
    window.clearTimeout(timer)
    timer = window.setTimeout(() => void push(), first ? 0 : 1000)
    first = false
  })
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void pullFromCloud(true)
  })
}
