import type { Book, Reading, Session } from './schema'

export const bySessionOrder = (a: Session, b: Session) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt)

export const pagesBetween = (start: number, end: number) => end - start

export interface Progress {
  page: number
  total?: number
  remaining?: number
  percent?: number
}

/** Recorre las sesiones en orden y dice en qué página quedó la lectura y cuándo llegó al final. */
export function trace(initialPage: number, sessions: Session[], total?: number) {
  let page = initialPage
  let reachedEndOn: string | undefined
  for (const s of [...sessions].sort(bySessionOrder)) {
    page = s.endPage !== undefined ? Math.max(page, s.endPage) : page + s.pages
    if (total && page >= total && !reachedEndOn) reachedEndOn = s.date
  }
  return { page: total ? Math.min(page, total) : page, reachedEndOn }
}

export function progressOf(book: Book, reading: Reading | undefined, sessions: Session[]): Progress {
  const total = book.totalPages
  let page = 0
  if (reading) page = reading.finishedOn && total ? total : trace(reading.initialPage, sessions, total).page
  else if (book.status === 'finished' && total) page = total
  if (!total) return { page }
  return { page, total, remaining: total - page, percent: Math.round((page / total) * 100) }
}

/** La lectura vigente es la abierta; si no hay, la más reciente. */
export function currentReading(readings: Reading[]): Reading | undefined {
  return (
    readings.find((r) => !r.finishedOn && !r.abandonedOn) ??
    [...readings].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
  )
}

/**
 * Ajusta el cierre automático de una lectura a sus sesiones: la termina al llegar a la última
 * página y la reabre si una corrección la dejó corta. Los cierres manuales no se tocan.
 */
export function reconcileReading(reading: Reading, book: Book, sessions: Session[]): Reading {
  if (reading.finishMode === 'manual') return reading
  const { reachedEndOn } = trace(reading.initialPage, sessions, book.totalPages)
  if (reachedEndOn) {
    return reading.finishedOn === reachedEndOn
      ? reading
      : { ...reading, finishedOn: reachedEndOn, finishMode: 'auto', abandonedOn: undefined }
  }
  return reading.finishedOn ? { ...reading, finishedOn: undefined, finishMode: undefined } : reading
}

export interface SessionInput {
  date: string
  startPage?: number
  endPage?: number
  pages?: number
  minutes?: number
}

/** Valida una carga y devuelve las páginas, o el motivo del rechazo en palabras. */
export function checkSession(input: SessionInput, today: string, total?: number, currentPage = 0): { pages: number } | { error: string } {
  if (!input.date) return { error: 'Elegí la fecha de la lectura.' }
  if (input.date > today) return { error: 'La fecha todavía no llegó. Elegí hoy o un día anterior.' }
  const { startPage: a, endPage: b } = input
  let pages = input.pages
  if (a !== undefined || b !== undefined) {
    if (a === undefined || b === undefined) return { error: 'Completá la página inicial y la final.' }
    if (b <= a) return { error: 'La página final tiene que ser mayor que la inicial.' }
    if (total && b > total) return { error: `El libro tiene ${total} páginas. Revisá la página final, o corregí el total en la ficha del libro.` }
    pages = pagesBetween(a, b)
  } else if (pages && total && currentPage + pages > total) {
    return { error: `Quedan ${total - currentPage} páginas. Revisá la cantidad, o corregí el total en la ficha del libro.` }
  }
  if (!pages || pages < 1 || !Number.isInteger(pages)) return { error: 'Indicá cuántas páginas leíste.' }
  if (pages > 3000) return { error: 'Son demasiadas páginas para una sola sesión. Revisá los números.' }
  if (input.minutes !== undefined && (input.minutes < 1 || input.minutes > 1440 || !Number.isInteger(input.minutes)))
    return { error: 'El tiempo tiene que ser de 1 a 1440 minutos.' }
  return { pages }
}

/** Busca una sesión que parezca la misma: igual libro y día, con el mismo rango o la misma cantidad rápida hace poco. */
export function findDuplicate(candidate: Session, sessions: Session[]): Session | undefined {
  return sessions.find((s) => {
    if (s.id === candidate.id || s.bookId !== candidate.bookId || s.date !== candidate.date || s.pages !== candidate.pages) return false
    if (candidate.startPage !== undefined) return s.startPage === candidate.startPage
    return Math.abs(Date.parse(candidate.createdAt) - Date.parse(s.createdAt)) < 15 * 60_000
  })
}
