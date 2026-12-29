import { z } from 'zod'

// Sin generación de código en caliente: la política de seguridad del sitio no permite eval.
z.config({ jitless: true })

/** Versión del esquema de datos. Al cambiar la forma de los datos: subirla y agregar una migración en db/backup.ts. */
export const SCHEMA_VERSION = 2

const realDate = (s: string) => {
  const d = new Date(`${s}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s
}
/** Día calendario local, yyyy-MM-dd. */
export const isoDay = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida (se espera AAAA-MM-DD)')
  .refine(realDate, 'La fecha no existe en el calendario')
const timestamp = z.iso.datetime()
const id = z.string().min(1).max(200)
const count = z.number().int().min(0)
const positive = z.number().int().positive()

export const BOOK_STATUSES = ['pending', 'reading', 'paused', 'finished', 'abandoned'] as const
export const bookStatus = z.enum(BOOK_STATUSES)

export const bookSchema = z.object({
  id,
  title: z.string().trim().min(1, 'El título es obligatorio').max(300),
  author: z.string().trim().max(200),
  /** Imagen embebida, reducida al cargarla. Nunca una URL externa. */
  cover: z.string().regex(/^data:image\/(png|jpeg|webp);base64,/, 'Portada inválida').optional(),
  genre: z.string().trim().max(80),
  totalPages: positive.max(50_000).optional(),
  publisher: z.string().max(200).optional(),
  publishedYear: z.number().int().min(-3000).max(2200).optional(),
  acquiredOn: isoDay.optional(),
  /** Siempre ISBN-13, sin guiones. */
  isbn: z.string().regex(/^97[89]\d{10}$/, 'ISBN inválido').optional(),
  /** Edición en Open Library, para enlazar su ficha. */
  openLibraryId: z.string().regex(/^OL\d+M$/, 'Identificador de Open Library inválido').optional(),
  status: bookStatus,
  rating: z.number().int().min(1).max(5).optional(),
  comments: z.string().max(20_000),
  tags: z.array(z.string().trim().min(1).max(50)).max(50),
  /** Lecturas completas anteriores a usar la aplicación. */
  previousReads: count.max(1000),
  createdAt: timestamp,
  updatedAt: timestamp,
})

/** Una pasada por un libro. Releer crea otra, así cada año conserva la suya. */
export const readingSchema = z.object({
  id,
  bookId: id,
  startedOn: isoDay.optional(),
  finishedOn: isoDay.optional(),
  /** auto: terminó al llegar a la última página, y se reabre si esa sesión se corrige. */
  finishMode: z.enum(['auto', 'manual']).optional(),
  abandonedOn: isoDay.optional(),
  /** Páginas ya leídas antes de empezar a registrar. No dan XP. */
  initialPage: count.max(50_000),
  fromBacklog: z.boolean(),
  createdAt: timestamp,
  updatedAt: timestamp,
})

export const sessionSchema = z
  .object({
    id,
    bookId: id,
    readingId: id,
    date: isoDay,
    startPage: count.max(50_000).optional(),
    endPage: count.max(50_000).optional(),
    pages: positive.max(3000),
    minutes: positive.max(1440).optional(),
    notes: z.string().max(20_000),
    createdAt: timestamp,
    updatedAt: timestamp,
  })
  .refine((s) => (s.startPage === undefined) === (s.endPage === undefined), 'Falta la página inicial o la final')
  .refine(
    (s) => s.startPage === undefined || s.endPage === undefined || s.endPage - s.startPage === s.pages,
    'Las páginas leídas no coinciden con el rango',
  )

export const NOTE_KINDS = ['reflection', 'idea', 'opinion', 'character', 'concept'] as const
export const noteSchema = z.object({
  id,
  kind: z.enum(NOTE_KINDS),
  bookId: id.optional(),
  date: isoDay,
  title: z.string().max(300),
  text: z.string().trim().min(1, 'Escribí algo antes de guardar').max(50_000),
  createdAt: timestamp,
  updatedAt: timestamp,
})

export const quoteSchema = z.object({
  id,
  bookId: id.optional(),
  sessionId: id.optional(),
  date: isoDay,
  text: z.string().trim().min(1, 'La cita está vacía').max(20_000),
  page: count.max(50_000).optional(),
  tags: z.array(z.string().trim().min(1).max(50)).max(50),
  favorite: z.boolean(),
  createdAt: timestamp,
  updatedAt: timestamp,
})

/** Preferencia por misión: historial de activaciones, para que apagar una no borre lo ya ganado. */
export const missionSchema = z.object({
  id,
  changes: z.array(z.object({ from: isoDay, enabled: z.boolean() })),
  updatedAt: timestamp,
})

export const goalSchema = z.object({
  id,
  year: z.number().int().min(1900).max(3000),
  books: positive.max(2000),
  pages: positive.max(1_000_000),
  monthlyPages: positive.max(100_000),
  dailyPages: positive.max(2000),
  updatedAt: timestamp,
})

export const XP_KINDS = ['daily', 'finish', 'backlog', 'streak', 'mission'] as const
export const xpSchema = z.object({
  id,
  year: z.number().int(),
  date: isoDay,
  kind: z.enum(XP_KINDS),
  amount: count,
  description: z.string(),
  createdAt: timestamp,
  updatedAt: timestamp,
})

export const achievementSchema = z.object({
  id,
  year: z.number().int(),
  key: z.string(),
  unlockedOn: isoDay,
})

export const profileSchema = z.object({
  id: z.literal('me'),
  name: z.string().trim().min(1).max(60),
  mainBookId: id.optional(),
  updatedAt: timestamp,
})

export const settingsSchema = z.object({
  id: z.literal('app'),
  animations: z.boolean(),
  lastBackupAt: timestamp.optional(),
  updatedAt: timestamp,
})

export type Book = z.infer<typeof bookSchema>
export type BookStatus = z.infer<typeof bookStatus>
export type Reading = z.infer<typeof readingSchema>
export type Session = z.infer<typeof sessionSchema>
export type Note = z.infer<typeof noteSchema>
export type NoteKind = Note['kind']
export type Quote = z.infer<typeof quoteSchema>
export type MissionPref = z.infer<typeof missionSchema>
export type Goal = z.infer<typeof goalSchema>
export type XpTransaction = z.infer<typeof xpSchema>
export type XpKind = XpTransaction['kind']
export type Achievement = z.infer<typeof achievementSchema>
export type Profile = z.infer<typeof profileSchema>
export type Settings = z.infer<typeof settingsSchema>

/** Los registros originales de los que se deriva todo lo demás. */
export interface Facts {
  books: Book[]
  readings: Reading[]
  sessions: Session[]
  missions: MissionPref[]
}
