import { z } from 'zod'
import { dayOf, yearOf } from '../domain/dates'
import { buildEngine, buildYear } from '../domain/engine'
import {
  achievementSchema, bookSchema, goalSchema, missionSchema, noteSchema, profileSchema, quoteSchema, readingSchema,
  SCHEMA_VERSION, sessionSchema, settingsSchema, xpSchema, type Book, type Reading, type Session,
} from '../domain/schema'
import { reconcileLedger, readFacts, saveSettings } from './actions'
import { db, newId, nowIso } from './db'

const APP_ID = 'the-library-quest'

export const dataSchema = z.object({
  books: z.array(bookSchema),
  readings: z.array(readingSchema),
  sessions: z.array(sessionSchema),
  notes: z.array(noteSchema),
  quotes: z.array(quoteSchema),
  missions: z.array(missionSchema),
  goals: z.array(goalSchema),
  xpTransactions: z.array(xpSchema),
  achievements: z.array(achievementSchema),
  profile: z.array(profileSchema).max(1),
  settings: z.array(settingsSchema).max(1),
})
export type BackupData = z.infer<typeof dataSchema>

const TABLES = [
  'books', 'readings', 'sessions', 'notes', 'quotes', 'missions', 'goals', 'xpTransactions', 'achievements', 'profile', 'settings',
] as const satisfies readonly (keyof BackupData)[]

/** Migraciones: MIGRATIONS[n] lleva los datos de la versión n a la n+1. */
const MIGRATIONS: Record<number, (data: unknown) => unknown> = {
  // La 2 suma isbn y openLibraryId a los libros, ambos opcionales.
  1: (data) => data,
}

export async function readAll(): Promise<BackupData> {
  return db.transaction('r', db.tables, async () => ({
    books: await db.books.toArray(),
    readings: await db.readings.toArray(),
    sessions: await db.sessions.toArray(),
    notes: await db.notes.toArray(),
    quotes: await db.quotes.toArray(),
    missions: await db.missions.toArray(),
    goals: await db.goals.toArray(),
    xpTransactions: await db.xpTransactions.toArray(),
    achievements: await db.achievements.toArray(),
    profile: await db.profile.toArray(),
    settings: await db.settings.toArray(),
  }))
}

export async function createBackup(): Promise<string> {
  const data = await readAll()
  const facts = await readFacts()
  const engine = buildEngine(facts, dayOf(new Date()))
  const years = [...new Set(facts.sessions.map((s) => yearOf(s.date)))].sort()
  // Las estadísticas van como referencia legible. Al importar se recalculan desde los registros.
  const monthlyStats = years.flatMap((y) => buildYear(facts, engine, y).months)
  return JSON.stringify({ app: APP_ID, schemaVersion: SCHEMA_VERSION, exportedAt: nowIso(), data, derived: { monthlyStats } }, null, 1)
}

export type ParseResult = { ok: true; data: BackupData; exportedAt?: string; version: number } | { ok: false; errors: string[] }

const TABLE_LABEL: Record<string, string> = {
  books: 'Libro', readings: 'Lectura', sessions: 'Sesión', notes: 'Nota', quotes: 'Cita', missions: 'Misión', goals: 'Meta',
  xpTransactions: 'Movimiento de XP', achievements: 'Logro', profile: 'Perfil', settings: 'Configuración',
}

/** Valida el archivo completo sin tocar la base. */
export function parseBackup(text: string): ParseResult {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return { ok: false, errors: ['El archivo no es un JSON válido. Puede estar incompleto o dañado.'] }
  }
  const head = z.object({ app: z.literal(APP_ID), schemaVersion: z.number().int().positive(), exportedAt: z.string().optional(), data: z.unknown() }).safeParse(raw)
  if (!head.success) return { ok: false, errors: ['El archivo no es un backup de The Library Quest.'] }
  const { schemaVersion, exportedAt } = head.data
  if (schemaVersion > SCHEMA_VERSION)
    return { ok: false, errors: [`El backup es de una versión más nueva (esquema ${schemaVersion}; esta app usa ${SCHEMA_VERSION}). Actualizá la aplicación y probá de nuevo.`] }
  let data: unknown = head.data.data
  for (let v = schemaVersion; v < SCHEMA_VERSION; v++) {
    const migrate = MIGRATIONS[v]
    if (!migrate) return { ok: false, errors: [`No hay forma de convertir un backup del esquema ${v}.`] }
    data = migrate(data)
  }
  const parsed = dataSchema.safeParse(data)
  if (!parsed.success) {
    const errors = parsed.error.issues.map((i) => {
      const [table, index, ...field] = i.path
      const where = typeof index === 'number' ? `${TABLE_LABEL[String(table)] ?? String(table)} n.º ${index + 1}` : String(table ?? 'Archivo')
      return `${where}${field.length ? `, campo «${field.join('.')}»` : ''}: ${i.message}`
    })
    return { ok: false, errors }
  }
  const errors = checkIntegrity(parsed.data)
  return errors.length ? { ok: false, errors } : { ok: true, data: parsed.data, exportedAt, version: schemaVersion }
}

