import { addDays, dayOf, yearOf } from '../domain/dates'
import { buildEngine, buildYear, type YearChronicle } from '../domain/engine'
import { MISSIONS, evaluateMissions, periodOf } from '../domain/missions'
import { checkSession, currentReading, findDuplicate, reconcileReading, trace, type SessionInput } from '../domain/reading'
import { REGIONS } from '../domain/regions'
import {
  bookSchema, goalSchema, noteSchema, quoteSchema, readingSchema, sessionSchema,
  type Book, type BookStatus, type Facts, type Goal, type Note, type Profile, type Quote, type Reading, type Settings,
} from '../domain/schema'
import { computeXp, diffLedger } from '../domain/xp'
import { DEFAULT_PROFILE, DEFAULT_SETTINGS, db, newId, nowIso } from './db'

/** Error con un mensaje pensado para mostrarse tal cual. */
export class UserError extends Error {}
export class DuplicateSessionError extends UserError {}

const today = () => dayOf(new Date())

export async function readFacts(): Promise<Facts> {
  const [books, readings, sessions, missions] = await Promise.all([
    db.books.toArray(), db.readings.toArray(), db.sessions.toArray(), db.missions.toArray(),
  ])
  return { books, readings, sessions, missions }
}

/** Recalcula XP y logros desde los registros y guarda solo las diferencias. */
export async function reconcileLedger(): Promise<void> {
  const facts = await readFacts()
  const day = today()
  const drafts = computeXp(facts, day)
  const { put, remove } = diffLedger(await db.xpTransactions.toArray(), drafts, nowIso())
  if (put.length) await db.xpTransactions.bulkPut(put)
  if (remove.length) await db.xpTransactions.bulkDelete(remove)

  const engine = buildEngine(facts, day)
  const years = new Set([...facts.sessions.map((s) => yearOf(s.date)), ...facts.readings.flatMap((r) => (r.finishedOn ? [yearOf(r.finishedOn)] : []))])
  const achievements = [...years].flatMap((y) => buildYear(facts, engine, y).achievements)
  const keep = new Set(achievements.map((a) => a.id))
  const stale = (await db.achievements.toArray()).filter((a) => !keep.has(a.id)).map((a) => a.id)
  if (stale.length) await db.achievements.bulkDelete(stale)
  if (achievements.length) await db.achievements.bulkPut(achievements)
}

/** Toda operación corre en una única transacción: se guarda completa, con su XP, o no se guarda. */
export function mutate<T>(work: () => Promise<T>): Promise<T> {
  return db.transaction('rw', db.tables, async () => {
    const result = await work()
    await reconcileLedger()
    return result
  })
}

/** Ajusta cierre, inicio y estado del libro a las sesiones que quedaron. */
async function syncReading(readingId: string): Promise<void> {
  const reading = await db.readings.get(readingId)
  if (!reading) return
  const book = await db.books.get(reading.bookId)
  if (!book) return
  const siblings = await db.readings.where('bookId').equals(book.id).toArray()
  const sessions = await db.sessions.where('readingId').equals(readingId).toArray()
  const now = nowIso()

  if (!sessions.length && !reading.finishedOn && !reading.abandonedOn && reading.initialPage === 0) {
    await db.readings.delete(readingId)
    const readBefore = book.previousReads > 0 || siblings.some((r) => r.id !== readingId && r.finishedOn)
    await db.books.update(book.id, { status: readBefore ? 'finished' : 'pending', updatedAt: now })
    return
  }

  let next = reconcileReading(reading, book, sessions)
  const isCurrent = currentReading(siblings)?.id === readingId
  // Una lectura vieja no se reabre si ya hay otra posterior del mismo libro.
  if (!isCurrent && reading.finishedOn && !next.finishedOn) next = reading
  const firstDay = sessions.map((s) => s.date).sort()[0]
  if (firstDay && (!next.startedOn || firstDay < next.startedOn)) next = { ...next, startedOn: firstDay }
  if (next !== reading) await db.readings.put({ ...next, updatedAt: now })
  if (!isCurrent) return
  if (next.finishedOn && book.status !== 'finished') {
    await db.books.update(book.id, { status: 'finished', updatedAt: now })
    await clearMain(book.id)
  } else if (!next.finishedOn && book.status === 'finished') {
    await db.books.update(book.id, { status: 'reading', updatedAt: now })
  }
}

async function clearMain(bookId: string) {
  const profile = await db.profile.get('me')
  if (profile?.mainBookId === bookId) await db.profile.put({ ...profile, mainBookId: undefined, updatedAt: nowIso() })
}

