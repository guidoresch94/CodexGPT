import type { AppData } from '../db/hooks'
import { net } from '../lib/calc'
import { money } from '../lib/format'
import { merchantLabel } from '../lib/importer'
import type { Transaction } from '../types'
import { CatIcon, cx } from './ui'

export const txTitle = (t: Transaction, data: AppData) => t.note || merchantLabel(t) || data.catMap.get(t.categoryId ?? '')?.name || 'Sin nombre'

export function TxRow({ t, data, onClick }: { t: Transaction; data: AppData; onClick: () => void }) {
  const c = data.catMap.get(t.categoryId ?? '')
  const inn = t.kind === 'ingreso' || t.refund
  // Lo que no cuenta (lo pagó otro, o es la devolución de eso) se ve en gris con su importe real
  const zero = t.kind === 'neutro' || (t.kind === 'gasto' && !t.refund && net(t) === 0)
  const icon = t.kind === 'inversion' ? '📈' : t.kind === 'neutro' ? '↩️' : (c?.icon ?? '❓')
  const color = t.kind === 'inversion' ? '#12a594' : (c?.color ?? '#94a3b8')
  const base = t.kind === 'inversion' ? 'Inversión' : t.kind === 'neutro' ? 'No cuenta' : (c?.name ?? 'Sin categoría')
  const extra = t.pending ? 'para revisar' : zero && t.kind === 'gasto' ? 'no cuenta' : t.refund ? 'te devolvieron' : t.shared ? `tu parte de ${money(t.shared.total)}` : ''
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-ios-fill">
      <CatIcon icon={icon} color={color} />
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-[17px] leading-snug">{txTitle(t, data)}</span>
        <span className={cx('block truncate text-[14px]', t.pending ? 'font-medium text-amber-700 dark:text-amber-400' : 'text-slate-500')}>{[base, extra].filter(Boolean).join(' · ')}</span>
      </span>
      <span className={cx('shrink-0 text-[17px] font-semibold tabular-nums', zero ? 'font-normal text-slate-500' : inn && 'text-emerald-600 dark:text-emerald-400')}>
        {inn ? '+' : ''}
        {money(zero ? t.amount : Math.abs(net(t)))}
      </span>
    </button>
  )
}
