import type { Book, Facts, Reading, Session } from '../src/domain/schema'
import { addDays } from '../src/domain/dates'

const T = '2027-01-01T12:00:00.000Z'
let n = 0
export const book = (p: Partial<Book> = {}): Book => ({
  id: p.id ?? 'b1', title: 'Libro', author: 'Autora', genre: 'Fantasía', totalPages: 300, status: 'reading',
  comments: '', tags: [], previousReads: 0, createdAt: T, updatedAt: T, ...p,
})
export const reading = (p: Partial<Reading> = {}): Reading => ({
  id: 'r1', bookId: 'b1', startedOn: '2027-01-01', initialPage: 0, fromBacklog: false, createdAt: T, updatedAt: T, ...p,
})
export const session = (date: string, pages: number, p: Partial<Session> = {}): Session => ({
  id: `s${++n}`, bookId: 'b1', readingId: 'r1', date, pages, notes: '', createdAt: T, updatedAt: T, ...p,
})
export const facts = (p: Partial<Facts> = {}): Facts => ({ books: [book()], readings: [reading()], sessions: [], missions: [], ...p })
export const run = (from: string, days: number, pages = 5) => Array.from({ length: days }, (_, i) => session(addDays(from, i), pages))
