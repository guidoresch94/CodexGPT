import type { Category, DateStr, Fund, ID, Settings, Transaction } from '../types'
import { addDaysISO, daysBetween, monthKey, monthRange, shiftMonth, today, weekdayIndex } from './dates'
import { merchantKeyOf, merchantLabel } from './importer'

// ── Básicos ─────────────────────────────────────────────────────────────

/** Lo que de verdad me cuesta un gasto (una devolución resta; si es compartido, solo mi parte) */
export const net = (t: Transaction) => (t.refund ? -t.amount : t.shared ? t.shared.myShare : t.amount)

/** Gasto del mes a mes: no incluye lo pagado desde un ahorro */
export const isSpend = (t: Transaction) => t.kind === 'gasto' && !t.fundId

export const byId = <T extends { id: ID }>(list: T[]) => new Map(list.map((x) => [x.id, x]))

export const sum = <T>(list: T[], f: (x: T) => number) => list.reduce((s, x) => s + f(x), 0)

/** Id de la categoría raíz (las subcategorías suman en su padre) */
export function rootId(id: ID | undefined, cats: Map<ID, Category>): ID | undefined {
  let c = id ? cats.get(id) : undefined
  let guard = 0
  while (c?.parentId && cats.has(c.parentId) && guard++ < 10) c = cats.get(c.parentId)
  return c?.id ?? id
}

export const NONE = 'sin-categoria'

export const inMonth = (txs: Transaction[], key: string) => txs.filter((t) => t.date.slice(0, 7) === key)

/** Primer y último día con movimientos (los de fecha futura no cuentan) */
export function dataSpan(txs: Transaction[]): { since: DateStr; until: DateStr } {
  const now = today()
  let since = ''
  let until = ''
  for (const t of txs) {
    if (t.date > now) continue
    if (!since || t.date < since) since = t.date
    if (t.date > until) until = t.date
  }
  return { since: since || now, until: until || now }
}

/** Meses con datos, del más viejo al más nuevo */
export function monthsWithData(since: DateStr, until: DateStr) {
  const out: string[] = []
  for (let k = monthKey(since); k <= monthKey(until) && out.length < 240; k = shiftMonth(k, 1)) out.push(k)
  return out
}

function group(txs: Transaction[], key: (t: Transaction) => string) {
  const out = new Map<string, number>()
  for (const t of txs) out.set(key(t), (out.get(key(t)) ?? 0) + net(t))
  return out
}

export const spentByRoot = (txs: Transaction[], cats: Map<ID, Category>) => group(txs.filter(isSpend), (t) => rootId(t.categoryId, cats) ?? NONE)

export type Level = 'ok' | 'warn' | 'over'
export const level = (spent: number, budget: number, fixed = false): Level => {
  if (budget <= 0) return 'ok'
  if (spent > budget + 0.5) return 'over'
  return !fixed && spent / budget >= 0.8 ? 'warn' : 'ok'
}

export const spendCats = (cats: Category[]) => cats.filter((c) => !c.parentId && !c.archived && c.type !== 'ingreso')

// ── Vista de un mes ─────────────────────────────────────────────────────

interface Ctx {
  transactions: Transaction[]
  categories: Category[]
  catMap: Map<ID, Category>
  settings: Settings
  since: DateStr
  until: DateStr
}

/** Un gasto grande suelto no se extrapola al resto del mes */
const ONE_OFF = 100

