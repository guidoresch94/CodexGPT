import { ChevronRight } from 'lucide-react'
import { useMemo, useState } from 'react'
import { go } from '../../app/router'
import type { AppData } from '../../db/hooks'
import { merchants, monthsWithData, monthView, smallSpends, subscriptions, sum, weekdayAverage } from '../../lib/calc'
import { daysBetween, fmtDay, fmtMonth, fmtMonthShort, monthRange, shiftMonth, monthKey } from '../../lib/dates'
import { money, money0, pct } from '../../lib/format'
import { Card, cx, Empty, List, PageHeader, SectionTitle } from '../../components/ui'

const DAYS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo']
const PLURAL = ['Los lunes', 'Los martes', 'Los miércoles', 'Los jueves', 'Los viernes', 'Los sábados', 'Los domingos']

export function Analisis({ data }: { data: AppData }) {
  const months = useMemo(() => monthsWithData(data.since, data.until).filter((k) => monthRange(k).end >= data.since), [data])
  const [period, setPeriod] = useState<string>('todo')
  const { from, to, txs } = useMemo(() => {
    const last = monthKey(data.until)
    const range = period === 'todo' ? { start: data.since, end: data.until } : period === '3m' ? { start: monthRange(shiftMonth(last, -2)).start, end: data.until } : monthRange(period)
    const from = range.start < data.since ? data.since : range.start
    const to = range.end > data.until ? data.until : range.end
    return { from, to, txs: data.transactions.filter((t) => t.date >= from && t.date <= to) }
  }, [data, period])

  if (!data.transactions.length)
    return (
      <>
        <PageHeader title="Análisis" />
        <Empty icon="📊" text="Cuando importes un extracto, acá vas a ver en qué comercios, días y cuotas se va la plata." />
      </>
    )

  const chips = [{ v: 'todo', l: 'Todo' }, ...(months.length > 3 ? [{ v: '3m', l: '3 meses' }] : []), ...[...months].reverse().map((k) => ({ v: k, l: fmtMonth(k).replace(/ \d+$/, '').replace(/^./, (c) => c.toUpperCase()) }))]
  return (
    <div>
      <PageHeader title="Análisis" />
      <div className="no-bar -mx-4 flex gap-2 overflow-x-auto px-4">
        {chips.map((c) => (
          <button key={c.v} onClick={() => setPeriod(c.v)} className={cx('press min-h-11 shrink-0 rounded-full px-4 text-[15px] font-medium', period === c.v ? 'bg-accent text-white dark:text-black' : 'bg-ios-card')}>
            {c.l}
          </button>
        ))}
      </div>
      <p className="mt-2 px-1 text-[13px] text-slate-500">
        Del {fmtDay(from)} al {fmtDay(to)}
      </p>

      <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-8">
        <div>
          <Months data={data} months={months} />
          <Small txs={txs} days={daysBetween(from, to) + 1} />
          <Weekdays txs={txs} from={from} to={to} />
        </div>
        <div>
          <Merchants data={data} txs={txs} />
          <Subs data={data} />
        </div>
      </div>
    </div>
  )
}

/** Fijo y variable por mes, con lo que entró como referencia */
function Months({ data, months }: { data: AppData; months: string[] }) {
  const rows = useMemo(() => months.slice(-12).map((k) => monthView(data, k)).filter((m) => m.covered > 3 && !(m.key === monthKey(data.since) && data.since > `${m.key}-20`)), [data, months])
  if (!rows.length) return null
  const max = Math.max(...rows.map((m) => Math.max(m.spent, m.income))) || 1
  return (
    <>
      <SectionTitle>Mes a mes</SectionTitle>
      <Card className="space-y-4">
        {rows.map((m) => (
          <div key={m.key}>
            <div className="flex items-baseline justify-between text-[15px]">
              <span className="first-letter:uppercase">
                {fmtMonthShort(m.key)}
                {!m.complete && <span className="text-slate-500"> hasta el {m.covered}</span>}
              </span>
              <span className="text-[17px] font-semibold tabular-nums">{money0(m.spent)}</span>
            </div>
            <div className="mt-1 flex h-7 overflow-hidden rounded-[8px] bg-ios-fill">
              <div style={{ width: `${(m.fixedSpent / max) * 100}%`, background: 'var(--field)' }} />
              <div className="bg-accent opacity-60" style={{ width: `${(m.variableSpent / max) * 100}%` }} />
            </div>
            <p className="mt-1 text-[13px] text-slate-500">
              {money0(m.fixedSpent)} fijo, {money0(m.variableSpent)} variable
              {m.income > 0 && `. Entraron ${money0(m.income)}: gastaste el ${pct((m.spent / m.income) * 100)}`}
            </p>
          </div>
        ))}
      </Card>
    </>
  )
}

