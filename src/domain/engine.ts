import { addDays, daysInMonth, daysInYear, diffDays, eachDay, monthOf, monthsOf, weekOf, yearOf } from './dates'
import { levelFor } from './levels'
import { evaluateMissions, type MissionPeriod } from './missions'
import { REGIONS } from './regions'
import type { Achievement, Book, Facts, Reading, Session, XpTransaction } from './schema'
import { computeStreak, MIN_PAGES, pagesByDay, type StreakResult } from './streak'
import { computeXp, type XpDraft } from './xp'

export interface MonthlyStats {
  month: string
  pages: number
  minutes: number
  sessions: number
  readDays: number
  books: number
  xp: number
  /** Días ya transcurridos del mes, para promedios honestos. */
  elapsed: number
}

export interface Attributes {
  discipline: number
  wisdom: number
  exploration: number
  erudition: number
  constancy: number
}
export const ATTRIBUTES: { key: keyof Attributes; name: string; about: string; how: string }[] = [
  { key: 'discipline', name: 'Disciplina', about: 'La regularidad de tu lectura.', how: 'Días leídos en las últimas cuatro semanas.' },
  { key: 'wisdom', name: 'Sabiduría', about: 'El volumen de páginas acumuladas.', how: 'Total de páginas del año.' },
  { key: 'exploration', name: 'Exploración', about: 'La diversidad de géneros y autores.', how: 'Géneros y autores distintos del año.' },
  { key: 'erudition', name: 'Erudición', about: 'Los libros que llevaste hasta el final.', how: 'Libros terminados en el año.' },
  { key: 'constancy', name: 'Constancia', about: 'El hábito sostenido en el tiempo.', how: 'Semanas con al menos cuatro días leídos.' },
]

/** Curva 0–100 con rendimiento decreciente: el valor `half` da 50 puntos. */
const curve = (x: number, half: number) => Math.round(100 * (1 - 2 ** (-x / half)))

export interface FinishedBook {
  reading: Reading
  book: Book
}

export interface YearChronicle {
  year: number
  xp: number
  transactions: XpDraft[]
  level: ReturnType<typeof levelFor>
  sessions: Session[]
  byDay: Map<string, number>
  pages: number
  minutes: number
  readDays: number
  missedDays: number
  /** Días transcurridos desde que empezó el registro del año hasta hoy (o fin de año). */
  elapsedDays: number
  compliance: number
  averagePages: number
  bestStreak: number
  finished: FinishedBook[]
  months: MonthlyStats[]
  genres: { genre: string; pages: number }[]
  attributes: Attributes
  achievements: Achievement[]
}

export interface Engine {
  today: string
  xp: XpDraft[]
  streak: StreakResult
  missions: MissionPeriod[]
}

export const buildEngine = (facts: Facts, today: string): Engine => ({
  today,
  xp: computeXp(facts, today),
  streak: computeStreak(pagesByDay(facts.sessions), today),
  missions: evaluateMissions(facts),
})

const sum = <T>(xs: T[], f: (x: T) => number) => xs.reduce((t, x) => t + f(x), 0)

/** Todo lo que muestra un año. Cada año arranca de cero; solo la racha continúa del anterior. */
export function buildYear(facts: Facts, engine: Engine, year: number): YearChronicle {
  const { today } = engine
  const books = new Map(facts.books.map((b) => [b.id, b]))
  const sessions = facts.sessions.filter((s) => yearOf(s.date) === year)
  const byDay = pagesByDay(sessions)
  const transactions = engine.xp.filter((t) => t.year === year)
  const xp = sum(transactions, (t) => t.amount)
  const goodDays = [...byDay].filter(([, p]) => p >= MIN_PAGES).map(([d]) => d).sort()
  const finished = facts.readings
    .filter((r) => r.finishedOn && yearOf(r.finishedOn) === year)
    .map((reading) => ({ reading, book: books.get(reading.bookId) }))
    .filter((x): x is FinishedBook => !!x.book)
    .sort((a, b) => a.reading.finishedOn!.localeCompare(b.reading.finishedOn!) || a.reading.id.localeCompare(b.reading.id))

  // El año cuenta desde la primera sesión registrada: no castiga haber empezado en marzo.
  const jan1 = `${year}-01-01`
  const dec31 = `${year}-12-31`
  const firstEver = facts.sessions.reduce<string | undefined>((m, s) => (!m || s.date < m ? s.date : m), undefined)
  const start = firstEver && firstEver > jan1 ? firstEver : jan1
  const end = today < dec31 ? today : dec31
  const elapsedIn = (from: string, to: string) => {
    const a = from > start ? from : start
    const b = to < end ? to : end
    return firstEver && b >= a ? diffDays(b, a) + 1 : 0
  }
  const elapsedDays = elapsedIn(jan1, dec31)
  // Hoy no cuenta como perdido hasta que termine.
  const openToday = yearOf(today) === year && elapsedDays > 0 && (byDay.get(today) ?? 0) < MIN_PAGES ? 1 : 0
  const pages = sum(sessions, (s) => s.pages)

  const months = monthsOf(year).map((month): MonthlyStats => {
    const ms = sessions.filter((s) => monthOf(s.date) === month)
    return {
      month,
      pages: sum(ms, (s) => s.pages),
      minutes: sum(ms, (s) => s.minutes ?? 0),
      sessions: ms.length,
      readDays: goodDays.filter((d) => monthOf(d) === month).length,
      books: finished.filter((f) => monthOf(f.reading.finishedOn!) === month).length,
      xp: sum(transactions.filter((t) => monthOf(t.date) === month), (t) => t.amount),
      elapsed: elapsedIn(`${month}-01`, `${month}-${daysInMonth(month)}`),
    }
  })

  const genreMap = new Map<string, number>()
  const authors = new Set<string>()
  for (const s of sessions) {
    const b = books.get(s.bookId)
    const genre = b?.genre.trim() || 'Sin género'
    genreMap.set(genre, (genreMap.get(genre) ?? 0) + s.pages)
    if (b?.author.trim()) authors.add(b.author.trim().toLowerCase())
  }
  const genres = [...genreMap].map(([genre, p]) => ({ genre, pages: p })).sort((a, b) => b.pages - a.pages)
  const realGenres = genres.filter((g) => g.genre !== 'Sin género').length

  const windowDays = eachDay(addDays(end, -27), end).filter((d) => d >= jan1)
  const recent = windowDays.filter((d) => (byDay.get(d) ?? 0) >= MIN_PAGES).length
  const weeks = new Map<string, number>()
  for (const d of goodDays) weeks.set(weekOf(d), (weeks.get(weekOf(d)) ?? 0) + 1)
  const steadyWeeks = [...weeks.values()].filter((n) => n >= 4).length

  // Cada atributo mira una dimensión distinta y satura, así que ninguna actividad los sube todos.
  const attributes: Attributes = {
    discipline: Math.min(100, Math.round((recent / 28) * 100)),
    wisdom: curve(pages, 2500),
    exploration: curve(realGenres * 2 + authors.size, 12),
    erudition: curve(finished.length, 8),
    constancy: curve(steadyWeeks, 14),
  }

  let bestStreak = 0
  for (const [d, run] of engine.streak.runs) if (yearOf(d) === year) bestStreak = Math.max(bestStreak, run)

  return {
    year, xp, transactions, level: levelFor(xp), sessions, byDay, pages,
    minutes: sum(sessions, (s) => s.minutes ?? 0),
    readDays: goodDays.length,
    missedDays: Math.max(0, elapsedDays - openToday - goodDays.length),
    elapsedDays,
    compliance: elapsedDays - openToday > 0 ? Math.round((goodDays.length / (elapsedDays - openToday)) * 100) : 0,
    averagePages: elapsedDays ? pages / elapsedDays : 0,
    bestStreak, finished, months, genres, attributes,
    achievements: computeAchievements(year, sessions, finished, goodDays, engine, books),
  }
}

