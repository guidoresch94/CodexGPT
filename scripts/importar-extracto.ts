/**
 * Suma un extracto del banco a los datos del artefacto, con las mismas reglas que la app.
 * Lo usa Claude cuando Guido le pasa el Excel en el chat. No sube nada: deja los documentos listos.
 *
 *   npx tsx scripts/importar-extracto.ts <extracto.xlsx|csv> <datos-actuales.json> <carpeta-salida> [decisiones.json]
 *
 * datos-actuales.json: { "config": {...}, "tx-2026-10": {...}, ... } (los documentos de data/users/<uid>)
 * decisiones.json:     { "<clave de comercio>": { "categoria": "<id>|ignorar", "nota": "…" } }
 * Los archivos con datos del banco van siempre fuera del repo.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { mergeBalances, planImport } from '../src/db/importTx'
import { classifyRows, isAlreadyImported, parseBankRows } from '../src/lib/importer'
import { readSpreadsheet } from '../src/lib/xlsx'
import type { Category, Settings, Transaction } from '../src/types'

const [file, dataFile, out, decisionsFile] = process.argv.slice(2)
if (!file || !dataFile || !out) throw new Error('Uso: importar-extracto.ts <extracto> <datos.json> <salida> [decisiones.json]')

const docs = JSON.parse(readFileSync(dataFile, 'utf8')) as Record<string, Record<string, unknown>>
const config = docs.config as { settings: Settings[]; categories: Category[] }
const existing = Object.entries(docs).flatMap(([id, d]) => (id.startsWith('tx-') ? (d.items as Transaction[]) : []))
const decisions = decisionsFile ? (JSON.parse(readFileSync(decisionsFile, 'utf8')) as Record<string, { categoria?: string; nota?: string }>) : {}

const bytes = readFileSync(file)
const bank = parseBankRows(readSpreadsheet(new Uint8Array(bytes).buffer))
const items = classifyRows(bank, config.categories, config.settings[0].merchantRules ?? {}, existing)
const plan = planImport(
  items,
  {
    byKey: Object.fromEntries(Object.entries(decisions).filter(([, d]) => d.categoria).map(([k, d]) => [k, d.categoria])),
    forceImport: new Set(),
    notes: Object.fromEntries(Object.entries(decisions).filter(([, d]) => d.nota).map(([k, d]) => [k, d.nota!])),
  },
  config.settings[0].merchantRules,
)

const merges = new Map(plan.merges.map((m) => [m.id, m]))
const all = [...existing.map((t) => ({ ...t, ...(merges.get(t.id) ?? {}) })), ...plan.txs]
const months = new Map<string, Transaction[]>()
for (const t of all) months.set(t.date.slice(0, 7), [...(months.get(t.date.slice(0, 7)) ?? []), t])

mkdirSync(out, { recursive: true })
// JSON.parse(JSON.stringify()) quita los campos undefined
const save = (id: string, body: unknown) => writeFileSync(join(out, `${id}.json`), JSON.stringify(body))
const changed: string[] = []
for (const [m, list] of months) {
  const id = `tx-${m}`
  const body = { items: list.sort((a, b) => (a.id < b.id ? -1 : 1)) }
  if (JSON.stringify(body) === JSON.stringify(docs[id])) continue
  if ((docs[id]?.items as unknown[] | undefined)?.length === list.length && !list.some((t) => merges.has(t.id))) continue
  save(id, body)
  changed.push(id)
}
save('config', { ...docs.config, settings: [{ ...config.settings[0], merchantRules: plan.rules, lastImport: new Date().toISOString().slice(0, 10), balances: mergeBalances(config.settings[0].balances, plan.balances) }] })

const dates = bank.map((b) => b.date).sort()
console.log(`Extracto: ${bank.length} movimientos, del ${dates[0]} al ${dates[dates.length - 1]}`)
console.log(`Nuevos ${plan.txs.length} · ya estaban ${items.filter(isAlreadyImported).length} · unidos ${plan.merges.length} · ignorados ${plan.ignored}`)
console.log(`Documentos: ${changed.join(', ')}${changed.length ? ', ' : ''}config`)

// Lo que conviene revisar antes de subir
const name = new Map(config.categories.map((c) => [c.id, c.name]))
const groups = new Map<string, { label: string; n: number; total: number; cat?: string; conf: string; ex: string }>()
for (const it of items) {
  if (isAlreadyImported(it) || it.duplicateOf || it.confidence === 'regla' || it.confidence === 'conocido') continue
  const g = groups.get(it.key) ?? { label: it.label, n: 0, total: 0, cat: decisions[it.key]?.categoria ?? it.categoryId, conf: decisions[it.key] ? 'decidido' : it.confidence, ex: `${it.row.date} ${it.row.concept} · ${it.row.detail}` }
  g.n++
  g.total += it.row.amount
  groups.set(it.key, g)
}
console.log(`\nPara revisar (${groups.size}):`)
for (const [k, g] of [...groups].sort((a, b) => a[1].total - b[1].total)) console.log(`${g.conf.padEnd(8)} | ${k} | ${g.n} | ${g.total.toFixed(2)} | ${name.get(g.cat ?? '') ?? g.cat ?? '—'} | ${g.ex}`)
