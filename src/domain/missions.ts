import { addDays, diffDays, monthOf, weekOf, yearOf } from './dates'
import { bySessionOrder } from './reading'
import type { Book, Facts, MissionPref, Reading, Session } from './schema'
import { MIN_PAGES, pagesByDay } from './streak'

export type Cadence = 'daily' | 'weekly' | 'monthly'
export const CADENCE_LABEL: Record<Cadence, string> = { daily: 'Diarias', weekly: 'Semanales', monthly: 'Mensuales' }
export const BACKLOG_DAYS = 60

export interface MissionDef {
  id: string
  cadence: Cadence
  title: string
  description: string
  target: number
  unit: string
  xp: number
}

/** Las metas son moderadas y no crecen: superarlas no da más puntos y no cumplirlas no quita nada. */
export const MISSIONS: MissionDef[] = [
  { id: 'd-pages', cadence: 'daily', title: 'Unas pocas páginas', description: 'Leer al menos cinco páginas.', target: 5, unit: 'páginas', xp: 5 },
  { id: 'd-minutes', cadence: 'daily', title: 'Un cuarto de hora', description: 'Leer durante 15 minutos (registrando el tiempo).', target: 15, unit: 'min', xp: 5 },
  { id: 'd-sessions', cadence: 'daily', title: 'Dos visitas', description: 'Completar dos sesiones en el día.', target: 2, unit: 'sesiones', xp: 5 },
  { id: 'w-days', cadence: 'weekly', title: 'Cinco días en la biblioteca', description: 'Leer el mínimo cinco días de la semana.', target: 5, unit: 'días', xp: 25 },
  { id: 'w-pages', cadence: 'weekly', title: 'Cien páginas', description: 'Acumular 100 páginas en la semana.', target: 100, unit: 'páginas', xp: 30 },
  { id: 'w-run', cadence: 'weekly', title: 'Tres velas seguidas', description: 'Leer el mínimo tres días consecutivos.', target: 3, unit: 'días', xp: 15 },
  { id: 'm-pages', cadence: 'monthly', title: 'Un tomo generoso', description: 'Leer 300 páginas en el mes.', target: 300, unit: 'páginas', xp: 75 },
  { id: 'm-books', cadence: 'monthly', title: 'Dos finales', description: 'Terminar dos libros en el mes.', target: 2, unit: 'libros', xp: 100 },
  { id: 'm-genre', cadence: 'monthly', title: 'Tierras desconocidas', description: 'Leer un género nuevo en el año, además del primero.', target: 1, unit: 'género', xp: 60 },
  { id: 'm-backlog', cadence: 'monthly', title: 'El libro que esperaba', description: `Leer 30 páginas de un libro que esperaba hace más de ${BACKLOG_DAYS} días.`, target: 30, unit: 'páginas', xp: 60 },
]

export const periodOf = (cadence: Cadence, day: string) =>
  cadence === 'daily' ? day : cadence === 'weekly' ? weekOf(day) : monthOf(day)

export function isEnabledOn(pref: MissionPref | undefined, day: string): boolean {
  let enabled = true
  for (const c of [...(pref?.changes ?? [])].sort((a, b) => a.from.localeCompare(b.from))) if (c.from <= day) enabled = c.enabled
  return enabled
}

export interface MissionPeriod {
  mission: MissionDef
  period: string
  value: number
  completedOn?: string
}

/** Días que el libro esperó desde que se adquirió (o se cargó) hasta empezar esta lectura. */
export function waitedDays(book: Book, reading: Reading): number {
  const start = reading.startedOn
  if (!start || !reading.fromBacklog) return 0
  return diffDays(start, book.acquiredOn ?? book.createdAt.slice(0, 10))
}

/** Evalúa cada misión en cada período con actividad, y en qué día exacto se cumplió. */
export function evaluateMissions(facts: Facts): MissionPeriod[] {
  const out = new Map<string, MissionPeriod>()
  const bump = (id: string, day: string, value: number, mode: 'add' | 'max' = 'add') => {
    const mission = MISSIONS.find((m) => m.id === id)!
    const period = periodOf(mission.cadence, day)
    const key = `${id}:${period}`
    const p = out.get(key) ?? { mission, period, value: 0 }
    p.value = mode === 'add' ? p.value + value : Math.max(p.value, value)
    if (p.value >= mission.target && !p.completedOn) p.completedOn = day
    out.set(key, p)
  }

  const books = new Map(facts.books.map((b) => [b.id, b]))
  const readings = new Map(facts.readings.map((r) => [r.id, r]))
  const sessions = [...facts.sessions].sort(bySessionOrder)

  for (const s of sessions) {
    bump('d-pages', s.date, s.pages)
    bump('d-sessions', s.date, 1)
    if (s.minutes) bump('d-minutes', s.date, s.minutes)
    bump('w-pages', s.date, s.pages)
    bump('m-pages', s.date, s.pages)
    const book = books.get(s.bookId)
    const reading = readings.get(s.readingId)
    if (book && reading && waitedDays(book, reading) > BACKLOG_DAYS) bump('m-backlog', s.date, s.pages)
  }

  const goodDays = [...pagesByDay(facts.sessions)].filter(([, p]) => p >= MIN_PAGES).map(([d]) => d).sort()
  let run = 0
  let prev = ''
  for (const day of goodDays) {
    bump('w-days', day, 1)
    // Los tres días tienen que caer dentro de la misma semana.
    run = prev && addDays(prev, 1) === day && weekOf(prev) === weekOf(day) ? run + 1 : 1
    bump('w-run', day, run, 'max')
    prev = day
  }

  for (const r of [...facts.readings].filter((r) => r.finishedOn).sort((a, b) => a.finishedOn!.localeCompare(b.finishedOn!)))
    bump('m-books', r.finishedOn!, 1)

  for (const { day, first } of newGenres(sessions, books)) if (!first) bump('m-genre', day, 1)

  return [...out.values()]
}

/** Primer día de cada género dentro de cada año. */
function newGenres(sessions: Session[], books: Map<string, Book>) {
  const seen = new Map<number, Set<string>>()
  const out: { day: string; genre: string; first: boolean }[] = []
  for (const s of sessions) {
    const genre = books.get(s.bookId)?.genre.trim().toLowerCase()
    if (!genre) continue
    const year = yearOf(s.date)
    const set = seen.get(year) ?? new Set()
    if (!set.has(genre)) out.push({ day: s.date, genre, first: set.size === 0 })
    seen.set(year, set.add(genre))
  }
  return out
}