function checkIntegrity(d: BackupData): string[] {
  const errors: string[] = []
  for (const t of TABLES) {
    const ids = new Set(d[t].map((r) => r.id))
    if (ids.size !== d[t].length) errors.push(`${TABLE_LABEL[t]}: hay identificadores repetidos.`)
  }
  const books = new Set(d.books.map((b) => b.id))
  const readings = new Map(d.readings.map((r) => [r.id, r]))
  for (const r of d.readings) if (!books.has(r.bookId)) errors.push(`Una lectura apunta a un libro que no está en el archivo (${r.bookId}).`)
  for (const s of d.sessions) {
    if (!books.has(s.bookId)) errors.push(`La sesión del ${s.date} apunta a un libro que no está en el archivo.`)
    else if (readings.get(s.readingId)?.bookId !== s.bookId) errors.push(`La sesión del ${s.date} no corresponde a ninguna lectura de su libro.`)
  }
  for (const x of [...d.notes, ...d.quotes]) if (x.bookId && !books.has(x.bookId)) errors.push(`Una entrada del diario del ${x.date} apunta a un libro que no está en el archivo.`)
  return errors
}

const bookKey = (b: Book) => `${b.title}|${b.author}`.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim()
const sessionKey = (s: Session) => [s.bookId, s.date, s.startPage ?? '', s.endPage ?? '', s.pages, s.minutes ?? '', s.notes].join('|')
const readingKey = (r: Reading) => `${r.bookId}|${r.finishedOn ?? 'open'}`

function mergeById<T extends { id: string; updatedAt?: string }>(a: T[], b: T[]): T[] {
  const map = new Map(a.map((x) => [x.id, x]))
  for (const x of b) {
    const mine = map.get(x.id)
    if (!mine || (x.updatedAt ?? '') > (mine.updatedAt ?? '')) map.set(x.id, x)
  }
  return [...map.values()]
}

/**
 * Une dos copias. Con el mismo id gana la versión más reciente. Libros iguales (título y autor),
 * lecturas equivalentes y sesiones idénticas cargadas por separado se reconocen y no se duplican.
 */
export function mergeData(mine: BackupData, theirs: BackupData): BackupData {
  const myBooks = new Map(mine.books.map((b) => [bookKey(b), b.id]))
  const myBookIds = new Set(mine.books.map((b) => b.id))
  const bookMap = new Map(theirs.books.map((b) => [b.id, myBookIds.has(b.id) ? b.id : (myBooks.get(bookKey(b)) ?? b.id)]))
  const toBook = (id: string) => bookMap.get(id) ?? id
  const optBook = <T extends { bookId?: string }>(x: T): T => (x.bookId ? { ...x, bookId: toBook(x.bookId) } : x)

  const myReadingIds = new Set(mine.readings.map((r) => r.id))
  const myReadings = new Map(mine.readings.map((r) => [readingKey(r), r.id]))
  const theirReadings = theirs.readings.map((r) => ({ ...r, bookId: toBook(r.bookId) }))
  const readingMap = new Map(theirReadings.map((r) => [r.id, myReadingIds.has(r.id) ? r.id : (myReadings.get(readingKey(r)) ?? r.id)]))

  const mySessionIds = new Set(mine.sessions.map((s) => s.id))
  const mySessions = new Set(mine.sessions.map(sessionKey))
  const sessions = theirs.sessions
    .map((s) => ({ ...s, bookId: toBook(s.bookId), readingId: readingMap.get(s.readingId) ?? s.readingId }))
    .filter((s) => mySessionIds.has(s.id) || !mySessions.has(sessionKey(s)))

  const textKey = (x: { bookId?: string; date: string; text: string }) => `${x.bookId ?? ''}|${x.date}|${x.text}`
  const fresh = <T extends { id: string; bookId?: string; date: string; text: string }>(own: T[], other: T[]) => {
    const ids = new Set(own.map((x) => x.id))
    const keys = new Set(own.map(textKey))
    return other.map(optBook).filter((x) => ids.has(x.id) || !keys.has(textKey(x)))
  }

  const merged: BackupData = {
    books: mergeById(mine.books, theirs.books.filter((b) => toBook(b.id) === b.id)),
    readings: mergeById(mine.readings, theirReadings.filter((r) => readingMap.get(r.id) === r.id)),
    sessions: mergeById(mine.sessions, sessions),
    notes: mergeById(mine.notes, fresh(mine.notes, theirs.notes)),
    quotes: mergeById(mine.quotes, fresh(mine.quotes, theirs.quotes)),
    missions: mergeById(mine.missions, theirs.missions),
    goals: mergeById(mine.goals, theirs.goals),
    xpTransactions: mergeById(mine.xpTransactions, theirs.xpTransactions),
    achievements: mergeById(mine.achievements, theirs.achievements),
    profile: mergeById(mine.profile, theirs.profile).map((p) => ({ ...p, mainBookId: p.mainBookId && toBook(p.mainBookId) })),
    settings: mergeById(mine.settings, theirs.settings),
  }
  // Una sesión editada en la otra copia puede haber cambiado de lectura: se descarta si quedó sin libro.
  const okReadings = new Map(merged.readings.map((r) => [r.id, r.bookId]))
  merged.sessions = merged.sessions.filter((s) => okReadings.get(s.readingId) === s.bookId)
  return merged
}

