import { ArrowLeft, ChevronRight, Download, Upload, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { go } from '../../app/router'
import { db } from '../../db/schema'
import type { AppData } from '../../db/hooks'
import { download, exportBackup, importBackup, transactionsXlsx } from '../../db/backup'
import { resetAll } from '../../db/seed'
import { today } from '../../lib/dates'
import { parseAmount } from '../../lib/format'
import type { Backup, Settings, Theme } from '../../types'
import { useSyncStatus } from '../../db/cloud'
import { useToast } from '../../components/Toast'
import { Button, Card, Field, Input, List, PageHeader, Segmented, SectionTitle, Sheet } from '../../components/ui'

export function Ajustes({ data }: { data: AppData }) {
  const toast = useToast()
  const { settings } = data
  const fileRef = useRef<HTMLInputElement>(null)
  const [method, setMethod] = useState('')
  const sync = useSyncStatus()
  /** Confirmación dentro de la app (el visor de Claude no muestra confirm()) */
  const [ask, setAsk] = useState<{ text: string; ok: string; run: () => Promise<void> } | null>(null)

  const set = (patch: Partial<Settings>) => db.settings.put({ ...settings, ...patch })

  const exportJson = async () => {
    const b = await exportBackup()
    download(`mi-vida-${today()}.json`, JSON.stringify(b, null, 2), 'application/json')
    toast({ text: 'Copia descargada' })
  }

  const importJson = async (file?: File) => {
    if (!file) return
    try {
      const parsed = JSON.parse(await file.text()) as Backup
      if (parsed?.app !== 'mi-vida') throw new Error()
      setAsk({
        text: `Esto reemplaza TODOS tus datos actuales por los de la copia (${parsed.transactions?.length ?? 0} movimientos).`,
        ok: 'Restaurar copia',
        run: async () => {
          await importBackup(parsed)
          toast({ text: 'Copia restaurada' })
        },
      })
    } catch {
      toast({ text: 'Ese archivo no es una copia de esta app.' })
    } finally {
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const exportXlsx = () =>
    download(`movimientos-${today()}.xlsx`, transactionsXlsx(data.transactions, data.catMap, (id) => data.fundMap.get(id ?? '')?.name ?? ''), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')

  const reset = () =>
    setAsk({
      text: 'Se borran todos los movimientos, categorías, topes y ahorros, también en tu cuenta de Claude. No se puede deshacer: descargá antes una copia.',
      ok: 'Borrar todo',
      run: async () => {
        await resetAll()
        toast({ text: 'App reiniciada' })
      },
    })

  const addMethod = () => {
    const m = method.trim()
    if (!m || settings.paymentMethods.includes(m)) return
    set({ paymentMethods: [...settings.paymentMethods, m] })
    setMethod('')
  }

  return (
    <div className="mx-auto max-w-2xl">
      <button onClick={() => go('inicio')} className="flex min-h-11 items-center gap-1 text-[17px] text-accent">
        <ArrowLeft size={20} /> Inicio
      </button>
      <PageHeader title="Ajustes" />

      <SectionTitle>Tu sueldo</SectionTitle>
      <Card className="space-y-4">
        <Field label="Neto al mes (€)" hint="Para saber cuánto te dejan libre los topes.">
          <Input inputMode="decimal" defaultValue={String(settings.monthlyIncome)} onBlur={(e) => set({ monthlyIncome: parseAmount(e.target.value) })} />
        </Field>
      </Card>

      <SectionTitle>Apariencia</SectionTitle>
      <Card>
        <Segmented<Theme>
          value={settings.theme}
          onChange={(theme) => set({ theme })}
          options={[
            { value: 'oscuro', label: 'Oscuro' },
            { value: 'claro', label: 'Claro' },
            { value: 'sistema', label: 'Automático' },
          ]}
        />
      </Card>

      <SectionTitle>Personalizar</SectionTitle>
      <List>
        <LinkRow label="Categorías y topes" onClick={() => go('categorias')} />
        <LinkRow label="Ahorros" onClick={() => go('metas', 'ahorros')} />
      </List>

      <SectionTitle>Métodos de pago</SectionTitle>
      <Card>
        <div className="flex flex-wrap gap-2">
          {settings.paymentMethods.map((m) => (
            <span key={m} className="flex items-center gap-1 rounded-full bg-ios-fill py-1 pl-4 pr-1 text-[15px]">
              {m}
              <button onClick={() => set({ paymentMethods: settings.paymentMethods.filter((x) => x !== m) })} aria-label={`Quitar ${m}`} className="grid h-9 w-9 place-items-center rounded-full">
                <X size={16} />
              </button>
            </span>
          ))}
        </div>
        <div className="mt-3 flex gap-2">
          <Input value={method} onChange={(e) => setMethod(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addMethod()} placeholder="Ej. Revolut" />
          <Button variant="soft" onClick={addMethod}>Agregar</Button>
        </div>
      </Card>

      <SectionTitle>Copia de seguridad</SectionTitle>
      <Card className="space-y-2">
        <SyncLine status={sync} />
        <div className="grid grid-cols-2 gap-2">
          <Button variant="soft" className="flex items-center justify-center gap-2" onClick={exportJson}><Download size={16} /> Exportar</Button>
          <Button variant="soft" className="flex items-center justify-center gap-2" onClick={() => fileRef.current?.click()}><Upload size={16} /> Importar</Button>
        </div>
        <Button variant="ghost" className="w-full" onClick={exportXlsx}>Todos los movimientos en Excel</Button>
        <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => importJson(e.target.files?.[0])} />
      </Card>

      <SectionTitle>Datos</SectionTitle>
      <Card className="space-y-2">
        <Button variant="danger" className="w-full" onClick={reset}>Empezar de cero</Button>
      </Card>


      <Sheet open={!!ask} onClose={() => setAsk(null)} title="¿Seguro?">
        {ask && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600 dark:text-slate-300">{ask.text}</p>
            <div className="flex gap-2">
              <Button variant="soft" className="flex-1" onClick={() => setAsk(null)}>Cancelar</Button>
              <Button
                variant="danger"
                className="flex-1 font-semibold"
                onClick={async () => {
                  const a = ask
                  setAsk(null)
                  await a.run()
                }}
              >
                {ask.ok}
              </Button>
            </div>
          </div>
        )}
      </Sheet>
    </div>
  )
}

function LinkRow({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex w-full items-center justify-between px-4 py-3.5 text-left text-[17px]">
      {label}
      <ChevronRight size={16} className="text-slate-400" />
    </button>
  )
}

function SyncLine({ status }: { status: ReturnType<typeof useSyncStatus> }) {
  const text: Record<typeof status, string> = {
    local: 'Tus datos se guardan en este dispositivo. Descargá una copia de vez en cuando.',
    conectando: 'Conectando con tu cuenta de Claude…',
    guardando: 'Guardando en tu cuenta de Claude…',
    guardado: 'Guardado en tu cuenta de Claude: lo verás igual en el celu y en la compu.',
    error: 'No se pudo guardar en tu cuenta ahora mismo. Tus datos siguen en este dispositivo; se reintentará con el próximo cambio.',
  }
  const tone = status === 'guardado' ? 'text-emerald-600 dark:text-emerald-400' : status === 'error' ? 'text-amber-600 dark:text-amber-400' : 'text-slate-500 dark:text-slate-400'
  return <p className={`text-[15px] ${tone}`}>{text[status]}</p>
}
