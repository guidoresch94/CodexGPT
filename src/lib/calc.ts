import type { Category, DateStr, ID, Settings, Transaction } from '../types'
import { addDaysISO, daysBetween, monthKey, monthRange, shiftMonth, today } from './dates'
import { merchantKeyOf, merchantLabel } from './importer'

// ── Básicos ─────────────────────────────────────────────────────────────

/** Lo que de verdad me cuesta un gasto (una devolución resta; si es compartido, solo mi parte) */
export const net = (t: Transaction) => (t.refund ? -t.amount : t.shared ? t.shared.myShare : t.amount)

export const isSpend = (t: Transaction) => t.kind === 'gasto'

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

export type Group = 'fijo' | 'variable' | 'puntual'
export const groupOf = (c?: Category): Group => (c?.type === 'fijo' || c?.type === 'puntual' ? c.type : 'variable')

export function monthView(d: Ctx, key: string) {
  const { days, start, end } = monthRange(key)
  const txs = inMonth(d.transactions, key)
  const spend = txs.filter(isSpend)
  const byRoot = spentByRoot(txs, d.catMap)
  const group = (t: Transaction) => groupOf(d.catMap.get(rootId(t.categoryId, d.catMap) ?? ''))
  const totals: Record<Group, number> = { fijo: 0, variable: 0, puntual: 0 }
  const perDay = new Array<number>(days).fill(0)
  for (const t of spend) {
    totals[group(t)] += net(t)
    if (group(t) === 'variable') perDay[Number(t.date.slice(8, 10)) - 1] += net(t)
  }
  const last = d.until < end ? d.until : end
  const covered = last < start ? 0 : daysBetween(start, last) + 1
  return {
    key,
    days,
    covered,
    complete: covered >= days,
    byRoot,
    totals,
    /** Solo el día a día */
    perDay,
    spent: sum(spend, net),
    income: sum(txs.filter((t) => t.kind === 'ingreso'), (t) => t.amount),
    invested: sum(txs.filter((t) => t.kind === 'inversion'), (t) => t.amount),
  }
}
export type MonthView = ReturnType<typeof monthView>

/**
 * «Hoy podés gastar»: lo que queda del límite repartido entre los días que faltan, contando hoy.
 * Lo que ya gastaste hoy sale de la parte de hoy, no de la de los demás días.
 */
export function todayView(d: Ctx, now: DateStr = today()) {
  const m = monthView(d, monthKey(now))
  const limit = d.settings.dayLimit
  const day = Number(now.slice(8, 10))
  const daysLeft = m.days - day + 1
  const spentToday = m.perDay[day - 1]
  const left = limit - m.totals.variable
  const share = (left + spentToday) / daysLeft
  return {
    limit,
    day,
    daysLeft,
    left,
    spentToday,
    today: share - spentToday,
    /** Desde mañana, si hoy no gastás más */
    tomorrow: daysLeft > 1 ? left / (daysLeft - 1) : 0,
    /** Cuánto del límite tocaría haber gastado a esta altura */
    pace: (limit * day) / m.days,
  }
}

/** Gasto medio al mes por categoría, repartiendo todo lo registrado entre los días cubiertos */
export function monthlyAverage(d: Ctx) {
  const months = Math.max(1, (daysBetween(d.since, d.until) + 1) / 30.44)
  const out = new Map<string, number>()
  for (const [id, v] of spentByRoot(d.transactions, d.catMap)) out.set(id, v / months)
  return out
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

// ── Plata ───────────────────────────────────────────────────────────────

/** Banco, invertido y total. El banco sale del último saldo del extracto. */
export function wealth(d: Ctx) {
  const balances = d.settings.balances ?? []
  const last = balances[balances.length - 1]
  const moves = d.transactions.filter((t) => t.kind === 'inversion').sort((a, b) => (a.date < b.date ? -1 : 1))
  const put = sum(moves, (t) => t.amount)
  const v = d.settings.investValue
  // Lo aportado después de cargar el valor se suma aparte
  const value = v ? v.amount + sum(moves.filter((t) => t.date > v.date), (t) => t.amount) : put
  return { bank: last?.b ?? 0, bankDate: last?.d, put, value, total: (last?.b ?? 0) + value, moves }
}

/** Banco + aportado, día por día */
export function wealthSeries(d: Ctx) {
  const balances = d.settings.balances ?? []
  if (balances.length < 2) return []
  const moves = d.transactions.filter((t) => t.kind === 'inversion')
  const out: { d: DateStr; bank: number; invested: number }[] = []
  let i = 0
  for (let day = balances[0].d; day <= balances[balances.length - 1].d; day = addDaysISO(day, 1)) {
    while (i + 1 < balances.length && balances[i + 1].d <= day) i++
    out.push({ d: day, bank: balances[i].b, invested: 0 })
  }
  // Entra a lo invertido el mismo día en que sale del banco
  for (const t of moves) {
    const at = out.findIndex((x) => x.d >= (t.posted ?? t.date))
    if (at >= 0) for (let k = at; k < out.length; k++) out[k].invested += t.amount
  }
  return out
}

/** Lo fijo de un mes normal: por categoría, lo más alto de los dos últimos meses */
export function fixedMonthly(d: Ctx) {
  const last = monthKey(d.until)
  const a = spentByRoot(inMonth(d.transactions, last), d.catMap)
  const b = spentByRoot(inMonth(d.transactions, shiftMonth(last, -1)), d.catMap)
  return d.categories
    .filter((c) => c.type === 'fijo' && !c.parentId && !c.archived)
    .map((c) => ({ c, amount: Math.max(a.get(c.id) ?? 0, b.get(c.id) ?? 0) }))
    .filter((x) => x.amount > 0)
}

/** Categorías ordenadas por uso reciente (para el alta rápida) */
export function usageRank(txs: Transaction[], until: DateStr) {
  const from = addDaysISO(until, -60)
  const out = new Map<ID, number>()
  for (const t of txs) if (t.date >= from && t.categoryId) out.set(t.categoryId, (out.get(t.categoryId) ?? 0) + 1)
  return out
}
