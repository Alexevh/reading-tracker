import { z } from 'zod'
import { UserError } from '../db/actions'

// Único servicio externo de la app. Solo se consulta cuando el usuario busca un código, y solo recibe ese código.
const SITE = 'https://openlibrary.org'

export type BookCode = { isbn: string } | { openLibraryId: string }

export interface FoundBook {
  openLibraryId: string
  isbn?: string
  title: string
  author: string
  genre: string
  publisher: string
  totalPages?: number
  publishedYear?: number
  coverUrl?: string
}

export const openLibraryUrl = (openLibraryId: string) => `${SITE}/books/${openLibraryId}`

const checkDigit13 = (first12: string) => String((10 - ([...first12].reduce((t, d, i) => t + Number(d) * (i % 2 ? 3 : 1), 0) % 10)) % 10)

/** Acepta ISBN-10 o 13, con o sin guiones, y el identificador o enlace de una edición de Open Library. El ISBN sale siempre como 13. */
export function parseCode(input: string): BookCode | undefined {
  const edition = /(?:^|\/)(OL\d+M)(?:$|[/?#.])/i.exec(input.trim())
  if (edition) return { openLibraryId: edition[1]!.toUpperCase() }
  const s = input.replace(/^\s*ISBN(?:-1[03])?:?/i, '').replace(/[\s\-\u2010-\u2015]/g, '').toUpperCase()
  if (/^97[89]\d{10}$/.test(s)) return checkDigit13(s.slice(0, 12)) === s[12] ? { isbn: s } : undefined
  if (/^\d{9}[\dX]$/.test(s)) {
    const sum = [...s].reduce((t, d, i) => t + (d === 'X' ? 10 : Number(d)) * (10 - i), 0)
    return sum % 11 === 0 ? { isbn: `978${s.slice(0, 9)}${checkDigit13(`978${s.slice(0, 9)}`)}` } : undefined
  }
  return undefined
}

const named = z.array(z.object({ name: z.string() })).optional().catch(undefined)
const editionSchema = z.object({
  key: z.string().regex(/^\/books\/OL\d+M$/),
  title: z.string().trim().min(1),
  authors: named,
  publishers: named,
  subjects: named,
  number_of_pages: z.number().int().positive().max(50_000).optional().catch(undefined),
  publish_date: z.string().optional().catch(undefined),
  identifiers: z.object({ isbn_13: z.array(z.string()).optional(), isbn_10: z.array(z.string()).optional() }).optional().catch(undefined),
  cover: z.object({ large: z.string() }).optional().catch(undefined),
})

const FICTION: [RegExp, string][] = [
  [/science fiction|ciencia[- ]ficci[oó]n/i, 'Ciencia ficción'], [/fantasy|fant[aá]stica|fantas[ií]a/i, 'Fantasía'],
  [/historical fiction|novela hist[oó]rica/i, 'Novela histórica'], [/detective|mystery|polic[ií]a/i, 'Policial'],
  [/horror|terror/i, 'Terror'], [/short stories|cuentos/i, 'Cuento'],
  [/thriller|suspense/i, 'Thriller'], [/romance fiction|fiction, romance|love stories|novela rom[aá]ntica/i, 'Romance'],
]
const NON_FICTION: [RegExp, string][] = [
  [/poetry|poes[ií]a/i, 'Poesía'], [/biograph|biograf/i, 'Biografía'], [/philosophy|filosof[ií]a/i, 'Filosofía'],
  [/psychology|psicolog[ií]a/i, 'Psicología'], [/history|historia/i, 'Historia'],
]
/**
 * Los temas de Open Library son libres y ruidosos: gana el género con más menciones.
 * En listas largas, una mención suelta no alcanza («Cien años de soledad» trae un «Fantasy» entre cincuenta).
 */
function genreOf(subjects: string[]): string {
  const min = subjects.length > 5 ? 2 : 1
  const top = (rules: [RegExp, string][]) =>
    rules.map(([re, genre]) => ({ genre, votes: subjects.filter((s) => re.test(s)).length })).filter((x) => x.votes >= min).sort((a, b) => b.votes - a.votes)[0]?.genre
  const fiction = subjects.some((s) => /\bfiction\b|ficci[oó]n|novela/i.test(s) && !/non-?\s?fiction|no ficci[oó]n/i.test(s))
  const literary = subjects.some((s) => /literary fiction|fiction, literary|fiction \/ literary|ficci[oó]n literaria/i.test(s))
  const latin = fiction && subjects.some((s) => /latin ?american (fiction|literature)|latin america, fiction|spanish american fiction|(narrativa|novela|literatura) (latino|hispano)americana/i.test(s))
  return top(FICTION) ?? (latin ? 'Narrativa latinoamericana' : literary ? 'Ficción literaria' : fiction ? 'Novela' : top(NON_FICTION)) ?? ''
}

const names = (list: { name: string }[] | undefined) => [...new Set((list ?? []).map((x) => x.name.trim()).filter(Boolean))]

/** Convierte la respuesta de Open Library. Devuelve undefined si no trae el libro. */
export function readResponse(json: unknown, code: BookCode): FoundBook | undefined {
  const first = z.record(z.string(), z.unknown()).parse(json)
  const entry = Object.values(first)[0]
  if (entry === undefined) return undefined
  const e = editionSchema.parse(entry)
  const year = /\b(1\d{3}|20\d{2})\b/.exec(e.publish_date ?? '')?.[1]
  const listed = [...(e.identifiers?.isbn_13 ?? []), ...(e.identifiers?.isbn_10 ?? [])].map(parseCode).find((c) => c && 'isbn' in c)
  return {
    openLibraryId: e.key.slice('/books/'.length),
    isbn: 'isbn' in code ? code.isbn : listed && 'isbn' in listed ? listed.isbn : undefined,
    title: e.title.slice(0, 300),
    author: names(e.authors).join(', ').slice(0, 200),
    genre: genreOf(names(e.subjects)),
    publisher: (names(e.publishers)[0] ?? '').slice(0, 200),
    totalPages: e.number_of_pages,
    publishedYear: year ? Number(year) : undefined,
    coverUrl: e.cover?.large,
  }
}

export async function lookupBook(code: BookCode): Promise<FoundBook> {
  const key = 'isbn' in code ? `ISBN:${code.isbn}` : `OLID:${code.openLibraryId}`
  let found: FoundBook | undefined
  try {
    const res = await fetch(`${SITE}/api/books?bibkeys=${key}&format=json&jscmd=data`, { signal: AbortSignal.timeout(15_000), referrerPolicy: 'no-referrer' })
    if (!res.ok) throw new Error(`Open Library respondió ${res.status}`)
    found = readResponse(await res.json(), code)
  } catch (e) {
    console.warn(e)
    throw new UserError('No se pudo consultar Open Library. Revisá la conexión o completá los datos a mano.')
  }
  if (!found) throw new UserError('Open Library no tiene ese código. Podés completar los datos a mano.')
  return found
}

export async function fetchCover(url: string): Promise<Blob> {
  const res = await fetch(url, { signal: AbortSignal.timeout(15_000), referrerPolicy: 'no-referrer' })
  if (!res.ok) throw new Error(`Portada: ${res.status}`)
  return res.blob()
}