async function openReading(book: Book, startedOn?: string, initialPage = 0): Promise<Reading> {
  const readings = await db.readings.where('bookId').equals(book.id).toArray()
  const current = currentReading(readings)
  const now = nowIso()
  if (current && !current.finishedOn) {
    const reopened: Reading = { ...current, abandonedOn: undefined, startedOn: current.startedOn ?? startedOn, updatedAt: now }
    await db.readings.put(reopened)
    return reopened
  }
  const reading: Reading = readingSchema.parse({
    id: newId(), bookId: book.id, startedOn, initialPage,
    fromBacklog: book.status === 'pending' && !current && book.previousReads === 0,
    createdAt: now, updatedAt: now,
  })
  await db.readings.add(reading)
  return reading
}

// ── Libros ────────────────────────────────────────────────────────────────

export type BookDraft = Omit<Book, 'createdAt' | 'updatedAt'> & {
  startedOn?: string
  finishedOn?: string
  /** Página en la que iba el libro al empezar a registrarlo. */
  initialPage?: number
}

const firstIssue = (e: { issues: { message: string }[] }) => e.issues[0]?.message ?? 'Revisá los datos ingresados.'

export function saveBook(draft: BookDraft): Promise<void> {
  const { startedOn, finishedOn, initialPage, ...fields } = draft
  return mutate(async () => {
    const now = nowIso()
    const previous = await db.books.get(fields.id)
    const parsed = bookSchema.safeParse({ ...fields, createdAt: previous?.createdAt ?? now, updatedAt: now })
    if (!parsed.success) throw new UserError(firstIssue(parsed.error))
    const book = parsed.data
    if (startedOn && startedOn > today()) throw new UserError('La fecha de inicio todavía no llegó.')
    if (finishedOn && finishedOn > today()) throw new UserError('La fecha de finalización todavía no llegó.')
    if (startedOn && finishedOn && finishedOn < startedOn) throw new UserError('El libro no puede terminar antes de empezar.')
    if (book.totalPages && (initialPage ?? 0) > book.totalPages) throw new UserError('La página actual supera el total del libro.')

    const target = book.status
    // El cambio de estado pasa siempre por las mismas reglas que los botones de la ficha.
    await db.books.put({ ...book, status: previous?.status ?? 'pending' })
    if (!previous && target === 'finished' && !finishedOn) {
      // Leído hace tiempo, sin fecha: va a la colección sin pertenecer a ningún año.
      await db.books.update(book.id, { status: 'finished', previousReads: Math.max(1, book.previousReads) })
      return
    }
    if ((previous?.status ?? 'pending') !== target) await changeStatus(book.id, target, finishedOn ?? today(), !previous)

    const readings = await db.readings.where('bookId').equals(book.id).toArray()
    const reading = currentReading(readings)
    if (!reading) return
    const patch: Reading = {
      ...reading, updatedAt: now,
      startedOn: startedOn ?? reading.startedOn,
      initialPage: initialPage ?? reading.initialPage,
      finishedOn: reading.finishedOn && finishedOn ? finishedOn : reading.finishedOn,
      finishMode: reading.finishedOn && finishedOn && finishedOn !== reading.finishedOn ? 'manual' : reading.finishMode,
    }
    await db.readings.put(patch)
    if (await db.sessions.where('readingId').equals(reading.id).count()) await syncReading(reading.id)
  })
}

async function changeStatus(bookId: string, status: BookStatus, date: string, isNew = false): Promise<void> {
  const book = await db.books.get(bookId)
  if (!book) throw new UserError('Ese libro ya no existe.')
  const now = nowIso()
  if (status === 'pending') {
    const current = currentReading(await db.readings.where('bookId').equals(bookId).toArray())
    if (current && !current.finishedOn && current.initialPage === 0 && !(await db.sessions.where('readingId').equals(current.id).count()))
      await db.readings.delete(current.id)
  } else {
    const reading = await openReading(book, status === 'finished' && isNew ? undefined : date)
    const patch: Reading = { ...reading, updatedAt: now }
    if (isNew) patch.fromBacklog = false
    if (status === 'finished') {
      patch.finishedOn = date
      patch.finishMode = 'manual'
      if (patch.startedOn && patch.startedOn > date) throw new UserError('El libro no puede terminar antes de empezar.')
    }
    if (status === 'abandoned') patch.abandonedOn = date
    await db.readings.put(patch)
  }
  await db.books.update(bookId, { status, updatedAt: now })
  if (status === 'finished' || status === 'abandoned') await clearMain(bookId)
}

export const setStatus = (bookId: string, status: BookStatus, date = today()): Promise<Rewards | undefined> => {
  if (date > today()) return Promise.reject(new UserError('Esa fecha todavía no llegó.'))
  return withRewards(date, () => changeStatus(bookId, status, date))
}

