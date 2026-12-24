import { Download, Search, Sparkles, Upload, Users, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useActions } from '../../app/actions'
import { go } from '../../app/router'
import type { AppData } from '../../db/hooks'
import { download, transactionsXlsx } from '../../db/backup'
import { inMonth, isSpend, net, rootId, sum } from '../../lib/calc'
import { fmtDayLong, monthKey } from '../../lib/dates'
import { money, money0 } from '../../lib/format'
import type { Transaction } from '../../types'
import { merchantKeyOf, merchantLabel } from '../../lib/importer'
import { CatIcon, cx, Empty, List, MonthSwitcher, PageHeader } from '../../components/ui'

type KindFilter = 'todo' | 'gasto' | 'ingreso' | 'transferencia'
type Sort = 'fecha' | 'importe'
const KINDS: { v: KindFilter; l: string }[] = [
  { v: 'todo', l: 'Todo' },
  { v: 'gasto', l: 'Gastos' },
  { v: 'ingreso', l: 'Ingresos' },
  { v: 'transferencia', l: 'Ahorros' },
]
const plain = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

/** Sin filtro o buscando dentro del mes; con un comercio o categoría elegidos se ve toda la historia */
export function Movimientos({ data, filter }: { data: AppData; filter?: string }) {
  const { openTx } = useActions()
  const [month, setMonth] = useState(monthKey(data.until))
  const [q, setQ] = useState('')
  const [kind, setKind] = useState<KindFilter>('todo')
  const [sort, setSort] = useState<Sort>('fecha')
  const { catMap, fundMap } = data

  const merchant = filter?.startsWith('m:') ? filter.slice(2) : undefined
  const unclassified = filter === 'sin-clasificar'
  const cat = filter && !merchant && !unclassified ? catMap.get(filter) : undefined
  const query = plain(q.trim())
  const allTime = !!(merchant || unclassified || cat || query)

  const list = useMemo(() => {
    const base = allTime ? data.transactions : inMonth(data.transactions, month)
    return base.filter((t) => {
      if (kind !== 'todo' && t.kind !== kind) return false
      if (merchant && merchantKeyOf(t) !== merchant) return false
      if (unclassified && !(t.kind === 'gasto' && !t.categoryId)) return false
      if (cat && t.categoryId !== cat.id && rootId(t.categoryId, catMap) !== cat.id) return false
      if (query && !plain(`${t.note ?? ''} ${t.merchant ?? ''} ${catMap.get(t.categoryId ?? '')?.name ?? ''} ${t.amount} ${String(t.amount).replace('.', ',')}`).includes(query)) return false
      return true
    })
  }, [data.transactions, allTime, month, kind, merchant, unclassified, cat, query, catMap])

  const pending = useMemo(() => data.transactions.filter((t) => t.kind === 'gasto' && !t.categoryId).length, [data.transactions])
  const groups = useMemo(() => {
    if (sort === 'importe') return [['', [...list].sort((a, b) => Math.abs(net(b)) - Math.abs(net(a)))]] as [string, Transaction[]][]
    const g = new Map<string, Transaction[]>()
    for (const t of list) g.set(t.date, [...(g.get(t.date) ?? []), t])
    return [...g].sort((a, b) => b[0].localeCompare(a[0]))
  }, [list, sort])

  const totalOut = sum(list.filter(isSpend), net)
  const fromFunds = sum(list.filter((t) => t.kind === 'gasto' && t.fundId), net)
  const totalIn = sum(list.filter((t) => t.kind === 'ingreso'), (t) => t.amount)
  const label = merchant ? merchantLabel(list[0] ?? data.transactions[0]) : cat ? `${cat.icon} ${cat.name}` : unclassified ? 'Sin clasificar' : ''

  const exportXlsx = () =>
    download(`movimientos-${allTime ? 'filtro' : month}.xlsx`, transactionsXlsx(list, catMap, (id) => fundMap.get(id ?? '')?.name ?? ''), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')

  const round = 'press grid h-11 w-11 place-items-center rounded-full bg-ios-card text-accent'
  const chip = (on: boolean) => cx('press min-h-11 shrink-0 rounded-full px-4 text-[15px] font-medium', on ? 'bg-accent text-white dark:text-black' : 'bg-ios-card')
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title="Movimientos"
        right={
          <div className="flex gap-2">
            <button onClick={() => go('asistente')} className={round} aria-label="Cargar con IA" title="Cargar con IA">
              <Sparkles size={20} />
            </button>
            <button onClick={() => go('importar')} className={round} aria-label="Importar extracto" title="Importar extracto">
              <Upload size={20} />
            </button>
          </div>
        }
      />

      <label className="flex min-h-11 items-center gap-2 rounded-[12px] bg-ios-card px-3 ring-accent focus-within:ring-2">
        <Search size={18} className="shrink-0 text-slate-500" />
        <input id="buscar" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Comercio, nota o importe" className="w-full bg-transparent py-2.5 text-[17px] outline-none placeholder:text-slate-500" />
        {q && (
          <button onClick={() => setQ('')} aria-label="Borrar búsqueda" className="-mr-2 grid h-11 w-11 shrink-0 place-items-center text-slate-500">
            <X size={18} />
          </button>
        )}
      </label>

      <div className="no-bar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4">
        {label && (
          <button onClick={() => go('movimientos')} className={cx(chip(true), 'flex items-center gap-1.5')}>
            {label} <X size={16} aria-label="Quitar filtro" />
          </button>
        )}
        {pending > 0 && !unclassified && (
          <button onClick={() => go('movimientos', 'sin-clasificar')} className="press min-h-11 shrink-0 rounded-full bg-amber-500/20 px-4 text-[15px] font-medium">
            {pending} sin clasificar
          </button>
        )}
        {KINDS.map((k) => (
          <button key={k.v} onClick={() => setKind(k.v)} className={chip(kind === k.v && !label)}>
            {k.l}
          </button>
        ))}
        <button onClick={() => setSort(sort === 'fecha' ? 'importe' : 'fecha')} className={chip(sort === 'importe')}>
          Más caros primero
        </button>
        <button onClick={exportXlsx} className={cx(chip(false), 'flex items-center gap-1.5')}>
          <Download size={16} /> Excel
        </button>
      </div>

      <div className="mt-4 flex items-end justify-between gap-3 px-1">
        <div>
          {allTime ? <p className="py-2.5 text-[17px] font-semibold">Todas las fechas</p> : <MonthSwitcher value={month} min={monthKey(data.since)} max={monthKey(data.until)} onChange={setMonth} />}
          <p className="text-[13px] text-slate-500">
            {list.length} {list.length === 1 ? 'movimiento' : 'movimientos'}
          </p>
        </div>
        <div className="text-right">
          <p className="text-[28px] font-bold leading-tight tabular-nums">{money(kind === 'ingreso' ? totalIn : totalOut)}</p>
          <p className="text-[13px] text-slate-500">{kind === 'ingreso' ? 'entraron' : totalIn > 0 ? `gastados, entraron ${money(totalIn)}` : 'gastados'}</p>
          {fromFunds > 0 && <p className="text-[13px] text-slate-500">+ {money0(fromFunds)} con ahorros</p>}
        </div>
      </div>

      {list.length === 0 ? (
        <Empty icon="🧾" text="No hay movimientos con estos filtros." />
      ) : (
        groups.map(([date, txs]) => {
          const out = sum(txs.filter(isSpend), net)
          return (
            <section key={date || 'todo'} className="mt-4">
              {date && (
                <div className="mb-1.5 flex justify-between px-1 text-[13px] text-slate-500">
                  <span className="first-letter:uppercase">{fmtDayLong(date)}</span>
                  {txs.length > 1 && out > 0 && <span className="tabular-nums">{money(out)}</span>}
                </div>
              )}
              <List>
                {txs.map((t) => (
                  <TxRow key={t.id} t={t} data={data} onClick={() => openTx(t)} />
                ))}
              </List>
            </section>
          )
        })
      )}
    </div>
  )
}

