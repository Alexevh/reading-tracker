import Dexie, { type EntityTable } from 'dexie'
import type {
  Achievement, Book, Goal, MissionPref, Note, Profile, Quote, Reading, Session, Settings, XpTransaction,
} from '../domain/schema'

export interface Snapshot {
  id: string
  createdAt: string
  reason: string
  /** Mismo formato que un backup exportado. */
  json: string
}

export class LibraryDb extends Dexie {
  books!: EntityTable<Book, 'id'>
  readings!: EntityTable<Reading, 'id'>
  sessions!: EntityTable<Session, 'id'>
  notes!: EntityTable<Note, 'id'>
  quotes!: EntityTable<Quote, 'id'>
  missions!: EntityTable<MissionPref, 'id'>
  goals!: EntityTable<Goal, 'id'>
  xpTransactions!: EntityTable<XpTransaction, 'id'>
  achievements!: EntityTable<Achievement, 'id'>
  profile!: EntityTable<Profile, 'id'>
  settings!: EntityTable<Settings, 'id'>
  snapshots!: EntityTable<Snapshot, 'id'>

  constructor(name = 'the-library-quest') {
    super(name)
    this.version(1).stores({
      books: 'id, status, title',
      readings: 'id, bookId, finishedOn',
      sessions: 'id, bookId, readingId, date',
      notes: 'id, bookId, date',
      quotes: 'id, bookId, sessionId, date',
      missions: 'id',
      goals: 'id, year',
      xpTransactions: 'id, year, date',
      achievements: 'id, year',
      profile: 'id',
      settings: 'id',
      snapshots: 'id, createdAt',
    })
  }
}

export const db = new LibraryDb()

export const nowIso = () => new Date().toISOString()
export const newId = () => crypto.randomUUID()

export const DEFAULT_PROFILE: Profile = { id: 'me', name: 'Viajero', updatedAt: '2026-01-01T00:00:00.000Z' }
export const DEFAULT_SETTINGS: Settings = { id: 'app', animations: true, updatedAt: '2026-01-01T00:00:00.000Z' }
export const defaultGoal = (year: number): Goal => ({
  id: `goal:${year}`, year, books: 12, pages: 4000, monthlyPages: 335, dailyPages: 5, updatedAt: '2026-01-01T00:00:00.000Z',
})
/** La meta de un año nuevo parte de la última que definiste. */
export function goalFor(goals: Goal[], year: number): Goal {
  const last = goals.filter((g) => g.year <= year).sort((a, b) => b.year - a.year)[0]
  return last ? (last.year === year ? last : { ...last, id: `goal:${year}`, year }) : defaultGoal(year)
}
