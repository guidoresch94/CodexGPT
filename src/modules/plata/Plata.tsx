import { useMemo, useRef, useState, type PointerEvent } from 'react'
import { useActions } from '../../app/actions'
import type { AppData } from '../../db/hooks'
import { db } from '../../db/schema'
import { fixedMonthly, monthlyAverage, spendCats, subscriptions, sum, wealth, wealthSeries } from '../../lib/calc'
import { fmtDay, fmtMonth, monthKey, shiftMonth, today } from '../../lib/dates'
import { money, money0, parseAmount } from '../../lib/format'
import { CountUp } from '../../components/Fx'
import { useToast } from '../../components/Toast'
import { Button, CatIcon, Input, List, SectionTitle } from '../../components/ui'

export function Plata({ data }: { data: AppData }) {
  const w = useMemo(() => wealth(data), [data])
  const series = useMemo(() => wealthSeries(data), [data])
  const [at, setAt] = useState<number | null>(null)
  const p = at === null ? undefined : series[at]
  const bank = p?.bank ?? w.bank
  const inv = p?.invested ?? w.value

  return (
    <div className="pt-[max(env(safe-area-inset-top),14px)]">
      <header className="px-1">
        <p className="text-[17px] text-slate-500">{p ? `El ${fmtDay(p.d)} tenías` : 'Tenés en total'}</p>
        <h1 className="font-display text-[clamp(52px,16vw,72px)] font-extrabold leading-none tracking-[-0.03em] tabular-nums">
          <CountUp value={bank + inv} format={money0} duration={p ? 0 : 500} />
        </h1>
      </header>

      <div className="lg:grid lg:grid-cols-2 lg:gap-x-8">
        <div>
          <div className="mt-5 overflow-hidden rounded-[26px] bg-ios-card">
            <div className="grid grid-cols-2 gap-3 p-4 pb-2">
              {[
                { l: 'En el banco', v: bank, c: 'var(--g-variable)' },
                { l: 'Invertido', v: inv, c: 'var(--g-fijo)' },
              ].map((x) => (
                <div key={x.l}>
                  <p className="flex items-center gap-1.5 text-[15px] text-slate-500">
                    <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: x.c }} />
                    {x.l}
                  </p>
                  <p className="text-[20px] font-semibold tabular-nums">{money(x.v)}</p>
                </div>
              ))}
            </div>
            <Area series={series} at={at} onAt={setAt} />
            {w.bankDate && <p className="px-4 pb-4 pt-2 text-[14px] text-slate-500">Saldo del BBVA al {fmtDay(w.bankDate)}, según tu extracto. Deslizá el gráfico para ver otros días.</p>}
          </div>
          {w.put > 0 && <Inversion data={data} put={w.put} value={w.value} />}
        </div>
        <MesNormal data={data} total={w.total} />
      </div>
    </div>
  )
}

