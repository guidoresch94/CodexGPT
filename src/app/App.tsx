import { ChartColumn, House, List, Plus, Target } from 'lucide-react'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useData } from '../db/hooks'
import { ensureData } from '../db/seed'
import { connectCloud, pullFromCloud, startAutoSave } from '../db/cloud'
import { ToastProvider } from '../components/Toast'
import { Button, cx, Sheet } from '../components/ui'
import { Inicio } from '../modules/inicio/Inicio'
import { Movimientos } from '../modules/finanzas/Movimientos'
import { Categorias } from '../modules/finanzas/Categorias'
import { CategorySheet } from '../modules/finanzas/CategorySheet'
import { TxForm } from '../modules/finanzas/TxForm'
import { Importar } from '../modules/finanzas/Importar'
import { Asistente } from '../modules/finanzas/Asistente'
import { Analisis } from '../modules/analisis/Analisis'
import { Metas } from '../modules/metas/Metas'
import { Ajustes } from '../modules/ajustes/Ajustes'
import { ActionsCtx, type TxDraft } from './actions'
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

function Shell() {
  const data = useData()
  const { route, param } = useRoute()
  const [tx, setTx] = useState<TxDraft | null>(null)
  const [cat, setCat] = useState<string | null>(null)
  const openTx = useCallback((initial?: TxDraft) => setTx(initial ?? {}), [])
  const closeTx = useCallback(() => setTx(null), [])
  const openCategory = useCallback((id: string) => setCat(id), [])
  const closeCat = useCallback(() => setCat(null), [])
  useTheme(data?.settings.theme)

  if (!data) return <Splash />

  const pages: Record<Route, () => ReactNode> = {
    inicio: () => <Inicio data={data} />,
    movimientos: () => <Movimientos data={data} filter={param} />,
    analisis: () => <Analisis data={data} />,
    metas: () => <Metas data={data} tab={param} />,
    ajustes: () => <Ajustes data={data} />,
    categorias: () => <Categorias data={data} />,
    importar: () => <Importar data={data} />,
    asistente: () => <Asistente data={data} />,
  }
  const c = cat ? data.catMap.get(cat) : undefined

  return (
    <ActionsCtx.Provider value={{ openTx, openCategory }}>
      <main className="mx-auto min-h-dvh max-w-lg px-4 pb-28 pt-2 lg:max-w-5xl">
        <div key={route + (param ?? '')} className="animate-page">
          {pages[route]()}
        </div>
      </main>
      <BottomNav route={route} onAdd={() => openTx()} />
      <Sheet open={!!c} onClose={closeCat} title={c ? `${c.icon} ${c.name}` : ''}>
        {c && <CategorySheet key={c.id} data={data} id={c.id} onClose={closeCat} />}
      </Sheet>
      <Sheet open={!!tx} onClose={closeTx} title={tx?.id ? 'Editar movimiento' : 'Nuevo movimiento'} full>
        {tx && <TxForm key={tx.id ?? 'new'} data={data} initial={tx} onClose={closeTx} />}
      </Sheet>
    </ActionsCtx.Provider>
  )
}

const NAV: { route: Route; label: string; icon: typeof House; also?: Route[] }[] = [
  { route: 'inicio', label: 'Inicio', icon: House, also: ['ajustes'] },
  { route: 'movimientos', label: 'Movimientos', icon: List, also: ['importar', 'asistente'] },
  { route: 'analisis', label: 'Análisis', icon: ChartColumn },
  { route: 'metas', label: 'Metas', icon: Target, also: ['categorias'] },
]

function BottomNav({ route, onAdd }: { route: Route; onAdd: () => void }) {
  const item = (n: (typeof NAV)[number]) => {
    const on = route === n.route || n.also?.includes(route)
    return (
      <button key={n.route} onClick={() => go(n.route)} aria-current={on ? 'page' : undefined} className={cx('press flex min-h-[54px] flex-1 flex-col items-center justify-center gap-0.5 text-[12px] font-medium', on ? 'text-accent' : 'text-slate-500')}>
        <n.icon size={24} strokeWidth={on ? 2.4 : 1.8} />
        {n.label}
      </button>
    )
  }
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-ios-sep bg-ios-bg/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl">
      <div className="mx-auto flex max-w-lg items-center px-1">
        {NAV.slice(0, 2).map(item)}
        <button onClick={onAdd} aria-label="Agregar movimiento" className="press mx-1 grid h-[50px] w-[50px] shrink-0 place-items-center rounded-full bg-accent text-white dark:text-black">
          <Plus size={28} strokeWidth={2.5} />
        </button>
        {NAV.slice(2).map(item)}
      </div>
    </nav>
  )
}
