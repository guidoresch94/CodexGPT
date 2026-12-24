import { db } from './schema'
import type { AppData } from './hooks'
import type { Classified } from '../lib/importer'
import { isAlreadyImported } from '../lib/importer'
import { today } from '../lib/dates'
import { uid } from '../lib/format'
import type { Transaction } from '../types'

export interface ImportChoice {
  /** Categoría elegida por grupo (clave de comercio) o 'ignorar' */
  byKey: Record<string, string | undefined>
  /** Hash de movimientos que, aunque parezcan duplicados, se importan igual */
  forceImport: Set<string>
  /** Nota por grupo (ej. «Cafetería») que se guarda en cada movimiento */
  notes?: Record<string, string>
}

/** Arma los movimientos nuevos, los que se unen con uno cargado a mano y las reglas aprendidas (sin guardar nada) */
export function planImport(items: Classified[], choice: ImportChoice, currentRules: Record<string, string> = {}) {
  const txs: Transaction[] = []
  const merges: { id: string; importHash: string; merchant: string }[] = []
  let ignored = 0
  for (const it of items) {
    if (isAlreadyImported(it)) continue
    const picked = choice.byKey[it.key] ?? (it.ignore ? 'ignorar' : undefined)
    if (picked === 'ignorar') {
      ignored++
      continue
    }
    // El detalle «Pago con tarjeta» / «Otros» no aporta nada: solo se guarda si dice algo (Bizum, adeudos…)
    const merchant = [it.row.concept, /^(pago con tarjeta|otros)$/i.test(it.row.detail.trim()) ? '' : it.row.detail].filter(Boolean).join(' · ')
    if (it.duplicateOf && !choice.forceImport.has(it.hash)) {
      merges.push({ id: it.duplicateOf.id, importHash: it.hash, merchant })
      continue
    }
    const categoryId = picked ?? it.categoryId
    const concept = it.row.concept.toLowerCase()
    const tx: Transaction = {
      id: uid(),
      date: it.row.date,
      amount: Math.abs(it.row.amount),
      kind: it.kind,
      categoryId,
      refund: it.refund || undefined,
      merchant,
      note: choice.notes?.[it.key]?.trim() || undefined,
      importHash: it.hash,
      paymentMethod: concept === 'bizum' ? 'Bizum' : it.isDebit ? 'Domiciliación' : /tarjeta/i.test(it.row.detail) ? 'Tarjeta' : undefined,
      createdAt: Date.now(),
    }
    txs.push(tx)
  }

  // Reglas aprendidas: la próxima vez, ese comercio se clasifica solo
  const rules = { ...currentRules }
  const learned = new Set<string>()
  for (const it of items) {
    const picked = choice.byKey[it.key] ?? (it.ignore ? 'ignorar' : it.categoryId)
    if (!picked || isAlreadyImported(it)) continue
    if (rules[it.key] !== picked) learned.add(it.key)
    rules[it.key] = picked
  }

  return { txs, merges, rules, ignored, learned: learned.size }
}

/** Guarda lo importado */
export async function commitImport(items: Classified[], choice: ImportChoice, data: AppData) {
  const plan = planImport(items, choice, data.settings.merchantRules)
  await db.transaction('rw', [db.transactions, db.settings], async () => {
    await db.transactions.bulkPut(plan.txs)
    for (const m of plan.merges) await db.transactions.update(m.id, { importHash: m.importHash, merchant: m.merchant })
    await db.settings.update('main', { merchantRules: plan.rules, lastImport: today() })
  })
  return { created: plan.txs.length, merged: plan.merges.length, ignored: plan.ignored, learned: plan.learned }
}

/** Guarda los movimientos que propuso la IA */
export async function saveDrafts(drafts: { date: string; amount: number; kind: 'gasto' | 'ingreso'; categoryId?: string; note: string; refund: boolean }[]) {
  const txs: Transaction[] = drafts.map((d) => ({ id: uid(), date: d.date, amount: d.amount, kind: d.kind, categoryId: d.categoryId, note: d.note || undefined, refund: d.refund || undefined, createdAt: Date.now() }))
  await db.transactions.bulkPut(txs)
  return txs.map((t) => t.id)
}
