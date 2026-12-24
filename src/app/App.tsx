import { Landmark, LayoutGrid, Plus, Sun } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useData } from '../db/hooks'
import { ensureData } from '../db/seed'
import { connectCloud, pullFromCloud, startAutoSave } from '../db/cloud'
import { ToastProvider } from '../components/Toast'
import { Button, cx, Sheet } from '../components/ui'
import { Hoy } from '../modules/hoy/Hoy'
import { Gastos } from '../modules/gastos/Gastos'
import { Plata } from '../modules/plata/Plata'
import { TxForm } from '../modules/hojas/TxForm'
import { CategorySheet } from '../modules/hojas/CategorySheet'
import { Cargar } from '../modules/hojas/Cargar'
import { Ajustes } from '../modules/hojas/Ajustes'
import { ActionsCtx, type Actions, type TxDraft } from './actions'
import { go, useRoute, type Route } from './router'

type Stage = 'cargando' | 'lista' | 'sin-nube'

export function App() {
  const [stage, setStage] = useState<Stage>('cargando')
  const boot = useCallback(async () => {
    setStage('cargando')
    // Como artefacto de Claude manda la copia de la cuenta. Si no se puede leer, no se sigue:
    // empezar con datos vacíos y guardarlos pisaría los buenos.
    const cloud = await connectCloud()
    if (cloud && (await pullFromCloud()) === 'error') return setStage('sin-nube')
    await ensureData()
    setStage('lista')
    if (cloud) startAutoSave()
  }, [])
  useEffect(() => {
    void boot()
  }, [boot])
  if (stage === 'sin-nube')
    return (
      <div className="mx-auto grid min-h-dvh max-w-sm place-content-center gap-3 p-6 text-center">
        <p className="text-[22px] font-semibold">No pude leer tus datos</p>
        <p className="text-[17px] text-slate-500">Siguen guardados en tu cuenta de Claude. Revisá la conexión y probá de nuevo.</p>
        <Button onClick={boot}>Reintentar</Button>
      </div>
    )
  return <ToastProvider>{stage === 'lista' ? <Shell /> : <Splash />}</ToastProvider>
}

function Splash() {
  return <div className="grid min-h-dvh place-items-center text-[17px] text-slate-500">Cargando tus gastos…</div>
}

function useTheme(theme: string | undefined) {
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const root = document.documentElement
    const apply = () => {
      const viewer = root.dataset.theme
      const dark = theme === 'oscuro' || (theme === 'sistema' && (viewer ? viewer === 'dark' : mq.matches))
      root.classList.toggle('dark', dark)
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#000000' : '#f2f2f7')
    }
    apply()
    const obs = new MutationObserver(apply)
    obs.observe(root, { attributes: true, attributeFilter: ['data-theme'] })
    mq.addEventListener('change', apply)
    return () => {
      obs.disconnect()
      mq.removeEventListener('change', apply)
    }
  }, [theme])
}

type Open = { is: 'tx'; draft: TxDraft } | { is: 'cat'; id: string; month?: string } | { is: 'cargar' } | { is: 'ajustes' }

function Shell() {
  const data = useData()
  const route = useRoute()
  // Hojas apiladas: desde una categoría o desde Ajustes se puede abrir otra encima
  const [stack, setStack] = useState<Open[]>([])
  const push = useCallback((o: Open) => setStack((s) => [...s, o]), [])
  const close = useCallback(() => setStack((s) => s.slice(0, -1)), [])
  const actions = useMemo<Actions>(
    () => ({
      openTx: (draft) => push({ is: 'tx', draft: draft ?? {} }),
      openCategory: (id, month) => push({ is: 'cat', id, month }),
      openCargar: () => push({ is: 'cargar' }),
      openAjustes: () => push({ is: 'ajustes' }),
    }),
    [push],
  )
  useTheme(data?.settings.theme)

  if (!data) return <Splash />

  const sheet = (o: Open): { title: string; full?: boolean; body: ReactNode } => {
    if (o.is === 'tx') return { title: o.draft.id ? 'Editar movimiento' : 'Nuevo movimiento', full: true, body: <TxForm data={data} initial={o.draft} onClose={close} /> }
    if (o.is === 'cargar') return { title: 'Cargar movimientos', body: <Cargar data={data} onClose={close} /> }
    if (o.is === 'ajustes') return { title: 'Ajustes', full: true, body: <Ajustes data={data} /> }
    const c = data.catMap.get(o.id)
    return { title: c ? `${c.icon} ${c.name}` : 'Categoría', full: true, body: <CategorySheet data={data} id={o.id} month={o.month} onClose={close} /> }
  }

  return (
    <ActionsCtx.Provider value={actions}>
      <main className="mx-auto min-h-dvh max-w-lg px-4 pb-32 lg:max-w-5xl">
        <div key={route} className="animate-page">
          {route === 'hoy' ? <Hoy data={data} /> : route === 'gastos' ? <Gastos data={data} /> : <Plata data={data} />}
        </div>
      </main>
      <Nav route={route} onAdd={() => actions.openTx()} />
      {stack.map((o, i) => {
        const s = sheet(o)
        return (
          <Sheet key={i} open onClose={close} title={s.title} full={s.full} top={i === stack.length - 1}>
            {s.body}
          </Sheet>
        )
      })}
    </ActionsCtx.Provider>
  )
}

const NAV: { route: Route; label: string; icon: typeof Sun }[] = [
  { route: 'hoy', label: 'Hoy', icon: Sun },
  { route: 'gastos', label: 'Gastos', icon: LayoutGrid },
  { route: 'plata', label: 'Plata', icon: Landmark },
]

/** Barra flotante: tres pantallas y el botón para anotar, al alcance del pulgar */
function Nav({ route, onAdd }: { route: Route; onAdd: () => void }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center gap-3 px-4 pb-[max(env(safe-area-inset-bottom),14px)]">
      <nav className="pointer-events-auto flex flex-1 rounded-full bg-ios-card/90 p-1.5 shadow-[0_6px_28px_rgba(0,0,0,0.16)] ring-1 ring-ios-sep backdrop-blur-xl sm:max-w-sm">
        {NAV.map((n) => {
          const on = route === n.route
          return (
            <button key={n.route} onClick={() => go(n.route)} aria-current={on ? 'page' : undefined} className={cx('press flex min-h-12 flex-1 items-center justify-center gap-1.5 rounded-full text-[15px] font-semibold', on ? 'bg-accent/12 text-accent' : 'text-slate-500')}>
              <n.icon size={20} strokeWidth={on ? 2.4 : 2} />
              {n.label}
            </button>
          )
        })}
      </nav>
      <button onClick={onAdd} aria-label="Anotar un gasto" className="press pointer-events-auto grid h-[60px] w-[60px] shrink-0 place-items-center rounded-full bg-accent text-white shadow-[0_6px_28px_rgba(0,0,0,0.2)] dark:text-black">
        <Plus size={30} strokeWidth={2.5} />
      </button>
    </div>
  )
}