/** Reabre una lectura cerrada a mano por error. */
export const undoFinish = (bookId: string) =>
  mutate(async () => {
    const reading = currentReading(await db.readings.where('bookId').equals(bookId).toArray())
    if (!reading?.finishedOn) return
    const reopened: Reading = { ...reading, finishedOn: undefined, finishMode: undefined, updatedAt: nowIso() }
    await db.readings.put(reopened)
    await db.books.update(bookId, { status: 'reading', updatedAt: nowIso() })
  })

export const rateBook = (bookId: string, rating: number | undefined) =>
  mutate(async () => {
    const book = await db.books.get(bookId)
    if (book) await db.books.put({ ...book, rating, updatedAt: nowIso() })
  })

/** Borra el libro con sus lecturas y sesiones. Las notas y citas se conservan, sin libro asociado. */
export const deleteBook = (bookId: string) =>
  mutate(async () => {
    await db.sessions.where('bookId').equals(bookId).delete()
    await db.readings.where('bookId').equals(bookId).delete()
    const unlink = (row: { bookId?: string; updatedAt: string }) => {
      delete row.bookId
      row.updatedAt = nowIso()
    }
    await db.notes.where('bookId').equals(bookId).modify((row) => unlink(row))
    await db.quotes.where('bookId').equals(bookId).modify((row) => unlink(row))
    await clearMain(bookId)
    await db.books.delete(bookId)
  })

// ── Sesiones y recompensas ────────────────────────────────────────────────

export interface Rewards {
  year: number
  xp: number
  lines: { label: string; amount: number }[]
  pagesToday: number
  streak: number
  levelUp?: { level: number; name: string; reward: string; message: string }
  finished: string[]
  regions: string[]
}

export function compareRewards(before: YearChronicle, after: YearChronicle, date: string, streak: number): Rewards {
  const old = new Map(before.transactions.map((t) => [t.id, t.amount]))
  const lines = after.transactions
    .map((t) => ({ label: t.description, amount: t.amount - (old.get(t.id) ?? 0) }))
    .filter((l) => l.amount > 0)
  const oldDone = new Set(before.finished.map((f) => f.reading.id))
  const { current } = after.level
  return {
    year: after.year,
    xp: Math.max(0, after.xp - before.xp),
    lines,
    pagesToday: after.byDay.get(date) ?? 0,
    streak,
    levelUp: current.level > before.level.current.level ? current : undefined,
    finished: after.finished.filter((f) => !oldDone.has(f.reading.id)).map((f) => f.book.title),
    regions: REGIONS.filter((r) => before.finished.length < r.books && after.finished.length >= r.books).map((r) => r.name),
  }
}

async function withRewards(date: string, work: () => Promise<void>): Promise<Rewards> {
  return mutate(async () => {
    const year = yearOf(date)
    const f0 = await readFacts()
    const before = buildYear(f0, buildEngine(f0, today()), year)
    await work()
    const f1 = await readFacts()
    const engine = buildEngine(f1, today())
    return compareRewards(before, buildYear(f1, engine, year), date, engine.streak.current)
  })
}

export interface SessionDraft extends SessionInput {
  /** Lo genera el formulario al abrirse: un doble envío usa el mismo id y no puede duplicar. */
  id: string
  bookId: string
  notes: string
  quotes?: { text: string; page?: number }[]
}

/** A qué lectura del libro pertenece una sesión de esa fecha. */
async function readingForSession(book: Book, date: string): Promise<Reading> {
  const readings = await db.readings.where('bookId').equals(book.id).toArray()
  const current = currentReading(readings)
  // Una sesión olvidada, anterior al final, completa esa lectura en vez de abrir una relectura.
  if (current?.finishedOn && date <= current.finishedOn) return current
  const closed = readings.find((r) => r.finishedOn && r.startedOn && date >= r.startedOn && date <= r.finishedOn)
  if (closed) return closed
  const reading = await openReading(book, date)
  if (book.status !== 'reading') await db.books.update(book.id, { status: 'reading', updatedAt: nowIso() })
  return reading
}

