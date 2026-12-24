import { createContext, useContext } from 'react'
import type { Transaction } from '../types'

export type TxDraft = Partial<Transaction>

export interface Actions {
  /** Abre el formulario de movimiento (vacío o para editar) */
  openTx: (initial?: TxDraft) => void
  /** Abre la ficha de una categoría: evolución, comercios y tope */
  openCategory: (id: string) => void
}

export const ActionsCtx = createContext<Actions>({ openTx: () => {}, openCategory: () => {} })
export const useActions = () => useContext(ActionsCtx)
