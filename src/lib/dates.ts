import { addDays, differenceInCalendarDays, endOfMonth, format, getDaysInMonth, parseISO, startOfMonth } from 'date-fns'
import { es } from 'date-fns/locale'
import type { DateStr } from '../types'

export const toISO = (d: Date): DateStr => format(d, 'yyyy-MM-dd')
export const today = (): DateStr => toISO(new Date())

/** Mes en formato AAAA-MM */
export const monthKey = (d: Date | DateStr) => (typeof d === 'string' ? d.slice(0, 7) : format(d, 'yyyy-MM'))

export const monthRange = (key: string) => {
  const d = parseISO(`${key}-01`)
  return { start: toISO(startOfMonth(d)), end: toISO(endOfMonth(d)), days: getDaysInMonth(d) }
}

export const shiftMonth = (key: string, delta: number) => {
  const d = parseISO(`${key}-01`)
  return format(new Date(d.getFullYear(), d.getMonth() + delta, 1), 'yyyy-MM')
}

/** Día de la semana con lunes = 0 */
export const weekdayIndex = (s: DateStr) => (parseISO(s).getDay() + 6) % 7

export const fmtDate = (s: DateStr) => format(parseISO(s), 'dd/MM/yyyy')
export const fmtDayShort = (s: DateStr) => format(parseISO(s), 'EEE d MMM', { locale: es })
export const fmtDay = (s: DateStr) => format(parseISO(s), "d 'de' MMMM", { locale: es })
export const fmtDayLong = (s: DateStr) => format(parseISO(s), "EEEE d 'de' MMMM", { locale: es })
export const fmtMonth = (key: string) => format(parseISO(`${key}-01`), 'MMMM yyyy', { locale: es })
export const fmtMonthShort = (key: string) => format(parseISO(`${key}-01`), 'MMM', { locale: es })

export const daysBetween = (a: DateStr, b: DateStr) => differenceInCalendarDays(parseISO(b), parseISO(a))

export const addDaysISO = (s: DateStr, n: number) => toISO(addDays(parseISO(s), n))
