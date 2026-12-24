import { dataTables, db } from './schema'
import { ensureData } from './seed'
import type { Backup, Category, Transaction } from '../types'
import { net } from '../lib/calc'
import { capability } from '../lib/platform'
import { writeXlsx } from '../lib/xlsx'

export async function exportBackup(): Promise<Backup> {
  const [settings, categories, transactions, funds] = await Promise.all([db.settings.toArray(), db.categories.toArray(), db.transactions.toArray(), db.funds.toArray()])
  return { app: 'mi-vida', version: 3, exportedAt: new Date().toISOString(), settings, categories, transactions, funds }
}

export async function importBackup(data: Backup) {
  if (data?.app !== 'mi-vida' || !Array.isArray(data.categories) || !Array.isArray(data.transactions) || !data.settings?.length) throw new Error('El archivo no parece una copia de seguridad de esta app.')
  await db.transaction('rw', dataTables(), async () => {
    await Promise.all(dataTables().map((t) => t.clear()))
    await db.settings.bulkPut(data.settings)
    await db.categories.bulkPut(data.categories)
    await db.transactions.bulkPut(data.transactions)
    await db.funds.bulkPut(data.funds ?? [])
  })
  await ensureData()
}

interface Downloads {
  save(r: { filename: string; data: string | Uint8Array }): Promise<unknown>
}

/** Descarga un archivo (en el visor de Claude, a través de su diálogo de guardar) */
export async function download(filename: string, content: string | Uint8Array, type: string) {
  const cap = await capability<Downloads>('downloads')
  if (cap) {
    try {
      await cap.save({ filename, data: content })
      return true
    } catch {
      return false
    }
  }
  const blob = new Blob([content as BlobPart], { type })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return true
}

/** Excel (.xlsx) de movimientos ya clasificados */
export function transactionsXlsx(txs: Transaction[], cats: Map<string, Category>, fundName: (id?: string) => string) {
  const rows: (string | number)[][] = [['Fecha', 'Concepto del banco', 'Nota', 'Categoría', 'Tipo', 'Importe', 'Ahorro', 'Método de pago']]
  for (const t of [...txs].sort((a, b) => a.date.localeCompare(b.date))) {
    const signed = t.kind === 'ingreso' ? t.amount : t.kind === 'transferencia' ? -t.amount : -net(t)
    rows.push([
      t.date.split('-').reverse().join('/'),
      t.merchant ?? '',
      t.note ?? '',
      cats.get(t.categoryId ?? '')?.name ?? (t.kind === 'transferencia' ? 'Ahorro' : 'Sin clasificar'),
      t.refund ? 'devolución' : t.kind,
      Math.round(signed * 100) / 100,
      fundName(t.fundId),
      t.paymentMethod ?? '',
    ])
  }
  return writeXlsx(rows)
}
