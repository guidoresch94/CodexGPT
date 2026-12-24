import { useMemo } from 'react'
import { useActions } from '../../app/actions'
import type { AppData } from '../../db/hooks'
import { db } from '../../db/schema'
import { usageRank } from '../../lib/calc'
import { fmtDayLong } from '../../lib/dates'
import { money } from '../../lib/format'
import { merchantKeyOf, merchantLabel } from '../../lib/importer'
import { useToast } from '../../components/Toast'
import { txTitle } from '../../components/TxRow'
import { cx, SectionTitle } from '../../components/ui'

/** Lo que entró con dudas, de a una tarjeta: un toque, se aprende y pasa la siguiente */
export function Revisar({ data }: { data: AppData }) {
  const toast = useToast()
  const { openTx } = useActions()
  const list = useMemo(() => data.transactions.filter((t) => t.pending || (t.kind === 'gasto' && !t.categoryId)), [data.transactions])
  const usage = useMemo(() => usageRank(data.transactions, data.until), [data.transactions, data.until])
  const t = list[0]
  if (!t) return null

  const key = t.merchant ? merchantKeyOf(t) : ''
  const same = key ? list.filter((x) => x.merchant && merchantKeyOf(x) === key) : [t]
  const options = data.categories
    .filter((c) => !c.archived && (t.kind === 'ingreso' ? c.type === 'ingreso' : c.type !== 'ingreso'))
    .sort((a, b) => Number(b.id === t.categoryId) - Number(a.id === t.categoryId) || (usage.get(b.id) ?? 0) - (usage.get(a.id) ?? 0))
    .slice(0, 6)

  const pick = async (categoryId: string) => {
    const rules = data.settings.merchantRules ?? {}
    await db.transaction('rw', [db.transactions, db.settings], async () => {
      await db.transactions.bulkPut(same.map(({ pending: _, ...x }) => ({ ...x, categoryId })))
      if (key) await db.settings.update('main', { merchantRules: { ...rules, [key]: categoryId } })
    })
    toast({
      text: `${merchantLabel(t) || 'Listo'}: ${data.catMap.get(categoryId)?.name}`,
      action: {
        label: 'Deshacer',
        run: async () => {
          await db.transactions.bulkPut(same)
          await db.settings.update('main', { merchantRules: rules })
        },
      },
    })
  }

  return (
    <>
      <SectionTitle action={<span className="text-[16px] text-slate-500">{list.length === 1 ? 'queda 1' : `quedan ${list.length}`}</span>}>Para revisar</SectionTitle>
      <div className="relative" style={{ paddingBottom: list.length > 1 ? 10 : 0 }}>
        {list.length > 1 && <div aria-hidden className="absolute inset-x-4 bottom-0 h-12 rounded-[22px] bg-ios-card opacity-60" />}
        <div key={t.id} className="card-in relative rounded-[22px] bg-ios-card p-5 shadow-[0_1px_0_var(--ios-sep)]">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[20px] font-semibold leading-tight">{txTitle(t, data)}</p>
              <p className="mt-0.5 text-[15px] text-slate-500 first-letter:uppercase">
                {fmtDayLong(t.date)}
                {same.length > 1 && ` · son ${same.length}`}
              </p>
            </div>
            <p className="shrink-0 font-display text-[26px] font-bold leading-none tabular-nums">{money(t.amount)}</p>
          </div>
          <p className="mt-4 text-[16px]">¿Qué fue?</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {options.map((c) => (
              <button key={c.id} onClick={() => pick(c.id)} className={cx('press min-h-11 rounded-full px-4 text-[16px] font-medium', c.id === t.categoryId ? 'bg-accent text-white dark:text-black' : 'bg-ios-fill')}>
                {c.icon} {c.name}
              </button>
            ))}
            <button onClick={() => openTx(t)} className="press min-h-11 rounded-full px-4 text-[16px] font-medium text-accent">
              Otra cosa
            </button>
          </div>
        </div>
      </div>
    </>
  )
}