export function saveSession(draft: SessionDraft, opts: { allowDuplicate?: boolean } = {}): Promise<Rewards> {
  return withRewards(draft.date || today(), async () => {
    const book = await db.books.get(draft.bookId)
    if (!book) throw new UserError('Elegí un libro.')
    const previous = await db.sessions.get(draft.id)
    const basic = checkSession(draft, today(), book.totalPages, 0)
    if ('error' in basic) throw new UserError(basic.error)

    const now = nowIso()
    const reading = previous?.bookId === book.id ? await db.readings.get(previous.readingId) : await readingForSession(book, draft.date)
    if (!reading) throw new UserError('No se encontró la lectura de este libro.')
    if (!reading.finishedOn) {
      const others = (await db.sessions.where('readingId').equals(reading.id).toArray()).filter((s) => s.id !== draft.id)
      const page = trace(reading.initialPage, others, book.totalPages).page
      const full = checkSession(draft, today(), book.totalPages, page)
      if ('error' in full) throw new UserError(full.error)
    }
    const parsed = sessionSchema.safeParse({
      id: draft.id, bookId: book.id, readingId: reading.id, date: draft.date,
      startPage: draft.startPage, endPage: draft.endPage, pages: basic.pages,
      minutes: draft.minutes, notes: draft.notes.trim(),
      createdAt: previous?.createdAt ?? now, updatedAt: now,
    })
    if (!parsed.success) throw new UserError(firstIssue(parsed.error))
    if (!opts.allowDuplicate && !previous) {
      const dup = findDuplicate(parsed.data, await db.sessions.where('bookId').equals(book.id).toArray())
      if (dup) throw new DuplicateSessionError(`Ya registraste ${dup.pages} páginas de «${book.title}» ese día. ¿Es otra sesión distinta?`)
    }
    await db.sessions.put(parsed.data)
    for (const q of draft.quotes ?? []) {
      if (!q.text.trim()) continue
      await db.quotes.add(quoteSchema.parse({
        id: newId(), bookId: book.id, sessionId: draft.id, date: draft.date, text: q.text, page: q.page,
        tags: [], favorite: false, createdAt: now, updatedAt: now,
      }))
    }
    await syncReading(reading.id)
    if (previous && previous.readingId !== reading.id) await syncReading(previous.readingId)
  })
}

export const deleteSession = (id: string) =>
  mutate(async () => {
    const session = await db.sessions.get(id)
    if (!session) return
    await db.sessions.delete(id)
    await db.quotes.where('sessionId').equals(id).modify((q) => {
      delete q.sessionId
    })
    await syncReading(session.readingId)
  })

// ── Diario, metas, misiones y configuración ───────────────────────────────

type Draft<T extends { createdAt: string; updatedAt: string }> = Omit<T, 'createdAt' | 'updatedAt'>

export const saveNote = (draft: Draft<Note>) =>
  mutate(async () => {
    const now = nowIso()
    const r = noteSchema.safeParse({ ...draft, createdAt: (await db.notes.get(draft.id))?.createdAt ?? now, updatedAt: now })
    if (!r.success) throw new UserError(firstIssue(r.error))
    await db.notes.put(r.data)
  })
export const deleteNote = (id: string) => db.notes.delete(id)

export const saveQuote = (draft: Draft<Quote>) =>
  mutate(async () => {
    const now = nowIso()
    const r = quoteSchema.safeParse({ ...draft, createdAt: (await db.quotes.get(draft.id))?.createdAt ?? now, updatedAt: now })
    if (!r.success) throw new UserError(firstIssue(r.error))
    await db.quotes.put(r.data)
  })
export const deleteQuote = (id: string) => db.quotes.delete(id)

export async function saveGoal(goal: Goal): Promise<void> {
  const r = goalSchema.safeParse({ ...goal, updatedAt: nowIso() })
  if (!r.success) throw new UserError('Las metas tienen que ser números enteros mayores que cero.')
  await db.goals.put(r.data)
}

export const toggleMission = (missionId: string, enabled: boolean) =>
  mutate(async () => {
    const day = today()
    const mission = MISSIONS.find((m) => m.id === missionId)
    if (!mission) return
    const period = periodOf(mission.cadence, day)
    const done = evaluateMissions(await readFacts()).some((p) => p.mission.id === missionId && p.period === period && p.completedOn === day)
    // Si se cumplió hoy, se apaga desde mañana: lo ganado se conserva.
    const from = !enabled && done ? addDays(day, 1) : day
    const pref = await db.missions.get(missionId)
    const changes = [...(pref?.changes ?? []).filter((c) => c.from < day), { from, enabled }]
    await db.missions.put({ id: missionId, changes, updatedAt: nowIso() })
  })

export const saveProfile = async (patch: Partial<Omit<Profile, 'id'>>) => {
  await db.transaction('rw', db.profile, async () => {
    const current = (await db.profile.get('me')) ?? DEFAULT_PROFILE
    await db.profile.put({ ...current, ...patch, updatedAt: nowIso() })
  })
}
export const saveSettings = async (patch: Partial<Omit<Settings, 'id'>>) => {
  await db.transaction('rw', db.settings, async () => {
    const current = (await db.settings.get('app')) ?? DEFAULT_SETTINGS
    await db.settings.put({ ...current, ...patch, updatedAt: nowIso() })
  })
}