export function monthView(d: Ctx, key: string) {
  const { days, start, end } = monthRange(key)
  const txs = inMonth(d.transactions, key)
  const spend = txs.filter(isSpend)
  const spent = sum(spend, net)
  const income = sum(txs.filter((t) => t.kind === 'ingreso'), (t) => t.amount)
  const saved = sum(txs.filter((t) => t.kind === 'transferencia'), (t) => t.amount)
  const fromFunds = sum(txs.filter((t) => t.kind === 'gasto' && t.fundId), net)
  const byRoot = spentByRoot(txs, d.catMap)

  // Días del mes cubiertos por los datos
  const last = d.until < end ? d.until : end
  const covered = last < start ? 0 : daysBetween(start, last) + 1
  const complete = covered >= days
  const roots = spendCats(d.categories)
  const budget = sum(roots, (c) => c.monthlyBudget)
  const typeOf = (id: string) => d.catMap.get(id)?.type

  let fixedSpent = 0
  let variableSpent = 0
  for (const [id, v] of byRoot) {
    if (typeOf(id) === 'fijo') fixedSpent += v
    else variableSpent += v
  }
  const everyday = sum(spend.filter((t) => typeOf(rootId(t.categoryId, d.catMap) ?? '') !== 'fijo' && Math.abs(net(t)) < ONE_OFF), net)
  // Un fijo que todavía no se cobró este mes se espera por lo que costó el mes pasado
  const before = spentByRoot(inMonth(d.transactions, shiftMonth(key, -1)), d.catMap)
  const fixedPending = sum(roots.filter((c) => c.type === 'fijo' && !((byRoot.get(c.id) ?? 0) > 0)), (c) => Math.max(0, before.get(c.id) ?? 0))
  const projected = complete || covered === 0 ? spent : spent + fixedPending + (everyday / covered) * (days - covered)

  // Acumulado día a día
  const perDay = new Array(days + 1).fill(0)
  for (const t of spend) perDay[Number(t.date.slice(8, 10))] += net(t)
  const cumulative: number[] = []
  let acc = 0
  for (let i = 1; i <= covered; i++) cumulative.push((acc += perDay[i]))

  const housing = sum(roots.filter((c) => c.housing), (c) => byRoot.get(c.id) ?? 0)
  return { key, days, covered, complete, spent, income, saved, fromFunds, budget, byRoot, fixedSpent, variableSpent, projected, perDay: perDay.slice(1) as number[], cumulative, housing, count: spend.length }
}
export type MonthView = ReturnType<typeof monthView>

/** Gasto del mes anterior hasta el mismo día, para comparar en igualdad */
export function sameDaysBefore(d: Ctx, m: MonthView) {
  const prevKey = shiftMonth(m.key, -1)
  const prevRange = monthRange(prevKey)
  if (d.since > addDaysISO(prevRange.start, 2)) return undefined
  const txs = inMonth(d.transactions, prevKey).filter((t) => m.complete || Number(t.date.slice(8, 10)) <= m.covered)
  return { key: prevKey, spent: sum(txs.filter(isSpend), net), byRoot: spentByRoot(txs, d.catMap) }
}

/** Gasto medio al mes por categoría, repartiendo todo lo registrado entre los días cubiertos */
export function monthlyAverage(d: Ctx) {
  const covered = daysBetween(d.since, d.until) + 1
  const months = Math.max(1, covered / 30.44)
  const out = new Map<string, number>()
  for (const [id, v] of spentByRoot(d.transactions, d.catMap)) out.set(id, v / months)
  return { months, covered, byRoot: out }
}

// ── Análisis ────────────────────────────────────────────────────────────

export interface MerchantRow {
  key: string
  label: string
  total: number
  count: number
  categoryId?: ID
}

export function merchants(txs: Transaction[]): MerchantRow[] {
  const out = new Map<string, MerchantRow & { labels: Map<string, number> }>()
  for (const t of txs) {
    if (!isSpend(t) || t.refund) continue
    const key = merchantKeyOf(t)
    const r = out.get(key) ?? { key, label: '', total: 0, count: 0, categoryId: t.categoryId, labels: new Map() }
    r.total += net(t)
    r.count++
    const l = merchantLabel(t)
    if (l) r.labels.set(l, (r.labels.get(l) ?? 0) + 1)
    out.set(key, r)
  }
  return [...out.values()]
    .map(({ labels, ...r }) => ({ ...r, label: [...labels].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'Sin nombre' }))
    .sort((a, b) => b.total - a.total)
}