/** El goteo: cuánto suman los pagos chicos, con el límite a elección */
function Small({ txs, days }: { txs: AppData['transactions']; days: number }) {
  const [max, setMax] = useState(5)
  const s = useMemo(() => smallSpends(txs, max), [txs, max])
  const perMonth = (s.total / Math.max(1, days)) * 30.44
  const top = useMemo(() => merchants(s.list).slice(0, 4), [s])
  return (
    <>
      <SectionTitle>El goteo</SectionTitle>
      <Card>
        <p className="text-[22px] font-semibold leading-snug">
          {s.count} pagos de {money0(max)} o menos suman {money0(s.total)}
        </p>
        <p className="mt-1 text-[15px] text-slate-500">
          Unos {money0(perMonth)} al mes, {money0(perMonth * 12)} al año.
        </p>
        <label className="mt-3 block">
          <span className="flex justify-between text-[13px] text-slate-500">
            <span>Contar pagos de hasta</span>
            <b className="text-[15px] text-slate-950 dark:text-white">{money0(max)}</b>
          </span>
          <input id="goteo" type="range" min={1} max={20} value={max} onChange={(e) => setMax(Number(e.target.value))} style={{ '--p': `${((max - 1) / 19) * 100}%` } as React.CSSProperties} />
        </label>
        <div className="mt-2 divide-y divide-ios-sep">
          {top.map((r) => (
            <button key={r.key} onClick={() => go('movimientos', `m:${r.key}`)} className="flex min-h-11 w-full items-center justify-between gap-3 text-left text-[15px]">
              <span className="truncate">{r.label}</span>
              <span className="shrink-0 tabular-nums text-slate-500">
                {r.count} × {money(r.total / r.count)}
              </span>
            </button>
          ))}
        </div>
      </Card>
    </>
  )
}

function Merchants({ data, txs }: { data: AppData; txs: AppData['transactions'] }) {
  const [all, setAll] = useState(false)
  const rows = useMemo(() => merchants(txs), [txs])
  if (!rows.length) return null
  const max = rows[0].total
  return (
    <>
      <SectionTitle>Dónde dejás la plata</SectionTitle>
      <List>
        {rows.slice(0, all ? 40 : 8).map((r) => (
          <button key={r.key} onClick={() => go('movimientos', `m:${r.key}`)} className="block w-full px-4 py-3 text-left active:bg-ios-fill">
            <span className="flex items-baseline gap-2">
              <span className="min-w-0 flex-1 truncate text-[17px]">{r.label}</span>
              <span className="text-[13px] text-slate-500">{r.count > 1 && `${r.count} veces`}</span>
              <span className="text-[17px] font-semibold tabular-nums">{money0(r.total)}</span>
            </span>
            <span className="mt-1.5 block h-2 rounded-full" style={{ width: `${Math.max(2, (r.total / max) * 100)}%`, background: data.catMap.get(r.categoryId ?? '')?.color ?? '#8e8e93' }} />
          </button>
        ))}
        {rows.length > 8 && (
          <button onClick={() => setAll(!all)} className="min-h-11 w-full text-[15px] text-accent">
            {all ? 'Ver menos' : 'Ver más comercios'}
          </button>
        )}
      </List>
    </>
  )
}

function Weekdays({ txs, from, to }: { txs: AppData['transactions']; from: string; to: string }) {
  const avg = useMemo(() => weekdayAverage(txs, from, to), [txs, from, to])
  if (daysBetween(from, to) < 13) return null
  const max = Math.max(1, ...avg)
  const hi = avg.indexOf(Math.max(...avg))
  const lo = avg.indexOf(Math.min(...avg))
  return (
    <>
      <SectionTitle>Qué días gastás</SectionTitle>
      <Card>
        <p className="text-[17px] font-semibold leading-snug">
          {PLURAL[hi]} se te van {money0(avg[hi])}; {PLURAL[lo].toLowerCase()}, {money0(avg[lo])}
        </p>
        <div className="mt-4 flex h-32 items-end gap-2">
          {avg.map((v, i) => (
            <div key={i} className="flex h-full flex-1 flex-col items-center justify-end" title={`${DAYS[i]}: ${money(v)} de media`}>
              <span className="text-[13px] tabular-nums text-slate-500">{Math.round(v)}</span>
              <span className={cx('mt-1 w-full rounded-t-[6px]', i === hi ? 'bg-accent' : 'bg-accent/35')} style={{ height: `${(v / max) * 70}%` }} />
              <span className="pt-1 text-[13px] text-slate-500">{'LMXJVSD'[i]}</span>
            </div>
          ))}
        </div>
        <p className="mt-2 text-[13px] text-slate-500">Euros de media por día, sin contar gastos sueltos de más de € 100.</p>
      </Card>
    </>
  )
}

function Subs({ data }: { data: AppData }) {
  const subs = useMemo(() => subscriptions(data.transactions), [data])
  if (!subs.length) return null
  const total = sum(subs, (s) => s.monthly)
  return (
    <>
      <SectionTitle>Cuotas que se repiten</SectionTitle>
      <div className="overflow-hidden rounded-[22px] bg-ios-card">
        <p className="px-4 pb-3 pt-4">
          <span className="block text-[22px] font-semibold leading-snug">{money0(total)} al mes en piloto automático</span>
          <span className="block text-[15px] text-slate-500">{money0(total * 12)} al año</span>
        </p>
        {subs.map((s) => (
          <button key={s.key} onClick={() => go('movimientos', `m:${s.key}`)} className="flex w-full items-center gap-3 border-t border-ios-sep px-4 py-3 text-left active:bg-ios-fill">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[17px]">{s.label}</span>
              <span className="block text-[13px] text-slate-500">último cobro el {fmtDay(s.last)}</span>
            </span>
            <span className="text-right">
              <span className="block text-[17px] font-semibold tabular-nums">{money(s.monthly)}</span>
              <span className="block text-[13px] tabular-nums text-slate-500">{money0(s.monthly * 12)}/año</span>
            </span>
            <ChevronRight size={18} className="text-slate-400" />
          </button>
        ))}
      </div>
    </>
  )
}
