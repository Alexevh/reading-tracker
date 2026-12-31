import { useRef, useState, type FormEvent } from 'react'
import { saveBook } from '../db/actions'
import { newId } from '../db/db'
import type { Book, BookStatus } from '../domain/schema'
import { fetchCover, lookupBook, parseCode } from '../openlibrary/openlibrary'
import { useLibrary } from '../state/library'
import { BookCover, shrinkImage } from './BookCover'
import { STATUS } from './status'
import { Button, Field, messageOf, Modal, optionalInt, useFeedback } from './ui'

const GENRES = ['Arte', 'Aventura', 'Biografía', 'Ciencia', 'Ciencia ficción', 'Clásicos', 'Cómic', 'Cuento', 'Desarrollo personal', 'Distopía', 'Economía', 'Ensayo', 'Fantasía', 'Ficción literaria', 'Filosofía', 'Historia', 'Humor', 'Infantil', 'Juvenil', 'Memorias', 'Narrativa latinoamericana', 'Negocios', 'Novela', 'Novela histórica', 'Poesía', 'Policial', 'Política', 'Psicología', 'Religión', 'Romance', 'Teatro', 'Tecnología', 'Terror', 'Thriller', 'Viajes']

const BAD_CODE = 'Ese código no es válido. Revisá los números del ISBN (10 o 13) o pegá el enlace de una edición de Open Library.'

