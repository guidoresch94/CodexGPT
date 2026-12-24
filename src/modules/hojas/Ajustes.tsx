import { ChevronRight, Download, Plus, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { db } from '../../db/schema'
import type { AppData } from '../../db/hooks'
import { download, exportBackup, importBackup, transactionsXlsx } from '../../db/backup'
import { resetAll } from '../../db/seed'
import { today } from '../../lib/dates'
import { money0, parseAmount } from '../../lib/format'
import type { Backup, Category, Settings, Theme } from '../../types'
import { CategoryEditor } from './CategoryEditor'
import { useSyncStatus } from '../../db/cloud'
import { useToast } from '../../components/Toast'
import { Button, Card, CatIcon, Field, Input, List, Segmented, SectionTitle, Sheet } from '../../components/ui'

export function Ajustes({ data }: { data: AppData }) {
  const toast = useToast()
  const { settings } = data
  const fileRef = useRef<HTMLInputElement>(null)
  const [cat, setCat] = useState<Partial<Category> | null>(null)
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
    download(`movimientos-${today()}.xlsx`, transactionsXlsx(data.transactions, data.catMap), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')

  const reset = () =>
    setAsk({
      text: 'Se borran todos los movimientos, categorías y topes, también en tu cuenta de Claude. No se puede deshacer: descargá antes una copia.',
      ok: 'Borrar todo',
      run: async () => {
        await resetAll()
        toast({ text: 'App reiniciada' })
      },
    })

  return (
    <div>
      <Card>
        <Field label="Tu sueldo neto al mes (€)" hint="Para calcular cuánto te queda en un mes normal.">
          <Input inputMode="decimal" defaultValue={String(settings.monthlyIncome).replace('.', ',')} onBlur={(e) => set({ monthlyIncome: parseAmount(e.target.value) })} />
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

      <SectionTitle
        action={
          <button onClick={() => setCat({})} className="press flex min-h-11 items-center gap-1 text-[16px] font-medium text-accent">
            <Plus size={18} /> Nueva
          </button>
        }
      >
        Categorías
      </SectionTitle>
      <List>
        {[...data.categories]
          .sort((a, b) => Number(a.archived) - Number(b.archived) || a.order - b.order)
          .map((c) => (
            <button key={c.id} onClick={() => setCat(c)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left active:bg-ios-fill">
              <CatIcon icon={c.icon} color={c.color} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[17px]">{c.name}</span>
                <span className="block text-[14px] text-slate-500">
                  {c.archived ? 'Archivada' : { variable: 'Día a día', fijo: 'Fijo', puntual: 'Puntual', ingreso: 'Ingreso' }[c.type]}
                  {c.monthlyBudget > 0 && ` · tope ${money0(c.monthlyBudget)}`}
                </span>
              </span>
              <ChevronRight size={18} className="text-slate-400" />
            </button>
          ))}
      </List>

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


      <Sheet open={!!cat} onClose={() => setCat(null)} title={cat?.id ? 'Editar categoría' : 'Nueva categoría'}>
        {cat && <CategoryEditor key={cat.id ?? 'nueva'} data={data} initial={cat} onSaved={() => setCat(null)} />}
      </Sheet>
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
