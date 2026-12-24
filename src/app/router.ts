import { useSyncExternalStore } from 'react'

export type Route = 'hoy' | 'gastos' | 'plata'

/** Router mínimo en memoria (los artefactos de Claude no permiten rutas en el hash) */
let route: Route = 'hoy'
const listeners = new Set<() => void>()

export const useRoute = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => route,
  )

export const go = (r: Route) => {
  route = r
  listeners.forEach((l) => l())
  window.scrollTo(0, 0)
}
