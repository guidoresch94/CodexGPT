import { ChevronRight, Settings as Gear, Upload } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useActions } from '../../app/actions'
import { go } from '../../app/router'
import type { AppData } from '../../db/hooks'
import { inMonth, level, monthView, NONE, sameDaysBefore, type MonthView } from '../../lib/calc'
import { daysBetween, fmtDay, fmtDayLong, fmtMonth, monthKey, monthRange, today, weekdayIndex } from '../../lib/dates'
import { money, money0, pct } from '../../lib/format'
import type { Report } from '../../types'
import { CountUp } from '../../components/Fx'
import { Card, CatIcon, cx, Delta, Empty, List, MonthSwitcher, SectionTitle, Sheet } from '../../components/ui'
import { TxRow } from '../finanzas/Movimientos'

export function Inicio({ data }: { data: AppData }) {
  const lastMonth = monthKey(data.until)
  const [month, setMonth] = useState(lastMonth)
  const m = useMemo(() => monthView(data, month), [data, month])
  const prev = useMemo(() => sameDaysBefore(data, m), [data, m])
  const stale = daysBetween(data.until, today())
  const report = data.reports[0]

  if (!data.transactions.length)
    return (
      <Empty icon="📄" text="Todavía no hay movimientos. Importá el extracto del banco y en un minuto ves en qué se va la plata.">
        <button onClick={() => go('importar')} className="mt-2 rounded-[14px] bg-accent px-5 py-3 text-[17px] font-semibold text-white">
          Importar extracto
        </button>
      </Empty>
    )

  return (
    <div>
      <Hero data={data} m={m} prev={prev} month={month} setMonth={setMonth} />

      {month === lastMonth && stale > 7 && (
        <button onClick={() => go('importar')} className="press mt-3 flex w-full items-center gap-3 rounded-[22px] bg-amber-500/15 p-4 text-left">
          <Upload size={22} className="shrink-0 text-amber-600 dark:text-amber-400" />
          <span className="flex-1">
            <span className="block text-[17px] font-semibold">Tus datos llegan al {fmtDay(data.until)}</span>
            <span className="block text-[15px] text-slate-600 dark:text-slate-300">Faltan {stale} días. Pasale el extracto a Claude en el chat o importalo acá.</span>
          </span>
          <ChevronRight size={20} className="text-slate-400" />
        </button>
      )}

      <div className="lg:grid lg:grid-cols-2 lg:gap-x-8">
        <div>
          <SectionTitle action={<button onClick={() => go('metas')} className="text-[15px] text-accent">Topes</button>}>En qué se fue</SectionTitle>
          <Categories data={data} m={m} prev={prev?.byRoot} />
        </div>
        <div>
          {report && <ReportCard r={report} />}
          <SectionTitle>Día a día</SectionTitle>
          <Calendar data={data} m={m} />
        </div>
      </div>
    </div>
  )
}

function Hero({ data, m, prev, month, setMonth }: { data: AppData; m: MonthView; prev: ReturnType<typeof sameDaysBefore>; month: string; setMonth: (k: string) => void }) {
  const over = m.budget > 0 && m.spent > m.budget
  const diff = prev ? m.spent - prev.spent : undefined
  const prevName = prev ? fmtMonth(prev.key).split(' ')[0] : ''
  const left = m.income - m.spent
  const room = m.budget - m.spent
  // Con la nómina ya cobrada importa lo que queda de ella; antes, lo que queda del tope
  const facts = [
    m.income > 0 ? { l: 'Entró', v: money0(m.income) } : { l: 'Tu sueldo', v: data.settings.monthlyIncome > 0 ? money0(data.settings.monthlyIncome) : 'Sin cargar' },
    { l: 'Tope del mes', v: m.budget > 0 ? money0(m.budget) : 'Sin tope' },
    m.income > 0 || m.budget <= 0 ? { l: left >= 0 ? 'Te quedó' : 'Gastaste de más', v: money0(Math.abs(left)) } : { l: room >= 0 ? 'Te queda del tope' : 'Sobre el tope', v: money0(Math.abs(room)) },
  ]
  return (
    <section className="-mx-4 -mt-2 overflow-hidden px-4 pt-[max(env(safe-area-inset-top),8px)] text-white lg:mx-0 lg:mt-2 lg:rounded-[28px] lg:px-7 lg:pt-3" style={{ background: over ? 'var(--field-over)' : 'var(--field)' }}>
      <div className="flex items-center justify-between">
        <MonthSwitcher value={month} min={monthKey(data.since)} max={monthKey(data.until)} onChange={setMonth} light />
        <button onClick={() => go('ajustes')} className="press -mr-2 grid h-11 w-11 place-items-center rounded-full" aria-label="Ajustes">
          <Gear size={22} />
        </button>
      </div>

      <p className="mt-3 text-[15px] text-white/85">{m.complete ? 'Gastaste' : `Gastaste hasta el ${fmtDay(m.covered ? `${m.key}-${String(m.covered).padStart(2, '0')}` : data.until)}`}</p>
      <p className="text-[clamp(44px,13vw,64px)] font-bold leading-none tracking-tight tabular-nums">
        <CountUp value={m.spent} format={money0} />
      </p>
      <p className="mt-2 max-w-[34ch] text-[15px] leading-snug text-white/90">
        {diff !== undefined && (
          <>
            {Math.abs(diff) < 1 ? 'Igual' : `${money0(Math.abs(diff))} ${diff > 0 ? 'más' : 'menos'}`} que en {prevName}
            {m.complete ? '. ' : ' a esta altura. '}
          </>
        )}
        {!m.complete && m.covered > 0 && `A este ritmo cerrás en unos ${money0(m.projected)}.`}
      </p>

      <Curve data={data} m={m} prevName={prevName} prevKey={prev?.key} />

      <div className="-mx-4 grid grid-cols-3 gap-px bg-white/15 lg:-mx-7">
        {facts.map((x) => (
          <div key={x.l} className="px-4 py-3 lg:px-7" style={{ background: over ? 'var(--field-over)' : 'var(--field)' }}>
            <p className="text-[20px] font-semibold leading-tight tabular-nums">{x.v}</p>
            <p className="text-[13px] leading-tight text-white/80">{x.l}</p>
          </div>
        ))}
      </div>
    </section>
  )
}