export interface ImportSummary {
  books: number
  sessions: number
  pages: number
  notes: number
  quotes: number
  from?: string
  to?: string
  /** Lo que sumaría una fusión a lo que ya hay. */
  newBooks: number
  newSessions: number
}

export function summarize(incoming: BackupData, mine: BackupData): ImportSummary {
  const merged = mergeData(mine, incoming)
  const dates = incoming.sessions.map((s) => s.date).sort()
  return {
    books: incoming.books.length, sessions: incoming.sessions.length,
    pages: incoming.sessions.reduce((t, s) => t + s.pages, 0),
    notes: incoming.notes.length, quotes: incoming.quotes.length,
    from: dates[0], to: dates.at(-1),
    newBooks: merged.books.length - mine.books.length,
    newSessions: merged.sessions.length - mine.sessions.length,
  }
}

/** Reemplaza el contenido en una sola transacción: si algo falla, queda todo como estaba. */
async function writeAll(data: BackupData): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    for (const t of TABLES) await db.table(t).clear()
    for (const t of TABLES) if (data[t].length) await db.table(t).bulkPut(data[t])
    await reconcileLedger()
  })
}

export async function applyImport(incoming: BackupData, mode: 'replace' | 'merge'): Promise<void> {
  const checked = dataSchema.parse(incoming)
  await takeSnapshot(mode === 'replace' ? 'Antes de reemplazar con un backup' : 'Antes de fusionar un backup')
  await writeAll(mode === 'replace' ? checked : mergeData(await readAll(), checked))
}

// ── Copias internas ───────────────────────────────────────────────────────

const KEEP = 10

export async function takeSnapshot(reason: string): Promise<void> {
  const json = await createBackup()
  await db.snapshots.add({ id: newId(), createdAt: nowIso(), reason, json })
  const all = await db.snapshots.orderBy('createdAt').primaryKeys()
  if (all.length > KEEP) await db.snapshots.bulkDelete(all.slice(0, all.length - KEEP))
}

/** Una copia automática por día de uso, si hay algo que cuidar. */
export async function dailySnapshot(): Promise<void> {
  if (!(await db.books.count())) return
  const last = await db.snapshots.orderBy('createdAt').last()
  if (!last || dayOf(new Date(last.createdAt)) !== dayOf(new Date())) await takeSnapshot('Copia automática del día')
}

export async function restoreSnapshot(id: string): Promise<void> {
  const snap = await db.snapshots.get(id)
  if (!snap) throw new Error('Esa copia ya no existe.')
  const parsed = parseBackup(snap.json)
  if (!parsed.ok) throw new Error(parsed.errors[0])
  await takeSnapshot('Antes de restaurar una copia')
  await writeAll(parsed.data)
}

// ── Archivos ──────────────────────────────────────────────────────────────

/** Neutraliza valores que una planilla interpretaría como fórmula. */
export function csvCell(value: string | number | undefined): string {
  let s = value === undefined ? '' : String(value)
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s
}

export function sessionsCsv(sessions: Session[], books: Book[]): string {
  const byId = new Map(books.map((b) => [b.id, b]))
  const rows = [...sessions].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt)).map((s) => {
    const b = byId.get(s.bookId)
    return [s.date, b?.title, b?.author, b?.genre, s.startPage, s.endPage, s.pages, s.minutes, s.notes].map(csvCell).join(',')
  })
  return ['fecha,titulo,autor,genero,pagina_inicial,pagina_final,paginas,minutos,notas', ...rows].join('\r\n')
}

function download(name: string, type: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export async function downloadBackup(): Promise<void> {
  download(`library-quest-backup-${dayOf(new Date())}.json`, 'application/json', await createBackup())
  await saveSettings({ lastBackupAt: nowIso() })
}
export async function downloadCsv(): Promise<void> {
  // El BOM hace que Excel lea bien los acentos.
  download(`library-quest-sesiones-${dayOf(new Date())}.csv`, 'text/csv;charset=utf-8', '\ufeff' + sessionsCsv(await db.sessions.toArray(), await db.books.toArray()))
}
