import { Settings as Gear, Upload } from 'lucide-react'
import { useMemo, useRef, useState, type PointerEvent } from 'react'
import { useActions } from '../../app/actions'
import { go } from '../../app/router'
import type { AppData } from '../../db/hooks'
import { inMonth, isSpend, monthView, net, spendCats, sum, todayView } from '../../lib/calc'
import { addDaysISO, daysBetween, fmtDay, fmtDayLong, fmtMonth, monthKey, today } from '../../lib/dates'
import { money, money0 } from '../../lib/format'
import { CountUp } from '../../components/Fx'
import { TxRow } from '../../components/TxRow'
import { cx, List, SectionTitle } from '../../components/ui'
import { Revisar } from './Revisar'

export function Hoy({ data }: { data: AppData }) {
  const { openTx, openCargar } = useActions()
  const now = today()
  const stale = daysBetween(data.until, now)
  const last = useMemo(() => {
    const days = [...new Set(data.transactions.map((t) => t.date))].slice(0, 2)
    return days.map((d) => ({ d, list: data.transactions.filter((t) => t.date === d) }))
  }, [data.transactions])
  const report = data.reports[0]

  return (
    <div>
      <Portada data={data} now={now} />

      {!data.transactions.length ? (
        <button onClick={openCargar} className="press mt-4 w-full rounded-[22px] bg-ios-card p-5 text-left">
          <span className="block font-display text-[22px] font-bold">Empezá con tu extracto</span>
          <span className="block text-[16px] text-slate-500">Pegá las filas del banco y en un minuto ves en qué se va la plata.</span>
        </button>
      ) : (
        stale > 3 && (
          <button onClick={openCargar} className="press mt-4 flex w-full items-center gap-3 rounded-[22px] bg-amber-500/15 p-4 text-left">
            <Upload size={22} className="shrink-0 text-amber-700 dark:text-amber-400" />
            <span>
              <span className="block text-[17px] font-semibold">Tus datos llegan al {fmtDay(data.until)}</span>
              <span className="block text-[15px] text-slate-600 dark:text-slate-300">Pasale el extracto a Claude en el chat o pegalo acá.</span>
            </span>
          </button>
        )
      )}

      <div className="lg:grid lg:grid-cols-2 lg:gap-x-8">
        <div>
          <Revisar data={data} />
          <Topes data={data} now={now} />
        </div>
        <div>
          {last.length > 0 && (
            <>
              <SectionTitle action={<button onClick={() => go('gastos')} className="min-h-11 px-1 text-[16px] font-medium text-accent">Ver todo</button>}>Lo último</SectionTitle>
              {last.map(({ d, list }) => (
                <section key={d} className="mb-3">
                  <p className="mb-1.5 flex justify-between px-1 text-[14px] text-slate-500">
                    <span className="first-letter:uppercase">{d === now ? 'Hoy' : d === addDaysISO(now, -1) ? 'Ayer' : fmtDayLong(d)}</span>
                    <span className="tabular-nums">{money(sum(list.filter(isSpend), net))}</span>
                  </p>
                  <List>
                    {list.map((t) => (
                      <TxRow key={t.id} t={t} data={data} onClick={() => openTx(t)} />
                    ))}
                  </List>
                </section>
              ))}
            </>
          )}
          {report && (
            <>
              <SectionTitle>{report.title}</SectionTitle>
              <div className="rounded-[22px] bg-ios-card p-5">
                <ul className="space-y-3 text-[16px] leading-snug">
                  {report.points.map((p) => (
                    <li key={p.text} className="flex gap-2.5">
                      <span aria-hidden>{p.tone === 'bien' ? '👍' : p.tone === 'ojo' ? '👀' : '•'}</span>
                      {p.text}
                    </li>
                  ))}
                </ul>
                {!!report.actions?.length && (
                  <div className="mt-4 border-t border-ios-sep pt-4">
                    <p className="mb-2 text-[17px] font-semibold">Para probar</p>
                    <ol className="list-decimal space-y-2 pl-5 text-[16px] leading-snug">
                      {report.actions.map((a) => (
                        <li key={a}>{a}</li>
                      ))}
                    </ol>
                  </div>
                )}
                <p className="mt-4 text-[14px] text-slate-500">Escrito por Claude el {fmtDay(report.date)}</p>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

/** Cuánto podés gastar hoy, el mes día por día y «¿y si gasto…?» */
function Portada({ data, now }: { data: AppData; now: string }) {
  const { openAjustes, openTx } = useActions()
  const t = useMemo(() => todayView(data, now), [data, now])
  const m = useMemo(() => monthView(data, monthKey(now)), [data, now])
  const [what, setWhat] = useState(0)
  const [day, setDay] = useState<number | null>(null)

  const hoy = t.today - what
  const left = t.left - what
  const after = t.daysLeft > 1 ? left / (t.daysLeft - 1) : left
  const over = left < 0
  const passed = hoy < 0
  const field = over ? 'var(--field-over)' : passed ? 'var(--field-warn)' : 'var(--field)'
  const month = fmtMonth(monthKey(now)).split(' ')[0]
  // Con decimales solo cuando el número es chico
  const big = (n: number) => (Math.abs(n) < 10 ? money(n) : money0(n))

  if (t.limit <= 0)
    return (
      <section className="-mx-4 rounded-b-[36px] px-5 pb-6 pt-[max(env(safe-area-inset-top),14px)] text-white lg:mx-0 lg:mt-4 lg:rounded-[36px]" style={{ background: 'var(--field)' }}>
        <p className="text-[17px]">Todavía no pusiste un límite</p>
        <p className="mt-1 font-display text-[34px] font-bold leading-tight">¿Cuánto querés gastar al mes en el día a día?</p>
        <button onClick={() => go('plata')} className="press mt-4 min-h-12 rounded-full bg-white px-6 text-[17px] font-semibold text-slate-950">
          Elegir mi límite
        </button>
      </section>
    )

  const sel = day === null ? undefined : { v: m.perDay[day - 1], date: `${m.key}-${String(day).padStart(2, '0')}`, future: day > t.day }
  const max = Math.max(100, Math.min(400, Math.ceil(Math.max(t.left, 0) / 50) * 50))

  return (
    <section className="-mx-4 rounded-b-[36px] px-5 pb-5 pt-[max(env(safe-area-inset-top),10px)] text-white transition-colors duration-300 lg:mx-0 lg:mt-4 lg:rounded-[36px] lg:px-8" style={{ background: field }}>
      <div className="flex items-center justify-between">
        <p className="text-[16px] font-medium first-letter:uppercase">{fmtDayLong(now)}</p>
        <button onClick={openAjustes} className="press -mr-2 grid h-11 w-11 place-items-center rounded-full" aria-label="Ajustes">
          <Gear size={22} />
        </button>
      </div>

      <div className="lg:grid lg:grid-cols-2 lg:items-end lg:gap-10">
        <div>
          <p className="mt-2 text-[17px]">{over ? `${t.left >= 0 ? 'Con eso te pasás' : 'Te pasaste'} del límite de ${month} por` : passed ? (t.today >= 0 ? 'Con eso hoy te pasás por' : 'Hoy ya te pasaste por') : what ? 'Hoy todavía podrías gastar' : 'Hoy podés gastar'}</p>
          <p className="font-display text-[clamp(72px,23vw,104px)] font-extrabold leading-[0.95] tracking-[-0.04em] tabular-nums">
            <CountUp value={Math.abs(over ? left : hoy)} format={big} duration={what ? 0 : 700} />
          </p>
          <p className="mt-2 min-h-[2.8em] max-w-[36ch] text-[16px] leading-snug" aria-live="polite">
            {sel ? (
              <>
                <b className="first-letter:uppercase">{fmtDay(sel.date)}</b>: {sel.future ? `podés gastar ${money0(Math.max(0, after))}` : sel.v > 0 ? `gastaste ${money(sel.v)}` : sel.v < 0 ? `te devolvieron ${money(-sel.v)}` : 'no gastaste nada'}
              </>
            ) : over ? (
              `Tu límite es ${money0(t.limit)}. Lo que gastes de acá a fin de mes se suma a eso.`
            ) : passed ? (
              t.daysLeft > 1 ? `Sin gastar nada más hoy, desde mañana tenés ${money0(after)} por día.` : 'Es el último día del mes: mañana arrancás de nuevo.'
            ) : (
              <>
                {t.spentToday > 0 && `Hoy llevás ${money0(t.spentToday)} en el día a día. `}
                Te quedan {money0(left)} para {t.daysLeft === 1 ? 'hoy, el último día' : `${t.daysLeft} días`}.
              </>
            )}
          </p>
        </div>

        <Tira perDay={m.perDay} day={t.day} limit={t.limit} after={after} what={what} today={Math.max(0, hoy)} sel={day} onSel={setDay} />
      </div>

      <div className="on-field mt-4 rounded-[24px] bg-black/15 p-4">
        <div className="flex min-h-11 items-center justify-between gap-3">
          <label htmlFor="que-pasa" className="text-[17px] font-semibold">
            ¿Y si gasto {what ? money0(what) : 'algo'}?
          </label>
          {what > 0 && (
            <button
              onClick={() => {
                openTx({ amount: what })
                setWhat(0)
              }}
              className="press card-in min-h-11 rounded-full bg-white px-5 text-[16px] font-semibold text-slate-950"
            >
              Anotarlo
            </button>
          )}
        </div>
        <input id="que-pasa" type="range" min={0} max={max} step={1} value={what} onChange={(e) => setWhat(Number(e.target.value))} style={{ '--p': `${(what / max) * 100}%` } as React.CSSProperties} aria-valuetext={money0(what)} />
        <p className="text-[15px] leading-snug">
          {t.daysLeft === 1 ? `El mes cierra con ${money0(Math.max(0, left))} sin gastar.` : over && what ? 'Con eso te pasás del límite del mes.' : `Desde mañana: ${money0(Math.max(0, after))} por día.`}
        </p>
      </div>
    </section>
  )
}

/** El mes en barras: lo gastado cada día y, en punteado, lo que te toca de acá a fin de mes */
function Tira({ perDay, day, limit, after, what, today: rest, sel, onSel }: { perDay: number[]; day: number; limit: number; after: number; what: number; today: number; sel: number | null; onSel: (d: number | null) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const daily = limit / perDay.length
  // Un día muy caro se corta arriba para no aplastar los demás
  const top = daily * 3.2
  const h = (v: number) => `${Math.max(0, Math.min(1, v / top)) * 100}%`
  const at = (e: PointerEvent) => {
    const r = ref.current!.getBoundingClientRect()
    onSel(Math.max(1, Math.min(perDay.length, Math.floor(((e.clientX - r.left) / r.width) * perDay.length) + 1)))
  }
  return (
    <div className="mt-3">
      <div
        ref={ref}
        role="img"
        aria-label={`Gasto por día del mes. Tu ritmo para cumplir el límite es ${money0(daily)} por día.`}
        className="relative flex h-24 touch-pan-y items-end gap-[2px]"
        onPointerDown={at}
        onPointerMove={(e) => (e.buttons || e.pointerType === 'mouse') && at(e)}
        onPointerLeave={() => onSel(null)}
        onPointerUp={(e) => e.pointerType !== 'mouse' && window.setTimeout(() => onSel(null), 1800)}
      >
        <div className="pointer-events-none absolute inset-x-0 border-t border-dashed border-white/60" style={{ bottom: h(daily) }} />
        {perDay.map((v, i) => {
          const d = i + 1
          const now = d === day
          const future = d > day
          const on = sel === d
          return (
            <div key={d} className={cx('relative flex h-full flex-1 flex-col justify-end rounded-[4px]', on && 'bg-white/20')}>
              {now && <div className="rounded-t-[4px] border-2 border-b-0 border-white/80 transition-[height] duration-200" style={{ height: h(rest) }} />}
              <div
                className={cx('rise w-full transition-[height] duration-200', now && rest > 0 ? '' : 'rounded-t-[4px]', future ? 'bg-white/30' : v > daily ? 'bg-white' : 'bg-white/75')}
                style={{ height: h(future ? Math.max(0, after) : v + (now ? what : 0)), minHeight: 3, animationDelay: `${i * 12}ms` }}
              />
            </div>
          )
        })}
      </div>
      <div className="mt-1 flex justify-between text-[13px] text-white/90">
        <span>1</span>
        <span>la línea es tu ritmo: {money0(daily)} por día</span>
        <span>{perDay.length}</span>
      </div>
    </div>
  )
}

/** Cada categoría del día a día como un vaso que se llena hasta su tope */
function Topes({ data, now }: { data: AppData; now: string }) {
  const { openCategory } = useActions()
  const key = monthKey(now)
  const spent = useMemo(() => {
    const out = new Map<string, number>()
    for (const [id, v] of monthView({ ...data, transactions: inMonth(data.transactions, key) }, key).byRoot) out.set(id, v)
    return out
  }, [data, key])
  const cats = spendCats(data.categories)
    .filter((c) => c.type === 'variable' && (c.monthlyBudget > 0 || (spent.get(c.id) ?? 0) > 0))
    .sort((a, b) => b.monthlyBudget - a.monthlyBudget || (spent.get(b.id) ?? 0) - (spent.get(a.id) ?? 0))
  if (!cats.length) return null
  return (
    <>
      <SectionTitle>Tus topes de {fmtMonth(key).split(' ')[0]}</SectionTitle>
      <div className="grid grid-cols-3 gap-2.5">
        {cats.map((c) => {
          const v = spent.get(c.id) ?? 0
          const cap = c.monthlyBudget
          const over = cap > 0 && v > cap + 0.5
          const p = cap > 0 ? Math.max(0, Math.min(1, v / cap)) : 0
          return (
            <button key={c.id} onClick={() => openCategory(c.id, key)} className="press relative flex h-[142px] flex-col justify-between overflow-hidden rounded-[22px] bg-ios-card p-3 text-left">
              <span aria-hidden className="absolute inset-x-0 bottom-0 transition-[height] duration-700" style={{ height: `${p * 100}%`, background: `color-mix(in srgb, ${over ? '#ff3b30' : c.color} 26%, transparent)` }} />
              <span className="relative text-[26px] leading-none">{c.icon}</span>
              <span className="relative">
                <span className="block font-display text-[21px] font-bold leading-tight tabular-nums">{money0(v)}</span>
                <span className={cx('block text-[13px] leading-tight', over ? 'font-semibold text-red-700 dark:text-red-300' : 'text-slate-600 dark:text-slate-300')}>{cap <= 0 ? 'sin tope' : over ? `${money0(v - cap)} de más` : `de ${money0(cap)}`}</span>
                <span className="mt-0.5 line-clamp-2 text-[13px] leading-tight text-slate-600 dark:text-slate-300">{c.name}</span>
              </span>
            </button>
          )
        })}
      </div>
    </>
  )
}
