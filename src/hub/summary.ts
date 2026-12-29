import { dayOf, FIRST_YEAR, yearOf } from '../domain/dates'
import { buildEngine, buildYear } from '../domain/engine'
import type { Facts, Goal } from '../domain/schema'
import type { HubEvent, HubSummaryInput } from './hub-client'

export const HUB_APP_ID = 'reading-tracker'

/** Día en que se cumplieron las dos metas del año, la de libros y la de páginas. */
function goalsMetOn(facts: Facts, { year, books, pages }: Goal): string | undefined {
  const finished = facts.readings.flatMap((r) => (r.finishedOn && yearOf(r.finishedOn) === year ? [r.finishedOn] : [])).sort()
  const sessions = facts.sessions.filter((s) => yearOf(s.date) === year).sort((a, b) => a.date.localeCompare(b.date))
  let read = 0
  const pagesOn = sessions.find((s) => (read += s.pages) >= pages)?.date
  const booksOn = finished[books - 1]
  return pagesOn && booksOn && (pagesOn > booksOn ? pagesOn : booksOn)
}

/**
 * Días en que se cargaron libros o lecturas viejas. Llevan la fecha en que se leyeron, así que sin esto
 * el hub no se entera de que ese día se usó la app. Un evento por día, sin importar cuánto se cargó.
 */
function catalogueDays(facts: Facts): HubEvent[] {
  const days = new Map<string, number>()
  const mark = (createdAt: string, books: number) => {
    const day = dayOf(new Date(createdAt))
    days.set(day, (days.get(day) ?? 0) + books)
  }
  for (const b of facts.books) mark(b.createdAt, 1)
  for (const s of facts.sessions) if (s.date !== dayOf(new Date(s.createdAt))) mark(s.createdAt, 0)
  return [...days].map(([date, books]) => ({
    id: `registro-${date}`, date, category: 'biblioteca',
    description: books ? `${books} ${books === 1 ? 'libro agregado' : 'libros agregados'} a la biblioteca` : 'Lecturas anteriores registradas',
  }))
}

/** Resumen para Personal Hub: sesiones y libros terminados. Las notas, citas y comentarios no salen de la app. */
export function hubSummary(facts: Facts, today: string, goalOf: (year: number) => Goal): HubSummaryInput {
  const engine = buildEngine(facts, today)
  const year = Math.max(FIRST_YEAR, yearOf(today))
  const goal = goalOf(year)
  const chronicle = buildYear(facts, engine, year)
  const titles = new Map(facts.books.map((b) => [b.id, b.title.slice(0, 200)]))
  const title = (bookId: string) => titles.get(bookId) ?? 'un libro'
  const recentEvents: HubEvent[] = [
    ...facts.sessions.map((s) => ({
      id: `sesion-${s.id}`, date: s.date, category: 'lectura',
      description: `Lectura de «${title(s.bookId)}», ${s.pages} ${s.pages === 1 ? 'página' : 'páginas'}`,
    })),
    ...facts.readings.flatMap((r) => (r.finishedOn ? [{ id: `libro-${r.id}`, date: r.finishedOn, category: 'libro', description: `Libro terminado: «${title(r.bookId)}»` }] : [])),
    ...catalogueDays(facts),
  ]
  for (let y = FIRST_YEAR; y <= yearOf(today); y++) {
    const date = goalsMetOn(facts, goalOf(y))
    if (date) recentEvents.push({ id: `metas-${y}`, date, category: 'hito', description: `Metas de lectura de ${y} cumplidas` })
  }
  return {
    appId: HUB_APP_ID,
    appName: 'The Library Quest',
    appDescription: 'Tu aventura de lectura, página a página.',
    appUrl: 'https://alexevh.github.io/reading-tracker/',
    icon: 'book-open',
    level: chronicle.level.current.level,
    xp: chronicle.xp,
    stats: { 'Racha de lectura (días)': engine.streak.current, 'Mejor racha (días)': engine.streak.best },
    goals: [
      { id: `libros-${year}`, name: `Libros de ${year}`, current: chronicle.finished.length, target: goal.books, unit: 'libros', completed: chronicle.finished.length >= goal.books },
      { id: `paginas-${year}`, name: `Páginas de ${year}`, current: chronicle.pages, target: goal.pages, unit: 'páginas', completed: chronicle.pages >= goal.pages },
    ],
    recentEvents,
  }
}