export const ACHIEVEMENTS: { key: string; name: string; description: string }[] = [
  { key: 'first-session', name: 'Primera vela', description: 'Registrar la primera lectura del año.' },
  { key: 'streak-7', name: 'Semana encendida', description: 'Alcanzar una racha de 7 días.' },
  { key: 'streak-30', name: 'Luna completa', description: 'Alcanzar una racha de 30 días.' },
  { key: 'streak-100', name: 'Llama perpetua', description: 'Alcanzar una racha de 100 días.' },
  { key: 'pages-500', name: 'Quinientas hojas', description: 'Leer 500 páginas en el año.' },
  { key: 'pages-2000', name: 'Tinta en las manos', description: 'Leer 2.000 páginas en el año.' },
  { key: 'pages-5000', name: 'Mar de pergamino', description: 'Leer 5.000 páginas en el año.' },
  { key: 'days-100', name: 'Cien jornadas', description: 'Leer el mínimo en 100 días del año.' },
  { key: 'genres-4', name: 'Cuatro vientos', description: 'Leer cuatro géneros distintos en el año.' },
  { key: 'books-12', name: 'Doce sellos', description: 'Terminar doce libros en el año.' },
  ...REGIONS.map((r) => ({ key: `region-${r.key}`, name: r.name, description: `Región del mapa: ${r.books === 1 ? 'un libro terminado' : `${r.books} libros terminados`}.` })),
]

function computeAchievements(
  year: number, sessions: Session[], finished: FinishedBook[], goodDays: string[], engine: Engine, books: Map<string, Book>,
): Achievement[] {
  const out: Achievement[] = []
  const add = (key: string, day: string | undefined) => {
    if (day) out.push({ id: `${year}:${key}`, year, key, unlockedOn: day })
  }
  const sorted = [...sessions].sort((a, b) => a.date.localeCompare(b.date))
  add('first-session', sorted[0]?.date)
  const runs = [...engine.streak.runs].filter(([d]) => yearOf(d) === year)
  for (const n of [7, 30, 100]) add(`streak-${n}`, runs.find(([, r]) => r >= n)?.[0])
  const thresholds = [500, 2000, 5000]
  let total = 0
  const genres = new Set<string>()
  for (const s of sorted) {
    const before = total
    total += s.pages
    for (const t of thresholds) if (before < t && total >= t) add(`pages-${t}`, s.date)
    const g = books.get(s.bookId)?.genre.trim().toLowerCase()
    if (g && !genres.has(g)) {
      genres.add(g)
      if (genres.size === 4) add('genres-4', s.date)
    }
  }
  add('days-100', goodDays[99])
  add('books-12', finished[11]?.reading.finishedOn)
  for (const r of REGIONS) add(`region-${r.key}`, finished[r.books - 1]?.reading.finishedOn)
  return out
}

/** Años con crónica propia: los que tienen actividad, más el año en curso. */
export function availableYears(facts: Facts, today: string, firstYear: number): number[] {
  const years = new Set<number>([Math.max(firstYear, yearOf(today))])
  for (const s of facts.sessions) years.add(yearOf(s.date))
  for (const r of facts.readings) if (r.finishedOn && yearOf(r.finishedOn) >= firstYear) years.add(yearOf(r.finishedOn))
  return [...years].sort((a, b) => b - a)
}

export const expectedShare = (year: number, today: string) =>
  yearOf(today) > year ? 1 : yearOf(today) < year ? 0 : (diffDays(today, `${year}-01-01`) + 1) / daysInYear(year)

export type { XpTransaction }
