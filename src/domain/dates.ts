import { addDays as add, differenceInCalendarDays, format, getISODay, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'

/** El primer año de la aventura. */
export const FIRST_YEAR = 2027

export const dayOf = (d: Date) => format(d, 'yyyy-MM-dd')
export const addDays = (day: string, n: number) => dayOf(add(parseISO(day), n))
export const diffDays = (a: string, b: string) => differenceInCalendarDays(parseISO(a), parseISO(b))
export const yearOf = (day: string) => Number(day.slice(0, 4))
export const monthOf = (day: string) => day.slice(0, 7)
/** Lunes de la semana. Sirve como identificador de semana, también entre años. */
export const weekOf = (day: string) => addDays(day, 1 - getISODay(parseISO(day)))
export const daysInMonth = (month: string) => new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate()
export const daysInYear = (year: number) => diffDays(`${year + 1}-01-01`, `${year}-01-01`)
export const monthsOf = (year: number) => Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`)

export function eachDay(from: string, to: string): string[] {
  const n = diffDays(to, from)
  return n < 0 ? [] : Array.from({ length: n + 1 }, (_, i) => addDays(from, i))
}

const fmt = (day: string, pattern: string) => format(parseISO(day), pattern, { locale: es })
export const longDate = (day: string) => fmt(day, "EEEE d 'de' MMMM")
export const weekdayDate = (day: string) => fmt(day, 'EEE d MMM')
export const shortDate = (day: string) => fmt(day, 'd MMM yyyy')
export const monthName = (month: string) => {
  const s = fmt(`${month}-01`, 'LLLL')
  return s[0]!.toUpperCase() + s.slice(1)
}
export const monthShort = (month: string) => monthName(month).slice(0, 3)
