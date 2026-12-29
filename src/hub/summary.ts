import { FIRST_YEAR, yearOf } from '../domain/dates'
import { buildEngine, buildYear } from '../domain/engine'
import type { Facts, Goal } from '../domain/schema'
import type { HubEvent, HubSummaryInput } from './hub-client'

export const HUB_APP_ID = 'reading-tracker'

/** Resumen para Personal Hub: sesiones y libros terminados. Las notas, citas y comentarios no salen de la app. */
export function hubSummary(facts: Facts, today: string, goal: Goal): HubSummaryInput {
  const engine = buildEngine(facts, today)
  const year = Math.max(FIRST_YEAR, yearOf(today))
  const chronicle = buildYear(facts, engine, year)
  const titles = new Map(facts.books.map((b) => [b.id, b.title.slice(0, 200)]))
  const title = (bookId: string) => titles.get(bookId) ?? 'un libro'
  const recentEvents: HubEvent[] = [
    ...facts.sessions.map((s) => ({
      id: `sesion-${s.id}`, date: s.date, category: 'lectura',
      description: `Lectura de «${title(s.bookId)}», ${s.pages} ${s.pages === 1 ? 'página' : 'páginas'}`,
    })),
    ...facts.readings.flatMap((r) => (r.finishedOn ? [{ id: `libro-${r.id}`, date: r.finishedOn, category: 'libro', description: `Libro terminado: «${title(r.bookId)}»` }] : [])),
  ]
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
