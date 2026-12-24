import { Search, Upload, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useActions } from '../../app/actions'
import type { AppData } from '../../db/hooks'
import { groupOf, inMonth, isSpend, monthsWithData, monthView, net, NONE, rootId, sum, type Group } from '../../lib/calc'
import { fmtDayLong, fmtMonth, fmtMonthShort, monthKey } from '../../lib/dates'
import { money, money0 } from '../../lib/format'
import { treemap } from '../../lib/treemap'
import type { Category, Transaction } from '../../types'
import { CountUp } from '../../components/Fx'
import { TxRow } from '../../components/TxRow'
import { cx, Empty, List, SectionTitle } from '../../components/ui'

// De abajo hacia arriba en las columnas
const GROUPS: { id: Group; label: string }[] = [
  { id: 'fijo', label: 'Fijo' },
  { id: 'variable', label: 'Día a día' },
  { id: 'puntual', label: 'Casa y viajes' },
]
const plain = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

export function Gastos({ data }: { data: AppData }) {
  const { openTx, openCategory, openCargar } = useActions()
  const months = useMemo(() => {
    // Un mes con datos sueltos del final no aporta: se muestran los que tienen al menos una semana
    const all = monthsWithData(data.since, data.until).map((k) => monthView(data, k))
    const first = all[0]
    return (first && data.since > `${first.key}-24` ? all.slice(1) : all).slice(-6)
  }, [data])
  const [month, setMonth] = useState(monthKey(data.until))
  const [group, setGroup] = useState<Group | null>(null)
  const [q, setQ] = useState('')
  const [searching, setSearching] = useState(false)
  const m = months.find((x) => x.key === month) ?? months[months.length - 1]

  const inGroup = (t: Transaction) => !group || (t.kind === 'gasto' && groupOf(data.catMap.get(rootId(t.categoryId, data.catMap) ?? '')) === group)
  const query = plain(q.trim())
  const list = useMemo(() => {
    if (!query) return inMonth(data.transactions, m?.key ?? '').filter(inGroup)
    return data.transactions.filter((t) => plain(`${t.note ?? ''} ${t.merchant ?? ''} ${data.catMap.get(t.categoryId ?? '')?.name ?? ''} ${t.amount} ${String(t.amount).replace('.', ',')}`).includes(query))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, m?.key, group, query])
  const days = useMemo(() => {
    const g = new Map<string, Transaction[]>()
    for (const t of list) g.set(t.date, [...(g.get(t.date) ?? []), t])
    return [...g]
  }, [list])

  if (!m)
    return (
      <Empty icon="🧾" text="Todavía no hay movimientos.">
        <button onClick={openCargar} className="press mt-2 min-h-12 rounded-full bg-accent px-6 text-[17px] font-semibold text-white">Cargar extracto</button>
      </Empty>
    )

  const total = group ? m.totals[group] : m.spent
  const top = Math.max(1, ...months.map((x) => GROUPS.reduce((s, g) => s + Math.max(0, x.totals[g.id]), 0)))
  const name = fmtMonth(m.key).split(' ')[0]
  const round = 'press grid h-11 w-11 place-items-center rounded-full bg-ios-card text-accent'

  return (
    <div className="pt-[max(env(safe-area-inset-top),14px)]">
      <header className="flex items-start justify-between gap-3 px-1">
        <div>
          <p className="text-[17px] text-slate-500">
            {group ? `${GROUPS.find((g) => g.id === group)!.label} en ${name}` : m.complete ? `Gastaste en ${name}` : `En ${name} llevás`}
          </p>
          <h1 className="font-display text-[clamp(52px,16vw,72px)] font-extrabold leading-none tracking-[-0.03em] tabular-nums">
            <CountUp value={total} format={money0} duration={400} />
          </h1>
        </div>
        <div className="flex gap-2 pt-1">
          <button onClick={() => { setSearching(!searching); setQ('') }} className={round} aria-label={searching ? 'Cerrar búsqueda' : 'Buscar'}>
            {searching ? <X size={20} /> : <Search size={20} />}
          </button>
          <button onClick={openCargar} className={round} aria-label="Cargar movimientos">
            <Upload size={20} />
          </button>
        </div>
      </header>

      {searching && (
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Comercio, nota o importe"
          aria-label="Buscar en todos los movimientos"
          className="card-in mt-3 min-h-12 w-full rounded-[16px] bg-ios-card px-4 text-[17px] outline-none ring-accent placeholder:text-slate-500 focus:ring-2"
        />
      )}

      {!query && (
        <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-8">
          <div className="mt-5 rounded-[26px] bg-ios-card p-4">
            <div className="flex h-44 gap-2">
              {months.map((x) => {
                const on = x.key === m.key
                return (
                  <button key={x.key} onClick={() => setMonth(x.key)} aria-pressed={on} aria-label={`${fmtMonth(x.key)}: ${money0(x.spent)}`} className="press flex h-full flex-1 flex-col items-center justify-end">
                    <span className={cx('text-[14px] tabular-nums', on ? 'font-semibold' : 'text-slate-500')}>{money0(x.spent)}</span>
                    <span className="my-1.5 flex min-h-0 w-full max-w-14 flex-1 flex-col-reverse gap-[2px]">
                      {GROUPS.map((g, i) => {
                        const v = Math.max(0, x.totals[g.id])
                        return v > 0 && <span key={g.id} className={cx('w-full transition-all duration-300', i === GROUPS.length - 1 || !GROUPS.slice(i + 1).some((n) => x.totals[n.id] > 0) ? 'rounded-t-[8px]' : '')} style={{ height: `${(v / top) * 100}%`, background: `var(--g-${g.id})`, opacity: (group && group !== g.id ? 0.2 : 1) * (on ? 1 : 0.45) }} />
                      })}
                    </span>
                    <span className={cx('rounded-full px-3 py-0.5 text-[15px]', on ? 'bg-accent font-semibold text-white dark:text-black' : 'text-slate-500')}>{fmtMonthShort(x.key)}</span>
                  </button>
                )
              })}
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2">
              {GROUPS.map((g) => (
                <button key={g.id} onClick={() => setGroup(group === g.id ? null : g.id)} aria-pressed={group === g.id} className={cx('press min-h-14 rounded-[16px] px-2.5 py-2 text-left', group === g.id ? 'bg-ios-fill ring-2 ring-accent' : 'bg-ios-fill')}>
                  <span className="flex items-center gap-1.5 text-[13px] leading-tight text-slate-600 dark:text-slate-300">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: `var(--g-${g.id})` }} />
                    {g.label}
                  </span>
                  <span className="block text-[17px] font-semibold tabular-nums">{money0(m.totals[g.id])}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="mt-3 lg:mt-5">
            <Mosaico data={data} byRoot={m.byRoot} group={group} onPick={(id) => openCategory(id, m.key)} />
          </div>
        </div>
      )}

      <SectionTitle action={<span className="text-[16px] tabular-nums text-slate-500">{query ? money(sum(list.filter(isSpend), net)) : `${list.length}`}</span>}>{query ? `${list.length} con «${q.trim()}»` : 'Movimientos'}</SectionTitle>
      {list.length === 0 && <Empty icon="🔎" text={query ? 'No encontré nada con eso.' : 'No hay movimientos acá.'} />}
      <div className="mx-auto max-w-2xl lg:mx-0">
        {days.map(([d, txs]) => (
          <section key={d} className="mb-4">
            <p className="mb-1.5 flex justify-between px-1 text-[14px] text-slate-500">
              <span className="first-letter:uppercase">{fmtDayLong(d)}</span>
              {txs.length > 1 && <span className="tabular-nums">{money(sum(txs.filter(isSpend), net))}</span>}
            </p>
            <List>
              {txs.map((t) => (
                <TxRow key={t.id} t={t} data={data} onClick={() => openTx(t)} />
              ))}
            </List>
          </section>
        ))}
      </div>
    </div>
  )
}

const W = 358
const H = 300

/** En qué se fue: cada pieza ocupa lo que pesa en el mes */
function Mosaico({ data, byRoot, group, onPick }: { data: AppData; byRoot: Map<string, number>; group: Group | null; onPick: (id: string) => void }) {
  const tiles = useMemo(() => {
    const items = [...byRoot]
      .map(([id, v]) => ({ item: data.catMap.get(id) as Category | undefined, id, v }))
      .filter((x) => x.v > 0 && x.id !== NONE && x.item && (!group || groupOf(x.item) === group))
      .sort((a, b) => b.v - a.v)
    return treemap(items.map((x) => ({ item: { c: x.item!, v: x.v }, v: x.v })), W, H)
  }, [byRoot, group, data.catMap])
  if (!tiles.length) return null
  return (
    <div className="relative w-full overflow-hidden rounded-[26px]" style={{ aspectRatio: `${W} / ${H}` }}>
      {tiles.map(({ item: { c, v }, x, y, w, h }) => {
        const big = w > 92 && h > 96
        const mid = !big && w > 58 && h > 46
        return (
          <button
            key={c.id}
            onClick={() => onPick(c.id)}
            aria-label={`${c.name}: ${money0(v)}`}
            title={`${c.name}: ${money0(v)}`}
            className="absolute p-[1.5px] transition-all duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] active:scale-[0.97]"
            style={{ left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%`, width: `${(w / W) * 100}%`, height: `${(h / H) * 100}%` }}
          >
            <span className={cx('flex h-full w-full flex-col overflow-hidden rounded-[14px] text-left', big ? 'justify-between p-3' : 'items-center justify-center')} style={{ background: `color-mix(in srgb, ${c.color} 34%, var(--ios-card))` }}>
              <span className={cx('leading-none', big ? 'text-[28px]' : mid ? 'text-[22px]' : 'text-[15px]')}>{c.icon}</span>
              {big ? (
                <span>
                  <span className="line-clamp-2 text-[14px] leading-tight">{c.name}</span>
                  <span className="block font-display text-[22px] font-bold leading-tight tabular-nums">{money0(v)}</span>
                </span>
              ) : (
                mid && <span className="mt-1 text-[14px] font-semibold tabular-nums">{money0(v)}</span>
              )}
            </span>
          </button>
        )
      })}
    </div>
  )
}