export function TxRow({ t, data, onClick }: { t: Transaction; data: AppData; onClick: () => void }) {
  const c = data.catMap.get(t.categoryId ?? '')
  const f = data.fundMap.get(t.fundId ?? '')
  const parent = c?.parentId ? data.catMap.get(c.parentId) : undefined
  const sign = t.refund ? '+' : t.kind === 'gasto' ? '−' : t.kind === 'ingreso' ? '+' : '→'
  const tone = t.kind === 'ingreso' || t.refund ? 'text-emerald-600 dark:text-emerald-400' : t.kind === 'transferencia' ? 'text-sky-600 dark:text-sky-400' : ''
  const icon = t.kind === 'transferencia' ? (f?.icon ?? '🐷') : (c?.icon ?? '❓')
  const color = t.kind === 'transferencia' ? (f?.color ?? '#60a5fa') : (c?.color ?? '#94a3b8')
  const title = t.note || merchantLabel(t) || (t.kind === 'transferencia' ? f?.name : c?.name) || 'Sin categoría'
  const sub = [
    t.kind === 'transferencia' ? `A ${f?.name ?? 'ahorros'}` : parent ? `${parent.name} › ${c?.name}` : (c?.name ?? 'Sin clasificar'),
    t.refund ? 'te devolvieron' : undefined,
    t.kind === 'gasto' && f ? `desde ${f.name}` : undefined,
    t.paymentMethod,
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-ios-fill">
      <CatIcon icon={icon} color={color} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[17px]">{title}</p>
        <p className={cx('truncate text-[13px]', c || t.kind !== 'gasto' ? 'text-slate-500' : 'font-medium text-amber-700 dark:text-amber-400')}>{sub}</p>
      </div>
      <div className="text-right">
        <p className={cx('text-[17px] font-semibold tabular-nums', tone)}>
          {sign}
          {money(Math.abs(net(t)))}
        </p>
        {t.shared && (
          <p className="flex items-center justify-end gap-1 text-[13px] text-slate-500">
            <Users size={10} /> de {money(t.shared.total)}
          </p>
        )}
      </div>
    </button>
  )
}
