import { Pencil } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useActions } from '../../app/actions'
import type { AppData } from '../../db/hooks'
import { db } from '../../db/schema'
import { inMonth, merchants, monthsWithData, monthlyAverage, rootId, spentByRoot } from '../../lib/calc'
import { fmtMonth, fmtMonthShort, monthKey } from '../../lib/dates'
import { money0, parseAmount, round2 } from '../../lib/format'
import { useToast } from '../../components/Toast'
import { TxRow } from '../../components/TxRow'
import { Button, cx, Input, List } from '../../components/ui'
import { CategoryEditor } from './CategoryEditor'

/** Ficha de una categoría: los meses, dónde se va, su tope y sus movimientos */
export function CategorySheet({ data, id, month: initial, onClose }: { data: AppData; id: string; month?: string; onClose: () => void }) {
  const toast = useToast()
  const { openTx } = useActions()
  const c = data.catMap.get(id)
  const [month, setMonth] = useState(initial ?? monthKey(data.until))
  const [budget, setBudget] = useState(c?.monthlyBudget ? String(c.monthlyBudget).replace('.', ',') : '')
  const [edit, setEdit] = useState(false)
  const months = useMemo(
    () =>
      monthsWithData(data.since, data.until)
        .filter((k, i) => i > 0 || data.since <= `${k}-24`)
        .slice(-6)
        .map((k) => ({ k, v: spentByRoot(inMonth(data.transactions, k), data.catMap).get(id) ?? 0 })),
    [data, id],
  )
  const list = useMemo(() => inMonth(data.transactions, month).filter((t) => rootId(t.categoryId, data.catMap) === id), [data, id, month])
  const top = useMemo(() => merchants(list).slice(0, 5), [list])
  if (!c) return null
  if (edit) return <CategoryEditor data={data} initial={c} onSaved={() => (data.catMap.has(id) ? setEdit(false) : onClose())} />

  const now = months.find((m) => m.k === month)?.v ?? 0
  const avg = monthlyAverage(data).get(id) ?? 0
  const scale = Math.max(1, c.monthlyBudget, ...months.map((m) => m.v)) * 1.05
  const typed = round2(parseAmount(budget))
  const most = Math.max(1, top[0]?.total ?? 1)

  const saveBudget = async () => {
    const old = c.monthlyBudget
    await db.categories.update(id, { monthlyBudget: typed })
    toast({ text: typed ? `Tope: ${money0(typed)} al mes` : 'Queda sin tope', action: { label: 'Deshacer', run: () => db.categories.update(id, { monthlyBudget: old }) } })
  }

  return (
    <div className="space-y-7">
      <div>
        <p className="font-display text-[56px] font-extrabold leading-none tracking-[-0.03em] tabular-nums">{money0(now)}</p>
        <p className="mt-1 text-[16px] text-slate-500">
          en {fmtMonth(month).split(' ')[0]} · {money0(avg)} al mes de media
        </p>
      </div>

      <div className="relative flex h-40 gap-3">
        {c.monthlyBudget > 0 && (
          <div className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-slate-500/60" style={{ bottom: `calc(32px + (100% - 32px) * ${c.monthlyBudget / scale})` }}>
            <span className="absolute -top-6 right-0 rounded-full bg-ios-bg px-1.5 text-[13px] text-slate-500">tope {money0(c.monthlyBudget)}</span>
          </div>
        )}
        {months.map((m) => (
          <button key={m.k} onClick={() => setMonth(m.k)} aria-pressed={m.k === month} aria-label={`${fmtMonth(m.k)}: ${money0(m.v)}`} className="press flex h-full flex-1 flex-col items-center justify-end">
            <span className="w-full max-w-16 rounded-t-[8px] transition-opacity" style={{ height: `calc((100% - 32px) * ${Math.max(0, m.v) / scale})`, minHeight: 3, background: c.color, opacity: m.k === month ? 1 : 0.4 }} />
            <span className={cx('mt-1.5 h-[26px] rounded-full px-3 text-[15px] leading-[26px]', m.k === month ? 'bg-accent font-semibold text-white dark:text-black' : 'text-slate-500')}>{fmtMonthShort(m.k)}</span>
          </button>
        ))}
      </div>

      {top.length > 1 && (
        <div>
          <p className="mb-2 text-[19px] font-semibold">Dónde se fue</p>
          <div className="space-y-2.5">
            {top.map((r) => (
              <div key={r.key}>
                <p className="flex justify-between gap-3 text-[16px]">
                  <span className="truncate">
                    {r.label}
                    {r.count > 1 && <span className="text-slate-500"> · {r.count} veces</span>}
                  </span>
                  <span className="font-semibold tabular-nums">{money0(r.total)}</span>
                </p>
                <div className="mt-1 h-2 rounded-full bg-ios-fill">
                  <div className="h-full rounded-full" style={{ width: `${(r.total / most) * 100}%`, background: c.color }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {c.type !== 'ingreso' && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void saveBudget()
          }}
        >
          <label htmlFor="tope" className="mb-2 block text-[19px] font-semibold">
            Tope mensual
          </label>
          <div className="flex gap-2">
            <Input id="tope" inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="Sin tope" className="bg-ios-card text-[17px]" />
            <Button type="submit" disabled={typed === c.monthlyBudget}>
              Guardar
            </Button>
          </div>
        </form>
      )}

      {list.length > 0 && (
        <div>
          <p className="mb-2 text-[19px] font-semibold first-letter:uppercase">Movimientos de {fmtMonth(month).split(' ')[0]}</p>
          <List>
            {list.map((t) => (
              <TxRow key={t.id} t={t} data={data} onClick={() => openTx(t)} />
            ))}
          </List>
        </div>
      )}

      <Button variant="soft" className="flex w-full items-center justify-center gap-1.5" onClick={() => setEdit(true)}>
        <Pencil size={16} /> Nombre, icono y tipo
      </Button>
    </div>
  )
}