/** Gasto acumulado del mes contra el mes anterior, a sangre dentro de la portada */
function Curve({ data, m, prevKey, prevName }: { data: AppData; m: MonthView; prevKey?: string; prevName: string }) {
  const prevCum = useMemo(() => (prevKey ? monthView(data, prevKey).cumulative : []), [data, prevKey])
  const W = 400
  const H = 130
  const max = Math.max(1, ...m.cumulative, ...prevCum) * 1.06
  const x = (i: number) => (i / Math.max(1, m.days - 1)) * W
  const y = (v: number) => H - (Math.max(0, v) / max) * (H - 14)
  const line = (a: number[]) => a.map((v, i) => `${i ? 'L' : 'M'}${x(Math.min(i, m.days - 1)).toFixed(1)},${y(v).toFixed(1)}`).join('')
  const end = m.cumulative.length - 1
  if (end < 0) return <div className="h-6" />
  return (
    <div className="-mx-4 mt-4 lg:-mx-7">
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block h-[130px] w-full lg:h-[190px]" role="img" aria-label={`Gasto acumulado: ${money0(m.spent)}`}>
          <path d={`${line(m.cumulative)}L${x(end)},${H}L0,${H}Z`} fill="#fff" fillOpacity="0.22" />
          {prevCum.length > 1 && <path d={line(prevCum)} fill="none" stroke="#fff" strokeOpacity="0.65" strokeWidth="1.5" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />}
          <path d={line(m.cumulative)} fill="none" stroke="#fff" strokeWidth="3" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
        <span className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow" style={{ left: `${Math.min(98, (x(end) / W) * 100)}%`, top: `${(y(m.cumulative[end]) / H) * 100}%` }} />
      </div>
      <div className="flex justify-between px-4 pb-3 pt-1 text-[13px] text-white/80 lg:px-7">
        <span>1</span>
        {prevCum.length > 1 && <span>– – {prevName}</span>}
        <span>{m.days}</span>
      </div>
    </div>
  )
}

function Categories({ data, m, prev }: { data: AppData; m: MonthView; prev?: Map<string, number> }) {
  const { openCategory } = useActions()
  const [all, setAll] = useState(false)
  const rows = [...m.byRoot].filter(([, v]) => v > 0.5).sort((a, b) => b[1] - a[1])
  const total = rows.reduce((s, [, v]) => s + v, 0)
  if (!rows.length) return <Card className="text-[15px] text-slate-500">Sin gastos este mes.</Card>
  const open = (id: string) => (id === NONE ? go('movimientos', 'sin-clasificar') : openCategory(id))
  return (
    <div className="overflow-hidden rounded-[22px] bg-ios-card">
      <div className="flex h-5">
        {rows.map(([id, v]) => (
          <button key={id} onClick={() => open(id)} className="h-full border-r-2 border-ios-card last:border-0" style={{ width: `${(v / total) * 100}%`, background: data.catMap.get(id)?.color ?? '#8e8e93' }} aria-label={`${data.catMap.get(id)?.name ?? 'Sin clasificar'}: ${money(v)}`} />
        ))}
      </div>
      {rows.slice(0, all ? undefined : 6).map(([id, v]) => {
        const c = data.catMap.get(id)
        const lvl = level(v, c?.monthlyBudget ?? 0, c?.type === 'fijo')
        return (
          <button key={id} onClick={() => open(id)} className="flex w-full items-center gap-3 border-b border-ios-sep px-4 py-3 text-left last:border-0 active:bg-ios-fill">
            <CatIcon icon={c?.icon ?? '❓'} color={c?.color ?? '#8e8e93'} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[17px]">{c?.name ?? 'Sin clasificar'}</span>
              <span className={cx('block text-[13px]', lvl === 'over' ? 'text-red-600 dark:text-red-400' : lvl === 'warn' ? 'text-amber-600 dark:text-amber-400' : 'text-slate-500')}>
                {c?.monthlyBudget ? (lvl === 'over' ? `${money0(v - c.monthlyBudget)} sobre el tope` : `quedan ${money0(c.monthlyBudget - v)} del tope`) : `${pct((v / total) * 100)} del gasto`}
              </span>
            </span>
            <span className="text-right">
              <span className="block text-[17px] font-semibold tabular-nums">{money0(v)}</span>
              <Delta now={v} before={prev ? (prev.get(id) ?? 0) : undefined} className="block text-[13px]" />
            </span>
          </button>
        )
      })}
      {rows.length > 6 && (
        <button onClick={() => setAll(!all)} className="min-h-11 w-full text-[15px] text-accent">
          {all ? 'Ver menos' : `Ver las ${rows.length}`}
        </button>
      )}
    </div>
  )
}

