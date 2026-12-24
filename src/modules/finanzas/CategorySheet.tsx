import { ChevronRight, Pencil } from 'lucide-react'
import { useMemo, useState } from 'react'
import { go } from '../../app/router'
import type { AppData } from '../../db/hooks'
import { db } from '../../db/schema'
import { inMonth, merchants, monthlyAverage, monthsWithData, monthView, rootId, spentByRoot } from '../../lib/calc'
import { fmtMonth, fmtMonthShort } from '../../lib/dates'
import { money, money0, parseAmount, round2 } from '../../lib/format'
import { useToast } from '../../components/Toast'
import { Button, cx, List } from '../../components/ui'
import { CategoryEditor } from './CategoryEditor'

/** Ficha de una categoría: cómo viene, dónde se va y qué tope tiene */
export function CategorySheet({ data, id, onClose }: { data: AppData; id: string; onClose: () => void }) {
  const toast = useToast()
  const c = data.catMap.get(id)
  const [budget, setBudget] = useState(c?.monthlyBudget ? String(c.monthlyBudget).replace('.', ',') : '')
  const [edit, setEdit] = useState(false)
  const months = useMemo(
    () =>
      monthsWithData(data.since, data.until)
        .slice(-6)
        .map((k) => ({ k, v: spentByRoot(inMonth(data.transactions, k), data.catMap).get(id) ?? 0, ...((m) => ({ partial: !m.complete || k + '-03' < data.since }))(monthView(data, k)) })),
    [data, id],
  )
  const mine = useMemo(() => data.transactions.filter((t) => rootId(t.categoryId, data.catMap) === id), [data, id])
  const top = useMemo(() => merchants(mine), [mine])
  if (!c) return null
  if (edit) return <CategoryEditor data={data} initial={c} onSaved={() => (data.catMap.has(id) ? setEdit(false) : onClose())} />

  const avg = monthlyAverage(data).byRoot.get(id) ?? 0
  const scale = Math.max(1, c.monthlyBudget, ...months.map((m) => m.v)) * 1.12
  const last = months[months.length - 1]
  const typed = round2(parseAmount(budget))
  const options = avg >= 20 && c.type === 'variable' ? [0.7, 0.8, 0.9].map((f) => Math.round((avg * f) / 5) * 5) : []

  const saveBudget = async (v: number) => {
    const old = c.monthlyBudget
    await db.categories.update(id, { monthlyBudget: v })
    setBudget(v ? String(v).replace('.', ',') : '')
    toast({ text: v ? `Tope de ${c.name}: ${money0(v)} al mes` : `${c.name} queda sin tope`, action: { label: 'Deshacer', run: () => db.categories.update(id, { monthlyBudget: old }) } })
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[44px] font-bold leading-none tracking-tight tabular-nums">{money0(last?.v ?? 0)}</p>
        <p className="mt-1 text-[15px] text-slate-500">
          en {last ? fmtMonth(last.k).split(' ')[0] : 'el mes'} · {money0(avg)} al mes de media
        </p>
      </div>

      <div className="relative flex h-40 items-end gap-3 pr-16">
        {c.monthlyBudget > 0 && (
          <div className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-slate-400" style={{ bottom: `calc(24px + (100% - 24px) * ${c.monthlyBudget / scale})` }}>
            <span className="absolute -top-[22px] right-0 text-right text-[13px] leading-tight text-slate-500">tope</span>
          </div>
        )}
        {months.map((m) => (
          <div key={m.k} className="flex h-full max-w-24 flex-1 flex-col justify-end text-center">
            <span className="text-[13px] font-semibold tabular-nums">{money0(m.v)}</span>
            <div className={cx('mt-1 w-full rounded-t-[8px]', m.partial && 'opacity-60')} style={{ height: `${(Math.max(0, m.v) / scale) * 100}%`, minHeight: 3, background: c.monthlyBudget && m.v > c.monthlyBudget ? '#d70015' : c.color }} />
            <span className="h-6 pt-1 text-[13px] text-slate-500">
              {fmtMonthShort(m.k)}
              {m.partial && '*'}
            </span>
          </div>
        ))}
      </div>
      {months.some((m) => m.partial) && <p className="!mt-1 text-[13px] text-slate-500">* mes sin todos los movimientos</p>}

      <div>
        <p className="mb-2 text-[17px] font-semibold">Tope mensual</p>
        <div className="flex gap-2">
          <input id="tope" inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="Sin tope" className="min-h-11 w-full min-w-0 flex-1 rounded-[12px] bg-ios-card px-3.5 text-[17px] tabular-nums outline-none ring-accent focus:ring-2" aria-label="Tope mensual en euros" />
          <Button onClick={() => saveBudget(typed)} disabled={typed === c.monthlyBudget}>
            Guardar
          </Button>
        </div>
        {options.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {options.map((v, i) => (
              <button key={v} onClick={() => saveBudget(v)} className="press min-h-11 rounded-full bg-ios-card px-4 text-[15px]">
                <b className="font-semibold tabular-nums">{money0(v)}</b> <span className="text-slate-500">−{[30, 20, 10][i]} %</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {top.length > 0 && (
        <div>
          <p className="mb-2 text-[17px] font-semibold">Dónde se va</p>
          <List>
            {top.slice(0, 8).map((r) => (
              <button
                key={r.key}
                onClick={() => {
                  onClose()
                  go('movimientos', `m:${r.key}`)
                }}
                className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-ios-fill"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[17px]">{r.label}</span>
                  <span className="block text-[13px] text-slate-500">
                    {r.count} {r.count === 1 ? 'vez' : 'veces'}
                    {r.count > 1 && ` · ${money(r.total / r.count)} cada una`}
                  </span>
                </span>
                <span className="text-[17px] font-semibold tabular-nums">{money0(r.total)}</span>
                <ChevronRight size={18} className="text-slate-400" />
              </button>
            ))}
          </List>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <Button
          variant="soft"
          onClick={() => {
            onClose()
            go('movimientos', id)
          }}
        >
          Ver movimientos
        </Button>
        <Button variant="soft" className="flex items-center justify-center gap-1.5" onClick={() => setEdit(true)}>
          <Pencil size={16} /> Editar
        </Button>
      </div>
    </div>
  )
}
