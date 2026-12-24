import { createContext, useContext } from 'react'
import type { Transaction } from '../types'

export type TxDraft = Partial<Transaction>

/** Todo lo que no es una de las tres pantallas se abre como hoja encima */
export interface Actions {
  /** Movimiento, vacío o para editar */
  openTx: (initial?: TxDraft) => void
  /** Ficha de una categoría; con mes, abre en ese mes */
  openCategory: (id: string, month?: string) => void
  /** Pegar un extracto o contar gastos con palabras */
  openCargar: () => void
  openAjustes: () => void
}

const none = () => {}
export const ActionsCtx = createContext<Actions>({ openTx: none, openCategory: none, openCargar: none, openAjustes: none })
export const useActions = () => useContext(ActionsCtx)