/** Cada día pintado según cuánto se gastó; tocarlo muestra sus movimientos */
function Calendar({ data, m }: { data: AppData; m: MonthView }) {
  const { openTx } = useActions()
  const [day, setDay] = useState<string | null>(null)
  const { start } = monthRange(m.key)
  // Un gasto enorme no debe dejar pálido al resto: la escala llega al percentil 90
  const spentDays = m.perDay.filter((v) => v > 0).sort((a, b) => a - b)
  const top = spentDays[Math.floor(spentDays.length * 0.9)] ?? 1
  const free = m.perDay.slice(0, m.covered).filter((v) => v <= 0).length
  const txs = day ? inMonth(data.transactions, m.key).filter((t) => t.date === day) : []
  return (
    <Card>
      <div className="grid grid-cols-7 gap-1.5 text-center">
        {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => (
          <span key={d} className="text-[13px] text-slate-500">
            {d}
          </span>
        ))}
        {Array.from({ length: weekdayIndex(start) }, (_, i) => (
          <span key={`e${i}`} />
        ))}
        {m.perDay.map((v, i) => {
          const d = `${m.key}-${String(i + 1).padStart(2, '0')}`
          const known = i < m.covered && d >= data.since
          const k = v > 0 ? Math.min(1, v / top) : 0
          return (
            <button
              key={d}
              disabled={!known}
              onClick={() => setDay(d)}
              className={cx('press grid aspect-square place-items-center rounded-[10px] text-[15px] tabular-nums', !known ? 'text-slate-300 dark:text-slate-700' : k > 0.45 ? 'font-semibold text-white' : '', known && !k && 'ring-1 ring-inset ring-ios-sep')}
              style={known && k ? { background: `color-mix(in srgb, var(--field) ${Math.round(14 + k * 86)}%, var(--ios-card))` } : undefined}
              aria-label={`${fmtDayLong(d)}: ${known ? money(v) : 'sin datos'}`}
            >
              {i + 1}
            </button>
          )
        })}
      </div>
      <p className="mt-3 text-[15px] text-slate-500">
        {free} {free === 1 ? 'día' : 'días'} sin gastar. Cuanto más azul, más gastaste.
      </p>
      <Sheet open={!!day} onClose={() => setDay(null)} title={day ? fmtDayLong(day).replace(/^./, (c) => c.toUpperCase()) : ''}>
        {txs.length ? (
          <List>
            {txs.map((t) => (
              <TxRow
                key={t.id}
                t={t}
                data={data}
                onClick={() => {
                  setDay(null)
                  openTx(t)
                }}
              />
            ))}
          </List>
        ) : (
          <p className="py-6 text-center text-[17px] text-slate-500">Ese día no gastaste nada.</p>
        )}
      </Sheet>
    </Card>
  )
}

/** Lo último que Claude vio en tus extractos */
function ReportCard({ r }: { r: Report }) {
  return (
    <>
      <SectionTitle>Lo que vio Claude</SectionTitle>
      <Card>
        <p className="text-[20px] font-semibold leading-snug">{r.title}</p>
        <p className="mt-0.5 text-[13px] text-slate-500">
          Del {fmtDay(r.from)} al {fmtDay(r.to)}
        </p>
        <ul className="mt-3 space-y-2.5">
          {r.points.map((p, i) => (
            <li key={i} className="flex gap-3 text-[15px] leading-snug">
              <span className={cx('mt-[7px] h-2 w-2 shrink-0 rounded-full', p.tone === 'ojo' ? 'bg-red-500' : p.tone === 'bien' ? 'bg-emerald-500' : 'bg-slate-400')} />
              {p.text}
            </li>
          ))}
        </ul>
        {!!r.actions?.length && (
          <div className="mt-4 border-t border-ios-sep pt-3">
            <p className="text-[15px] font-semibold">Para este mes</p>
            <ol className="mt-1.5 list-decimal space-y-1.5 pl-5 text-[15px] leading-snug">
              {r.actions.map((a, i) => (
                <li key={i}>{a}</li>
              ))}
            </ol>
          </div>
        )}
      </Card>
    </>
  )
}