/** Banco abajo, invertido arriba; al deslizar se lee cualquier día */
function Area({ series, at, onAt }: { series: ReturnType<typeof wealthSeries>; at: number | null; onAt: (i: number | null) => void }) {
  const ref = useRef<SVGSVGElement>(null)
  if (series.length < 2) return <p className="px-4 pb-2 text-[15px] text-slate-500">Con el próximo extracto vas a ver acá cómo cambia tu saldo.</p>
  const W = 400
  const H = 170
  const max = Math.max(...series.map((s) => s.bank + s.invested)) * 1.05
  const x = (i: number) => (i / (series.length - 1)) * W
  const y = (v: number) => H - (Math.max(0, v) / max) * H
  const path = (f: (s: (typeof series)[number]) => number) => series.map((s, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(f(s)).toFixed(1)}`).join('')
  const bank = path((s) => s.bank)
  const total = path((s) => s.bank + s.invested)
  const back = [...series].map((s, i) => `L${x(i).toFixed(1)},${y(s.bank).toFixed(1)}`).reverse().join('')
  const move = (e: PointerEvent) => {
    const r = ref.current!.getBoundingClientRect()
    onAt(Math.max(0, Math.min(series.length - 1, Math.round(((e.clientX - r.left) / r.width) * (series.length - 1)))))
  }
  // Una marca por mes, en su primer día
  const marks = series.map((s, i) => ({ s, i })).filter(({ s, i }) => i === 0 || s.d.endsWith('-01'))
  return (
    <div>
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block h-44 w-full touch-pan-y" role="img" aria-label="Evolución de tu plata: banco e invertido" onPointerDown={move} onPointerMove={move} onPointerLeave={() => onAt(null)} onPointerUp={(e) => e.pointerType !== 'mouse' && window.setTimeout(() => onAt(null), 1800)}>
        <path d={`${total}${back}Z`} fill="var(--g-fijo)" opacity={0.35} />
        <path d={`${bank}L${W},${H}L0,${H}Z`} fill="var(--g-variable)" opacity={0.28} />
        <path d={total} fill="none" stroke="var(--g-fijo)" strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        <path d={bank} fill="none" stroke="var(--g-variable)" strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        {at !== null && <line x1={x(at)} x2={x(at)} y1={0} y2={H} stroke="currentColor" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />}
      </svg>
      <div className="relative mt-1 h-5 text-[13px] text-slate-500">
        {marks.map(({ s, i }) => (
          <span key={s.d} className="absolute pl-4" style={{ left: `${(i / series.length) * 100}%` }}>
            {fmtMonth(monthKey(s.d)).slice(0, 3)}
          </span>
        ))}
      </div>
    </div>
  )
}

function Inversion({ data, put, value }: { data: AppData; put: number; value: number }) {
  const toast = useToast()
  const [edit, setEdit] = useState(false)
  const [text, setText] = useState('')
  const v = data.settings.investValue
  const diff = value - put
  const save = async () => {
    const amount = parseAmount(text)
    if (amount <= 0) return
    await db.settings.update('main', { investValue: { amount, date: today() } })
    setEdit(false)
    toast({ text: 'Valor actualizado', action: { label: 'Deshacer', run: () => db.settings.update('main', { investValue: v }) } })
  }
  return (
    <div className="mt-3 rounded-[26px] bg-ios-card p-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[17px] font-semibold">Quantfury</p>
          <p className="text-[15px] text-slate-500">
            Pusiste {money(put)}
            {v && ` · hoy ${diff >= 0 ? 'ganás' : 'perdés'} ${money(Math.abs(diff))}`}
          </p>
        </div>
        {!edit && (
          <button onClick={() => setEdit(true)} className="press min-h-11 shrink-0 rounded-full bg-ios-fill px-4 text-[16px] font-medium text-accent">
            {v ? 'Actualizar' : '¿Cuánto vale hoy?'}
          </button>
        )}
      </div>
      {edit && (
        <form
          className="card-in mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            void save()
          }}
        >
          <Input autoFocus inputMode="decimal" placeholder="Valor actual en euros" aria-label="Valor actual en euros" value={text} onChange={(e) => setText(e.target.value)} />
          <Button type="submit">Guardar</Button>
        </form>
      )}
    </div>
  )
}

/** Sueldo − fijos − día a día = lo que queda. El límite se mueve acá mismo. */
function MesNormal({ data, total }: { data: AppData; total: number }) {
  const { openCategory } = useActions()
  const s = data.settings
  const [limit, setLimit] = useState(s.dayLimit)
  const fixed = useMemo(() => fixedMonthly(data), [data])
  const fixedSum = sum(fixed, (f) => f.amount)
  const income = s.monthlyIncome
  const rest = income - fixedSum - limit
  const avg = useMemo(() => monthlyAverage(data), [data])
  const byType = (t: string) => sum(spendCats(data.categories).filter((c) => c.type === t), (c) => avg.get(c.id) ?? 0)
  const oneOff = byType('puntual')
  const usual = byType('variable')
  const subs = useMemo(() => subscriptions(data.transactions).filter((x) => (x.key.startsWith('adeudo') || data.catMap.get(x.categoryId ?? '')?.type === 'fijo') && x.last >= `${shiftMonth(monthKey(data.until), -1)}-01`), [data])
  const max = Math.max(1500, Math.ceil((s.dayLimit * 1.5) / 100) * 100)
  const parts = [
    { l: 'Fijo', v: fixedSum, c: 'var(--g-fijo)' },
    { l: 'Día a día', v: limit, c: 'var(--g-variable)' },
    { l: 'Te queda', v: Math.max(0, rest), c: '#34c759' },
  ]

  return (
    <div>
      <SectionTitle>Un mes normal</SectionTitle>
      <div className="rounded-[26px] bg-ios-card p-4">
        {income > 0 ? (
          <>
            <p className="text-[17px]">
              De tu sueldo de {money0(income)}{' '}
              {rest >= 0 ? (
                <>
                  te quedan <b className="font-display text-[22px] tabular-nums">{money0(rest)}</b>
                </>
              ) : (
                <>
                  te faltan <b className="font-display text-[22px] tabular-nums text-red-600 dark:text-red-400">{money0(-rest)}</b>
                </>
              )}
            </p>
            <div className="mt-3 flex h-12 gap-[2px] overflow-hidden rounded-[14px]">
              {parts.map((p) => p.v > 0 && <div key={p.l} className="transition-[flex-grow] duration-150" style={{ flexGrow: p.v, flexBasis: 0, background: p.c }} />)}
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {parts.map((p) => (
                <div key={p.l}>
                  <p className="flex items-center gap-1.5 text-[14px] text-slate-500">
                    <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: p.c }} />
                    {p.l}
                  </p>
                  <p className="text-[17px] font-semibold tabular-nums">{money0(p.v)}</p>
                </div>
              ))}
            </div>
          </>
        ) : (
          <p className="text-[16px] text-slate-500">Poné tu sueldo en Ajustes para ver cuánto te queda por mes.</p>
        )}

        <div className="mt-5 border-t border-ios-sep pt-4">
          <label htmlFor="limite" className="flex items-baseline justify-between gap-3">
            <span className="text-[17px] font-semibold">Tu límite del día a día</span>
            <span className="font-display text-[22px] font-bold tabular-nums">{money0(limit)}</span>
          </label>
          <input
            id="limite"
            type="range"
            min={0}
            max={max}
            step={10}
            value={limit}
            onChange={(e) => setLimit(Number(e.target.value))}
            onPointerUp={() => db.settings.update('main', { dayLimit: limit })}
            onKeyUp={() => db.settings.update('main', { dayLimit: limit })}
            onBlur={() => db.settings.update('main', { dayLimit: limit })}
            style={{ '--p': `${(limit / max) * 100}%` } as React.CSSProperties}
          />
          <p className="text-[15px] leading-snug text-slate-500">
            Súper, salidas, transporte y demás. Venís gastando {money0(usual)} al mes{limit > 0 && `; con este límite son ${money0(limit / 30.4)} por día`}.
          </p>
          {oneOff > 1 && <p className="mt-2 text-[15px] leading-snug text-slate-500">Casa y viajes van aparte: hasta ahora, unos {money0(oneOff)} al mes.</p>}
        </div>
      </div>

      <Meta data={data} total={total} rest={rest} />

      {fixed.length > 0 && (
        <>
          <SectionTitle>Lo que se paga todos los meses</SectionTitle>
          <List>
            {fixed.map(({ c, amount }) => (
              <button key={c.id} onClick={() => openCategory(c.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-ios-fill">
                <CatIcon icon={c.icon} color={c.color} />
                <span className="flex-1 text-[17px]">{c.name}</span>
                <span className="text-[17px] font-semibold tabular-nums">{money(amount)}</span>
              </button>
            ))}
          </List>
          {subs.length > 0 && <p className="mt-2 px-1 text-[15px] leading-snug text-slate-500">Cuotas que se cobran solas: {subs.map((x) => `${x.label} ${money(x.monthly)}`).join(', ')}.</p>}
        </>
      )}
    </div>
  )
}

function Meta({ data, total, rest }: { data: AppData; total: number; rest: number }) {
  const goal = data.settings.goal ?? 0
  const [edit, setEdit] = useState(false)
  const [text, setText] = useState('')
  const p = goal > 0 ? Math.max(0, Math.min(1, total / goal)) : 0
  const months = goal > total && rest > 0 ? Math.ceil((goal - total) / rest) : 0
  return (
    <div className="mt-3 rounded-[26px] bg-ios-card p-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[17px] font-semibold">{goal > 0 ? `Tu meta: ${money0(goal)}` : 'Ponete una meta'}</p>
          <p className="text-[15px] leading-snug text-slate-500">
            {goal <= 0
              ? `Hoy tenés ${money0(total)}. ¿A cuánto querés llegar?`
              : total >= goal
                ? '¡Llegaste! Podés poner una nueva.'
                : months > 0 && months < 240
                  ? `Te faltan ${money0(goal - total)}. A este ritmo llegás en ${fmtMonth(shiftMonth(monthKey(today()), months))}.`
                  : `Te faltan ${money0(goal - total)}.`}
          </p>
        </div>
        {!edit && (
          <button onClick={() => { setText(goal ? String(goal) : ''); setEdit(true) }} className="press min-h-11 shrink-0 rounded-full bg-ios-fill px-4 text-[16px] font-medium text-accent">
            {goal > 0 ? 'Cambiar' : 'Elegir'}
          </button>
        )}
      </div>
      {goal > 0 && (
        <div className="mt-3 h-3 overflow-hidden rounded-full bg-ios-fill">
          <div className="h-full rounded-full bg-emerald-500 transition-[width] duration-700" style={{ width: `${p * 100}%` }} />
        </div>
      )}
      {edit && (
        <form
          className="card-in mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            void db.settings.update('main', { goal: parseAmount(text) || undefined })
            setEdit(false)
          }}
        >
          <Input autoFocus inputMode="decimal" placeholder="Por ejemplo 30.000" aria-label="Meta en euros" value={text} onChange={(e) => setText(e.target.value)} />
          <Button type="submit">Guardar</Button>
        </form>
      )}
    </div>
  )
}
