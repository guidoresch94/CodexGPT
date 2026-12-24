import { SlidersHorizontal } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useActions } from '../../app/actions'
import { go } from '../../app/router'
import type { AppData } from '../../db/hooks'
import { db } from '../../db/schema'
import { level, monthlyAverage, monthView, spendCats, sum } from '../../lib/calc'
import { fmtMonth, monthKey } from '../../lib/dates'
import { money0 } from '../../lib/format'
import { useToast } from '../../components/Toast'
import { Button, Card, CatIcon, cx, List, PageHeader, SectionTitle, Segmented } from '../../components/ui'
import { Ahorros } from './Ahorros'

type Tab = 'topes' | 'ahorros'

export function Metas({ data, tab: initial }: { data: AppData; tab?: string }) {
  const [tab, setTab] = useState<Tab>(initial === 'ahorros' ? 'ahorros' : 'topes')
  return (
    <div>
      <PageHeader title="Metas" />
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: 'topes', label: 'Gastar menos' },
          { value: 'ahorros', label: 'Ahorrar' },
        ]}
      />
      {tab === 'topes' ? <Topes data={data} /> : <div className="mt-4"><Ahorros data={data} /></div>}
    </div>
  )
}

function Topes({ data }: { data: AppData }) {
  const { openCategory } = useActions()
  const m = useMemo(() => monthView(data, monthKey(data.until)), [data])
  const avg = useMemo(() => monthlyAverage(data).byRoot, [data])
  const cats = spendCats(data.categories)
  const rows = cats.map((c) => ({ c, spent: m.byRoot.get(c.id) ?? 0, avg: avg.get(c.id) ?? 0 })).filter((r) => r.c.monthlyBudget > 0 || r.spent > 0 || r.avg > 0)
  const withCap = rows.filter((r) => r.c.monthlyBudget > 0)
  const over = withCap.filter((r) => level(r.spent, r.c.monthlyBudget, true) === 'over')
  const free = data.settings.monthlyIncome - m.budget
  const monthName = fmtMonth(m.key).split(' ')[0]

  return (
    <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-8">
      <div>
        <section className="mt-4 rounded-[28px] p-5 text-white" style={{ background: over.length ? 'var(--field-over)' : 'var(--field)' }}>
          <p className="text-[15px] text-white/85 first-letter:uppercase">
            {monthName}
            {!m.complete && `, hasta el ${m.covered}`}
          </p>
          <p className="mt-1 text-[28px] font-bold leading-tight">
            {!withCap.length ? 'Todavía no pusiste topes' : over.length ? `Te pasaste en ${over.length} de ${withCap.length} topes` : `Dentro de los ${withCap.length} topes`}
          </p>
          <p className="mt-2 text-[15px] leading-snug text-white/90">
            {over.length > 0 && `${over.map((r) => `${r.c.name} (+${money0(r.spent - r.c.monthlyBudget)})`).join(', ')}. `}
            {data.settings.monthlyIncome > 0 && m.budget > 0 && (free >= 0 ? `Si los cumplís todos, te quedan ${money0(free)} al mes de tu sueldo.` : `Los topes suman ${money0(-free)} más que tu sueldo.`)}
          </p>
        </section>

        <Simulator data={data} avg={avg} />
      </div>
      <div>
        <SectionTitle
          action={
            <button onClick={() => go('categorias')} className="flex items-center gap-1 text-[15px] text-accent">
              <SlidersHorizontal size={15} /> Categorías
            </button>
          }
        >
          Tus topes
        </SectionTitle>
        <List>
          {rows
            .sort((a, b) => b.spent / (b.c.monthlyBudget || 1e9) - a.spent / (a.c.monthlyBudget || 1e9))
            .map(({ c, spent, avg }) => {
              const cap = c.monthlyBudget
              const lvl = level(spent, cap, c.type === 'fijo')
              const scale = Math.max(cap, spent, avg, 1)
              return (
                <button key={c.id} onClick={() => openCategory(c.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-ios-fill">
                  <CatIcon icon={c.icon} color={c.color} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-[17px]">{c.name}</span>
                      <span className="shrink-0 text-[15px] tabular-nums text-slate-500">
                        <b className={cx('text-[17px] font-semibold', lvl === 'over' ? 'text-red-600 dark:text-red-400' : 'text-slate-950 dark:text-white')}>{money0(spent)}</b>
                        {cap > 0 && ` de ${money0(cap)}`}
                      </span>
                    </span>
                    <span className="relative mt-2 block h-2.5 rounded-full bg-ios-fill">
                      <span className="block h-full rounded-full" style={{ width: `${(Math.max(0, spent) / scale) * 100}%`, background: lvl === 'over' ? '#d70015' : c.color }} />
                      {cap > 0 && cap < scale && <span className="absolute -inset-y-1 w-[3px] rounded bg-slate-950 dark:bg-white" style={{ left: `${(cap / scale) * 100}%` }} />}
                    </span>
                    <span className="mt-1 block text-[13px] text-slate-500">
                      {cap <= 0 ? 'Sin tope. ' : ''}Media: {money0(avg)} al mes
                    </span>
                  </span>
                </button>
              )
            })}
        </List>
      </div>
    </div>
  )
}

/** Probar recortes sobre lo que gastás de verdad y convertirlos en topes */
function Simulator({ data, avg }: { data: AppData; avg: Map<string, number> }) {
  const toast = useToast()
  const [cuts, setCuts] = useState<Record<string, number>>({})
  const cats = spendCats(data.categories)
    .filter((c) => c.type === 'variable' && (avg.get(c.id) ?? 0) >= 20)
    .sort((a, b) => (avg.get(b.id) ?? 0) - (avg.get(a.id) ?? 0))
    .slice(0, 5)
  if (!cats.length) return null
  const capFor = (id: string) => Math.round(((avg.get(id) ?? 0) * (1 - (cuts[id] ?? 0) / 100)) / 5) * 5
  const chosen = cats.filter((c) => (cuts[c.id] ?? 0) > 0)
  const saved = sum(chosen, (c) => (avg.get(c.id) ?? 0) - capFor(c.id))

  const apply = async () => {
    const old = chosen.map((c) => ({ id: c.id, monthlyBudget: c.monthlyBudget }))
    await db.transaction('rw', db.categories, async () => {
      for (const c of chosen) await db.categories.update(c.id, { monthlyBudget: capFor(c.id) })
    })
    setCuts({})
    toast({
      text: `Topes puestos en ${chosen.length} ${chosen.length === 1 ? 'categoría' : 'categorías'}`,
      action: {
        label: 'Deshacer',
        run: async () => {
          for (const o of old) await db.categories.update(o.id, { monthlyBudget: o.monthlyBudget })
        },
      },
    })
  }

  return (
    <>
      <SectionTitle>¿Y si recortás?</SectionTitle>
      <Card>
        <p className="text-[28px] font-bold leading-tight tabular-nums">{saved > 0 ? `${money0(saved * 12)} al año` : 'Mové un control'}</p>
        <p className="text-[15px] text-slate-500">{saved > 0 ? `${money0(saved)} menos cada mes, comparado con tu media` : 'y mirá cuánto te queda en el bolsillo'}</p>
        <div className="mt-4 space-y-3">
          {cats.map((c) => {
            const v = cuts[c.id] ?? 0
            return (
              <label key={c.id} className="block">
                <span className="flex items-baseline justify-between gap-2 text-[15px]">
                  <span className="truncate">
                    {c.icon} {c.name}
                  </span>
                  <span className="shrink-0 tabular-nums">
                    <span className={cx('text-slate-500', v > 0 && 'line-through')}>{money0(avg.get(c.id) ?? 0)}</span>
                    {v > 0 && <b className="ml-2">{money0(capFor(c.id))}</b>}
                  </span>
                </span>
                <input id={`recorte-${c.id}`} type="range" min={0} max={60} step={5} value={v} onChange={(e) => setCuts({ ...cuts, [c.id]: Number(e.target.value) })} style={{ '--p': `${(v / 60) * 100}%` } as React.CSSProperties} aria-valuetext={`Recortar ${v} %`} />
              </label>
            )
          })}
        </div>
        <Button className="mt-3 w-full" disabled={!chosen.length} onClick={apply}>
          {chosen.length ? 'Poner estos topes' : 'Elegí dónde recortar'}
        </Button>
      </Card>
    </>
  )
}