export function BookForm({ book, onClose }: { book?: Book; onClose: () => void }) {
  const lib = useLibrary()
  const { toast } = useFeedback()
  const info = book && lib.infos.get(book.id)
  const [id] = useState(book?.id ?? newId())
  const [f, setF] = useState({
    title: book?.title ?? '', author: book?.author ?? '', genre: book?.genre ?? '', totalPages: book?.totalPages?.toString() ?? '',
    publisher: book?.publisher ?? '', publishedYear: book?.publishedYear?.toString() ?? '', acquiredOn: book?.acquiredOn ?? '',
    status: (book?.status ?? 'pending') as BookStatus, rating: book?.rating, comments: book?.comments ?? '', tags: book?.tags.join(', ') ?? '',
    code: book?.isbn ?? book?.openLibraryId ?? '', isbn: book?.isbn, openLibraryId: book?.openLibraryId,
    previousReads: String(book?.previousReads ?? 0), cover: book?.cover,
    startedOn: info?.reading?.startedOn ?? '', finishedOn: info?.reading?.finishedOn ?? '', initialPage: String(info?.reading?.initialPage ?? 0),
  })
  const [error, setError] = useState('')
  const busy = useRef(false)
  const [search, setSearch] = useState<{ busy: boolean; text: string }>({ busy: false, text: '' })
  /** Lo que completó la última búsqueda: otra búsqueda puede reemplazarlo, lo escrito a mano no. */
  const filled = useRef<Partial<typeof f>>({})
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }))
  const text = (k: 'title' | 'author' | 'genre' | 'publisher' | 'tags' | 'totalPages' | 'publishedYear' | 'previousReads' | 'initialPage' | 'acquiredOn' | 'startedOn' | 'finishedOn') =>
    ({ value: f[k], onChange: (e: { target: { value: string } }) => set(k, e.target.value) })
  const genres = [...new Set([...GENRES, ...lib.facts.books.map((b) => b.genre).filter(Boolean)])].sort((a, b) => a.localeCompare(b, 'es'))
  const started = f.status !== 'pending' || !!info?.reading

  const pick = async (file?: File) => {
    if (!file) return
    try {
      set('cover', await shrinkImage(file))
    } catch {
      setError('No se pudo leer esa imagen. Probá con un JPG, PNG o WebP.')
    }
  }

  const fill = (values: Partial<typeof f>) => {
    const before = filled.current
    filled.current = { ...before, ...values }
    setF((p) => {
      const next = { ...p }
      for (const k of Object.keys(values) as (keyof typeof f)[]) if (!p[k] || p[k] === before[k]) Object.assign(next, { [k]: values[k] })
      return next
    })
  }

  const lookup = async () => {
    if (search.busy) return
    const code = parseCode(f.code)
    if (!code) return setSearch({ busy: false, text: BAD_CODE })
    setSearch({ busy: true, text: 'Buscando en Open Library…' })
    try {
      const b = await lookupBook(code)
      setF((p) => ({ ...p, isbn: b.isbn, openLibraryId: b.openLibraryId }))
      fill({
        title: b.title, author: b.author, genre: b.genre, publisher: b.publisher,
        totalPages: b.totalPages?.toString() ?? '', publishedYear: b.publishedYear?.toString() ?? '', cover: undefined,
      })
      let text = `Encontrado: «${b.title}». Revisá los datos antes de guardar.`
      if (b.coverUrl) {
        setSearch({ busy: true, text: 'Datos completados. Trayendo la portada…' })
        try {
          fill({ cover: await shrinkImage(await fetchCover(b.coverUrl)) })
        } catch (err) {
          console.warn(err)
          text += ' La portada no se pudo descargar.'
        }
      }
      setSearch({ busy: false, text })
    } catch (err) {
      setSearch({ busy: false, text: messageOf(err) })
    }
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy.current || search.busy) return
    const ints = [f.totalPages, f.publishedYear, f.previousReads, f.initialPage].map(optionalInt)
    if (!f.title.trim()) return setError('El título es obligatorio.')
    if (ints.some((n) => n !== undefined && !Number.isInteger(n))) return setError('Páginas, año y lecturas tienen que ser números enteros.')
    const [totalPages, publishedYear, previousReads, initialPage] = ints
    if (totalPages !== undefined && totalPages < 1) return setError('El total de páginas tiene que ser mayor que cero.')
    const code = parseCode(f.code)
    if (f.code.trim() && !code) return setError(BAD_CODE)
    busy.current = true
    try {
      await saveBook({
        isbn: f.isbn, openLibraryId: f.openLibraryId, ...code,
        id, title: f.title, author: f.author, genre: f.genre, totalPages, publishedYear, previousReads: previousReads ?? 0, cover: f.cover,
        publisher: f.publisher.trim() || undefined, acquiredOn: f.acquiredOn || undefined, status: f.status, rating: f.rating, comments: f.comments,
        tags: [...new Set(f.tags.split(',').map((t) => t.trim()).filter(Boolean))],
        startedOn: started ? f.startedOn || undefined : undefined, finishedOn: f.status === 'finished' ? f.finishedOn || undefined : undefined,
        initialPage: started ? (initialPage ?? 0) : 0,
      })
      toast(book ? 'Libro actualizado.' : `«${f.title.trim()}» ya está en tu biblioteca.`)
      onClose()
    } catch (err) {
      setError(messageOf(err))
    } finally {
      busy.current = false
    }
  }

  return (
    <Modal title={book ? 'Editar libro' : 'Agregar libro'} onClose={onClose} wide>
      <form onSubmit={submit} noValidate>
        <Field label="Código del libro" hint="ISBN, el número del código de barras. Los datos salen de Open Library." className="mb-6">{(i) => (
          <div className="flex gap-2">
            <input id={i} className="field min-w-0 flex-1" autoFocus={!book} autoComplete="off" placeholder="978…" readOnly={search.busy} value={f.code}
              onChange={(e) => { const code = e.target.value; setF((p) => ({ ...p, code, isbn: undefined, openLibraryId: undefined })); setSearch({ busy: false, text: '' }) }}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void lookup() } }} />
            <Button className="shrink-0" disabled={search.busy || !f.code.trim()} onClick={() => void lookup()}>Buscar datos</Button>
          </div>
        )}</Field>
        <p role="status" className={search.text ? '-mt-3 mb-6 text-sm' : 'sr-only'}>{search.text}</p>
        <div className="grid gap-6 sm:grid-cols-[9rem_1fr]">
          <div className="mx-auto w-32 sm:w-full">
            <BookCover book={{ id, title: f.title || 'Título', author: f.author, cover: f.cover, genre: '', status: 'pending', comments: '', tags: [], previousReads: 0, createdAt: '', updatedAt: '' }} />
            <label className="mt-2 flex min-h-11 cursor-pointer items-center justify-center rounded border border-[#6a5238] text-sm hover:border-gold has-focus-visible:outline-2 has-focus-visible:outline-gold">
              {f.cover ? 'Cambiar portada' : 'Subir portada'}
              <input type="file" accept="image/*" className="sr-only" onChange={(e) => void pick(e.target.files?.[0])} />
            </label>
            {f.cover && <Button variant="ghost" className="w-full" onClick={() => set('cover', undefined)}>Quitar</Button>}
          </div>
          <div className="space-y-4">
            <Field label="Título">{(i) => <input id={i} className="field" autoFocus={!!book} required {...text('title')} />}</Field>
            <Field label="Autor">{(i) => <input id={i} className="field" {...text('author')} />}</Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Género">{(i) => <><input id={i} className="field" list="genres" {...text('genre')} /><datalist id="genres">{genres.map((g) => <option key={g} value={g} />)}</datalist></>}</Field>
              <Field label="Páginas">{(i) => <input id={i} className="field" type="number" inputMode="numeric" min={1} {...text('totalPages')} />}</Field>
            </div>
            {!book && (
              <Field label="Estado">{(i) => <select id={i} className="field" value={f.status} onChange={(e) => set('status', e.target.value as BookStatus)}>{Object.entries(STATUS).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}</select>}</Field>
            )}
            {started && (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Fecha de inicio">{(i) => <input id={i} type="date" className="field" max={lib.today} {...text('startedOn')} />}</Field>
                {f.status === 'finished' && <Field label="Fecha de finalización" hint={book ? undefined : 'Sin fecha queda en la colección, fuera de cualquier año.'}>{(i) => <input id={i} type="date" className="field" max={lib.today} {...text('finishedOn')} />}</Field>}
                {f.status !== 'finished' && <Field label="Página donde ibas" hint="Lo leído antes de registrar. No da XP.">{(i) => <input id={i} type="number" inputMode="numeric" min={0} className="field" {...text('initialPage')} />}</Field>}
              </div>
            )}
          </div>
        </div>
        <details className="mt-4" open={!!book}>
          <summary className="min-h-11 py-3 text-sm text-dust hover:text-parchment">Más datos: editorial, etiquetas, comentarios</summary>
          <div className="space-y-4 pt-2">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Editorial">{(i) => <input id={i} className="field" {...text('publisher')} />}</Field>
              <Field label="Año de publicación">{(i) => <input id={i} type="number" inputMode="numeric" className="field" {...text('publishedYear')} />}</Field>
              <Field label="Fecha de adquisición">{(i) => <input id={i} type="date" className="field" {...text('acquiredOn')} />}</Field>
              <Field label="Lecturas anteriores" hint="Veces que lo leíste antes de usar la app.">{(i) => <input id={i} type="number" inputMode="numeric" min={0} className="field" {...text('previousReads')} />}</Field>
            </div>
            <Field label="Etiquetas" hint="Separadas por comas.">{(i) => <input id={i} className="field" {...text('tags')} />}</Field>
            <Field label="Comentarios">{(i) => <textarea id={i} rows={3} className="field font-body" value={f.comments} onChange={(e) => set('comments', e.target.value)} />}</Field>
          </div>
        </details>
        {error && <p role="alert" className="mt-4 rounded border border-ember bg-[#3a1814] px-3 py-2 text-sm">{error}</p>}
        <div className="mt-6 flex justify-end gap-2">
          <Button onClick={onClose}>Cancelar</Button>
          <Button type="submit" variant="primary" disabled={search.busy}>{book ? 'Guardar cambios' : 'Agregar libro'}</Button>
        </div>
      </form>
    </Modal>
  )
}