/** Gastos chicos: los que no se notan de a uno */
export function smallSpends(txs: Transaction[], max: number) {
  const list = txs.filter((t) => isSpend(t) && !t.refund && net(t) <= max)
  return { list, total: sum(list, net), count: list.length }
}

/** Media por día de la semana (lunes = 0), sin los gastos grandes sueltos */
export function weekdayAverage(txs: Transaction[], from: DateStr, to: DateStr) {
  const total = new Array(7).fill(0)
  const n = new Array(7).fill(0)
  for (let d = from; d <= to; d = addDaysISO(d, 1)) n[weekdayIndex(d)]++
  for (const t of txs) if (isSpend(t) && t.date >= from && t.date <= to && net(t) < ONE_OFF) total[weekdayIndex(t.date)] += net(t)
  return total.map((v, i) => (n[i] ? v / n[i] : 0))
}

export interface Subscription {
  key: string
  label: string
  monthly: number
  last: DateStr
  months: number
  categoryId?: ID
}

/** Cuotas: domiciliaciones, o un mismo cobro una vez al mes en meses distintos y por un importe parecido */
export function subscriptions(txs: Transaction[]): Subscription[] {
  const groups = new Map<string, Transaction[]>()
  for (const t of txs) {
    if (!isSpend(t) || t.refund || !t.merchant) continue
    const k = merchantKeyOf(t)
    if (k === 'efectivo' || k.startsWith('bizum') || k.startsWith('transferencia')) continue
    groups.set(k, [...(groups.get(k) ?? []), t])
  }
  const out: Subscription[] = []
  for (const [key, list] of groups) {
    const months = new Set(list.map((t) => t.date.slice(0, 7))).size
    const amounts = list.map(net)
    const stable = Math.max(...amounts) - Math.min(...amounts) <= Math.max(1, Math.min(...amounts) * 0.1)
    const direct = key.startsWith('adeudo')
    if (!(direct || (months >= 2 && list.length === months && stable && Math.min(...amounts) >= 3))) continue
    const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date))
    out.push({ key, label: merchantLabel(sorted[sorted.length - 1]), monthly: sum(list, net) / months, last: sorted[sorted.length - 1].date, months, categoryId: list[0].categoryId })
  }
  return out.sort((a, b) => b.monthly - a.monthly)
}

// ── Ahorros ─────────────────────────────────────────────────────────────

export function fundBalance(fund: Fund, txs: Transaction[]) {
  let b = fund.initialBalance
  for (const t of txs) {
    if (t.fundId !== fund.id) continue
    if (t.kind === 'transferencia') b += t.amount
    else if (t.kind === 'gasto') b -= net(t)
  }
  return b
}

/** Aporte mensual necesario para llegar a la meta en la fecha */
export function monthlyNeeded(fund: Fund, balance: number) {
  if (!fund.target || !fund.deadline) return undefined
  const left = fund.target - balance
  if (left <= 0) return 0
  return left / Math.max(1, Math.ceil(daysBetween(today(), fund.deadline) / 30.44))
}

/** Lo que tus topes dejan libre cada mes frente a lo que piden tus metas de ahorro */
export function savingsPlan(cats: Category[], funds: Fund[], txs: Transaction[], income: number) {
  const free = income - sum(spendCats(cats), (c) => c.monthlyBudget)
  const needed = sum(funds.filter((f) => !f.archived), (f) => monthlyNeeded(f, fundBalance(f, txs)) ?? 0)
  return { free, needed }
}

/** Categorías ordenadas por uso reciente (para el alta rápida) */
export function usageRank(txs: Transaction[], until: DateStr) {
  const from = addDaysISO(until, -60)
  const out = new Map<ID, number>()
  for (const t of txs) if (t.date >= from && t.categoryId) out.set(t.categoryId, (out.get(t.categoryId) ?? 0) + 1)
  return out
}
