import { useLiveQuery } from 'dexie-react-hooks'
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { DEFAULT_PROFILE, DEFAULT_SETTINGS, db, goalFor } from '../db/db'
import { dayOf, FIRST_YEAR, yearOf } from '../domain/dates'
import { availableYears, buildEngine, buildYear, type Engine, type YearChronicle } from '../domain/engine'
import { currentReading, progressOf, type Progress } from '../domain/reading'
import type { Book, Facts, Goal, Note, Profile, Quote, Reading, Session, Settings } from '../domain/schema'

export interface BookInfo {
  book: Book
  readings: Reading[]
  reading?: Reading
  sessions: Session[]
  progress: Progress
  timesRead: number
  lastRead?: string
}

interface Library {
  facts: Facts
  infos: Map<string, BookInfo>
  notes: Note[]
  quotes: Quote[]
  goals: Goal[]
  profile: Profile
  settings: Settings
  today: string
  engine: Engine
  years: number[]
  /** Año que se está mirando. */
  year: number
  setYear: (y: number) => void
  isCurrentYear: boolean
  chronicle: YearChronicle
  goal: Goal
  mainBook?: BookInfo
}

const Ctx = createContext<Library | null>(null)
export const useLibrary = () => {
  const v = useContext(Ctx)
  if (!v) throw new Error('useLibrary fuera de LibraryProvider')
  return v
}

/** Día actual. Cambia solo a medianoche y al volver a la app. */
function useToday() {
  const [today, setToday] = useState(() => dayOf(new Date()))
  useEffect(() => {
    const check = () => setToday(dayOf(new Date()))
    const timer = setInterval(check, 30_000)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [])
  return today
}

const loadAll = () =>
  db.transaction('r', db.tables, async () => ({
    books: await db.books.toArray(),
    readings: await db.readings.toArray(),
    sessions: await db.sessions.toArray(),
    missions: await db.missions.toArray(),
    notes: await db.notes.toArray(),
    quotes: await db.quotes.toArray(),
    goals: await db.goals.toArray(),
    profile: (await db.profile.get('me')) ?? DEFAULT_PROFILE,
    settings: (await db.settings.get('app')) ?? DEFAULT_SETTINGS,
  }))

const groupBy = <T, K>(xs: T[], key: (x: T) => K) => {
  const m = new Map<K, T[]>()
  for (const x of xs) {
    const k = key(x)
    const list = m.get(k)
    if (list) list.push(x)
    else m.set(k, [x])
  }
  return m
}

export function LibraryProvider({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  const today = useToday()
  const data = useLiveQuery(loadAll, [])
  const [picked, setPicked] = useState<number>()

  const derived = useMemo(() => {
    if (!data) return null
    const facts: Facts = { books: data.books, readings: data.readings, sessions: data.sessions, missions: data.missions }
    const engine = buildEngine(facts, today)
    const byBook = groupBy(facts.sessions, (s) => s.bookId)
    const readingsByBook = groupBy(facts.readings, (r) => r.bookId)
    const infos = new Map<string, BookInfo>()
    for (const book of facts.books) {
      const readings = readingsByBook.get(book.id) ?? []
      const sessions = byBook.get(book.id) ?? []
      const reading = currentReading(readings)
      infos.set(book.id, {
        book, readings, reading, sessions,
        progress: progressOf(book, reading, sessions.filter((s) => s.readingId === reading?.id)),
        timesRead: book.previousReads + readings.filter((r) => r.finishedOn).length,
        lastRead: sessions.reduce<string | undefined>((m, s) => (!m || s.date > m ? s.date : m), undefined),
      })
    }
    const active = [...infos.values()].filter((i) => i.book.status === 'reading')
    const chosen = data.profile.mainBookId ? infos.get(data.profile.mainBookId) : undefined
    // Sin una elegida, la principal es la que leíste último.
    const mainBook = chosen ?? active.sort((a, b) => (b.lastRead ?? '').localeCompare(a.lastRead ?? ''))[0]
    return { facts, engine, infos, mainBook, years: availableYears(facts, today, FIRST_YEAR) }
  }, [data, today])

  const year = picked && derived?.years.includes(picked) ? picked : Math.max(FIRST_YEAR, yearOf(today))
  const chronicle = useMemo(() => derived && buildYear(derived.facts, derived.engine, year), [derived, year])

  if (!data || !derived || !chronicle) return fallback
  return (
    <Ctx.Provider
      value={{
        ...derived, notes: data.notes, quotes: data.quotes, goals: data.goals, profile: data.profile, settings: data.settings,
        today, year, setYear: setPicked, isCurrentYear: year === Math.max(FIRST_YEAR, yearOf(today)), chronicle, goal: goalFor(data.goals, year),
      }}
    >
      {children}
    </Ctx.Provider>
  )
}
