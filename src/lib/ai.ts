import type { AppData } from '../db/hooks'
import type { DateStr, ID } from '../types'
import { fmtDayLong, today } from './dates'
import { capability } from './platform'

/**
 * IA con Claude (capacidad `sample` del visor de artefactos): usa la cuenta
 * de Claude de quien mira la página. Fuera de Claude no está disponible.
 */

interface SampleOpts {
  signal?: AbortSignal
  modelTier?: 'quick' | 'default' | 'complex'
  cache?: boolean
}
export interface SampleFn {
  (input: string, opts?: SampleOpts): Promise<{ text: string }>
  json<T>(input: string, opts?: SampleOpts): Promise<T>
}

export const getAI = () => capability<SampleFn>('sample')

export function aiErrorText(e: unknown) {
  const code = (e as { code?: string })?.code
  switch (code) {
    case 'cancelled':
      return ''
    case 'not_granted':
    case 'sampling_disabled':
    case 'not_declared':
      return 'Para usar la IA tenés que permitir que la app use Claude.'
    case 'rate_limited':
      return 'Demasiadas consultas seguidas. Probá de nuevo en un rato.'
    case 'invalid_json':
    case 'empty_completion':
      return 'No entendí bien la respuesta. Probá de nuevo o escribilo de otra forma.'
    case 'prompt_too_large':
      return 'Es demasiado texto de una vez. Pegá menos filas.'
    case 'refused':
      return 'La IA no quiso procesar eso. Probá con otro texto.'
    default:
      return 'No se pudo ahora. Probá de nuevo.'
  }
}

const catalog = (data: AppData) =>
  data.categories
    .filter((c) => !c.archived)
    .map((c) => `${c.id}: ${c.name} (${c.type === 'ingreso' ? 'ingreso' : 'gasto'})`)
    .join('\n')

export interface Draft {
  date: DateStr
  amount: number
  kind: 'gasto' | 'ingreso'
  categoryId?: ID
  note: string
  refund: boolean
  confidence: number
}

/** Texto libre o filas pegadas de un Excel → movimientos */
export async function aiParseMovements(ai: SampleFn, text: string, data: AppData, signal?: AbortSignal): Promise<Draft[]> {
  const prompt = `Sos el asistente de una app personal de gastos (España, euros). Hoy es ${fmtDayLong(today())} (${today()}).
Convertí lo que manda el usuario en movimientos de dinero.

Categorías disponibles (id: nombre):
${catalog(data)}

Reglas:
- Un elemento por cada gasto o ingreso. Si es una tabla pegada (Excel, CSV, extracto), cada fila con importe es un movimiento; ignorá saldos, totales y cabeceras.
- "amount": número positivo en euros. "kind": "gasto" o "ingreso".
- "refund": true si es plata que le devolvieron por un gasto compartido (ej. "me pasaron 8 € de las birras", "Bizum recibido"); en ese caso kind = "gasto" y la categoría es la del gasto original.
- "date": AAAA-MM-DD. Resolvé "ayer", "el sábado", "el 3". Si no hay fecha, usá hoy.
- "categoryId": el id exacto de la lista que mejor encaje, o null si no hay forma de saberlo.
- "note": descripción corta y clara en español (ej. "Pádel con Tomás", "Súper Lidl"). Si hay un comercio, nombralo.
- "confidence": 0 a 1, qué tan seguro estás de la categoría.
Respondé solo con un array JSON, por ejemplo:
[{"date":"${today()}","amount":12,"kind":"gasto","categoryId":"id","note":"Pádel con Tomás","refund":false,"confidence":0.9}]

Lo que mandó el usuario:
"""
${text.slice(0, 30000)}
"""`
  const raw = await ai.json<unknown>(prompt, { signal, cache: false })
  const ids = new Set(data.categories.map((c) => c.id))
  const list = Array.isArray(raw) ? raw : []
  return list
    .map((r) => {
      const o = (r ?? {}) as Record<string, unknown>
      const amount = Math.abs(Number(o.amount))
      const date = /^\d{4}-\d{2}-\d{2}$/.test(String(o.date)) ? String(o.date) : today()
      const cat = typeof o.categoryId === 'string' && ids.has(o.categoryId) ? o.categoryId : undefined
      return {
        date,
        amount: Math.round(amount * 100) / 100,
        kind: o.kind === 'ingreso' ? 'ingreso' : 'gasto',
        categoryId: cat,
        note: String(o.note ?? '').slice(0, 80),
        refund: o.refund === true,
        confidence: Math.max(0, Math.min(1, Number(o.confidence) || 0)),
      } as Draft
    })
    .filter((d) => d.amount > 0 && Number.isFinite(d.amount))
}
