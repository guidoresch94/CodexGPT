import { Sparkles } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { AppData } from '../../db/hooks'
import { commitImport, saveDrafts } from '../../db/importTx'
import { aiErrorText, aiParseMovements, getAI, type Draft, type SampleFn } from '../../lib/ai'
import { fmtDate } from '../../lib/dates'
import { money } from '../../lib/format'
import { classifyRows, isAlreadyImported, parseBankRows, type Classified } from '../../lib/importer'
import { readDelimited, readSpreadsheet, type Rows } from '../../lib/xlsx'
import { useToast } from '../../components/Toast'
import { Button, CatIcon, List } from '../../components/ui'

type Found = { is: 'banco'; items: Classified[] } | { is: 'ia'; drafts: Draft[] }

/** Una sola entrada: filas del banco o gastos contados con palabras. Lo dudoso queda en «Para revisar». */
export function Cargar({ data, onClose }: { data: AppData; onClose: () => void }) {
  const toast = useToast()
  const file = useRef<HTMLInputElement>(null)
  const [text, setText] = useState('')
  const [ai, setAi] = useState<SampleFn | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [found, setFound] = useState<Found | null>(null)
  useEffect(() => {
    void getAI().then((s) => setAi(() => s))
  }, [])

  const fromBank = (rows: Rows) => {
    const bank = parseBankRows(rows)
    if (bank.length) setFound({ is: 'banco', items: classifyRows(bank, data.categories, data.settings.merchantRules ?? {}, data.transactions) })
    return bank.length > 0
  }

  const read = async () => {
    setError('')
    try {
      if (fromBank(readDelimited(text))) return
    } catch {
      // No son filas del banco: se prueba con la IA
    }
    if (!ai) return setError('No reconocí esas filas. Copialas del Excel del banco con la fecha, el concepto y el importe.')
    setBusy(true)
    try {
      const drafts = await aiParseMovements(ai, text, data)
      if (drafts.length) setFound({ is: 'ia', drafts })
      else setError('No encontré ningún importe ahí.')
    } catch (e) {
      setError(aiErrorText(e))
    } finally {
      setBusy(false)
    }
  }

  const onFile = async (f?: File) => {
    if (!f) return
    setError('')
    try {
      if (!fromBank(readSpreadsheet(await f.arrayBuffer()))) setError('Ese archivo no tiene movimientos.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No pude leer ese archivo.')
    }
  }

  const save = async () => {
    if (!found || busy) return
    setBusy(true)
    const r = found.is === 'ia' ? await saveDrafts(found.drafts) : await commitImport(found.items, { byKey: {}, forceImport: new Set() }, data)
    toast({ text: `${r.created} cargados${r.merged ? `, ${r.merged} ya los tenías a mano` : ''}${r.pending ? `, ${r.pending} para revisar` : ''}` })
    onClose()
  }

  if (found) {
    const rows =
      found.is === 'ia'
        ? found.drafts.map((d, i) => ({ k: String(i), title: d.note, date: d.date, amount: d.amount, inn: d.kind === 'ingreso' || d.refund, cat: d.categoryId, drop: () => setFound({ is: 'ia', drafts: found.drafts.filter((x) => x !== d) }) }))
        : found.items.filter((i) => !isAlreadyImported(i)).map((i, n) => ({ k: i.hash + n, title: i.label, date: i.row.date, amount: Math.abs(i.row.amount), inn: i.row.amount > 0, cat: i.kind === 'inversion' ? undefined : i.categoryId, drop: undefined }))
    const already = found.is === 'banco' ? found.items.length - rows.length : 0
    return (
      <div className="space-y-4">
        <p className="text-[17px]">
          <b className="font-display text-[28px]">{rows.length}</b> {rows.length === 1 ? 'nuevo' : 'nuevos'}
          {already > 0 && <span className="text-slate-500"> · {already} ya estaban</span>}
        </p>
        {rows.length > 0 && (
          <List className="max-h-[46dvh] !overflow-y-auto">
            {rows.map((r) => {
              const c = data.catMap.get(r.cat ?? '')
              return (
                <div key={r.k} className="flex items-center gap-3 px-4 py-2.5">
                  <CatIcon icon={c?.icon ?? '❓'} color={c?.color ?? '#94a3b8'} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[16px]">{r.title}</span>
                    <span className="block text-[14px] text-slate-500">{fmtDate(r.date)}</span>
                  </span>
                  <span className="text-[16px] font-semibold tabular-nums">
                    {r.inn && '+'}
                    {money(r.amount)}
                  </span>
                  {r.drop && (
                    <button onClick={r.drop} className="min-h-11 text-[15px] text-red-600 dark:text-red-400">
                      Quitar
                    </button>
                  )}
                </div>
              )
            })}
          </List>
        )}
        <div className="flex gap-2">
          <Button variant="soft" onClick={() => setFound(null)}>
            Volver
          </Button>
          <Button className="flex-1" disabled={!rows.length || busy} onClick={save}>
            {rows.length ? `Cargar ${rows.length}` : 'Nada nuevo para cargar'}
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <p className="text-[16px] leading-snug text-slate-600 dark:text-slate-300">
        Pegá las filas del Excel del banco{ai && ', o contalo con tus palabras: «12 de pádel ayer, 30 del súper»'}. Lo que ya está no se repite.
      </p>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={7}
        aria-label="Movimientos para cargar"
        placeholder="Pegá acá"
        className="w-full rounded-[18px] bg-ios-card p-4 text-[16px] outline-none ring-accent placeholder:text-slate-500 focus:ring-2"
      />
      {error && <p className="text-[16px] text-red-600 dark:text-red-400">{error}</p>}
      <Button className="flex w-full items-center justify-center gap-2 py-3.5 text-[17px]" disabled={!text.trim() || busy} onClick={read}>
        {busy ? (
          <>
            <Sparkles size={18} className="animate-pulse" /> Leyendo…
          </>
        ) : (
          'Leer'
        )}
      </Button>
      <Button variant="ghost" className="w-full" onClick={() => file.current?.click()}>
        Elegir un archivo Excel
      </Button>
      <input ref={file} type="file" accept=".xlsx,.csv,.txt" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
      <p className="text-center text-[15px] text-slate-500">Lo más fácil: pasale el extracto a Claude en el chat y aparece solo.</p>
    </div>
  )
}
