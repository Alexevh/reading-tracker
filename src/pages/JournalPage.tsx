import { Heart, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Button, cx, Empty, Field, IconButton, messageOf, Modal, optionalInt, PageHeader, Tabs, useFeedback } from '../components/ui'
import { deleteNote, deleteQuote, saveNote, saveQuote } from '../db/actions'
import { newId } from '../db/db'
import { shortDate } from '../domain/dates'
import type { Note, NoteKind, Quote } from '../domain/schema'
import { useLibrary } from '../state/library'

export const KINDS: Record<NoteKind, string> = { reflection: 'Reflexión', idea: 'Idea', opinion: 'Opinión', character: 'Personaje', concept: 'Concepto' }
const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

export function JournalPage() {
  const lib = useLibrary()
  const [params] = useSearchParams()
  const [tab, setTab] = useState<'notes' | 'quotes'>('notes')
  const [q, setQ] = useState('')
  const [bookId, setBookId] = useState(params.get('libro') ?? '')
  const [kind, setKind] = useState<NoteKind | ''>('')
  const [fav, setFav] = useState(false)
  const [adding, setAdding] = useState(false)

  const match = (x: { bookId?: string; text: string }, extra: string) =>
    (!bookId || x.bookId === bookId) && (!q || fold(`${x.text} ${extra} ${x.bookId ? (lib.infos.get(x.bookId)?.book.title ?? '') : ''}`).includes(fold(q.trim())))
  const byDate = (a: Note | Quote, b: Note | Quote) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)
  const notes = lib.notes.filter((n) => match(n, n.title) && (!kind || n.kind === kind)).sort(byDate)
  const quotes = lib.quotes.filter((x) => match(x, x.tags.join(' ')) && (!fav || x.favorite)).sort(byDate)
  const total = tab === 'notes' ? lib.notes.length : lib.quotes.length
  const list = tab === 'notes' ? notes : quotes

  return (
    <>
      <PageHeader title="Diario" lead="Lo que un libro te dejó, para volver a encontrarlo." actions={<Button variant="primary" onClick={() => setAdding(true)}><Plus size={18} />{tab === 'notes' ? 'Nueva entrada' : 'Nueva cita'}</Button>} />
      <div className="mb-6 flex flex-wrap gap-2">
        <Tabs label="Sección" value={tab} onChange={setTab} options={[{ value: 'notes', label: `Entradas (${lib.notes.length})` }, { value: 'quotes', label: `Citas (${lib.quotes.length})` }]} />
        <div className="relative min-w-52 flex-1"><Search size={18} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-dust" /><input type="search" aria-label="Buscar en el diario" placeholder="Buscar en el texto" className="field pl-10" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <BookSelect value={bookId} onChange={setBookId} empty="Todos los libros" className="w-auto max-w-full sm:max-w-60" />
        {tab === 'notes' ? (
          <select aria-label="Tipo" className="field w-auto" value={kind} onChange={(e) => setKind(e.target.value as NoteKind | '')}><option value="">Todos los tipos</option>{Object.entries(KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        ) : <Button aria-pressed={fav} onClick={() => setFav(!fav)} className={cx(fav && 'border-gold text-gold')}><Heart size={16} fill={fav ? 'currentColor' : 'none'} />Favoritas</Button>}
      </div>
      {!list.length ? (
        <Empty title={total ? 'Nada coincide con la búsqueda' : tab === 'notes' ? 'El diario está en blanco' : 'Todavía no hay citas'}>{total ? undefined : tab === 'notes' ? 'Anotá una idea, un personaje o qué te pareció el capítulo de hoy.' : 'También podés guardar una cita al registrar una lectura.'}</Empty>
      ) : (
        <div className="gap-5 md:columns-2 [&>*]:mb-5 [&>*]:break-inside-avoid">{tab === 'notes' ? notes.map((n) => <NoteCard key={n.id} note={n} showBook />) : quotes.map((x) => <QuoteCard key={x.id} quote={x} showBook />)}</div>
      )}
      {adding && (tab === 'notes' ? <NoteForm bookId={bookId} onClose={() => setAdding(false)} /> : <QuoteForm bookId={bookId} onClose={() => setAdding(false)} />)}
    </>
  )
}

function BookSelect({ value, onChange, empty, id, className }: { value: string; onChange: (v: string) => void; empty: string; id?: string; className?: string }) {
  const { facts } = useLibrary()
  return (
    <select id={id} aria-label={id ? undefined : 'Libro'} className={cx('field', className)} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{empty}</option>{[...facts.books].sort((a, b) => a.title.localeCompare(b.title, 'es')).map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}
    </select>
  )
}

function Source({ bookId, page, date }: { bookId?: string; page?: number; date: string }) {
  const { infos } = useLibrary()
  const book = bookId ? infos.get(bookId)?.book : undefined
  return <>{book && <><Link to={`/biblioteca/${book.id}`} className="underline">{book.title}</Link>{page !== undefined && `, pág. ${page}`} · </>}{shortDate(date)}</>
}

export function NoteCard({ note, showBook }: { note: Note; showBook?: boolean }) {
  const [editing, setEditing] = useState(false)
  const { confirm, attempt } = useFeedback()
  const remove = async () => {
    if (await confirm({ title: 'Eliminar entrada', body: 'No se puede deshacer.', confirm: 'Eliminar', danger: true })) await attempt(() => deleteNote(note.id), 'Entrada eliminada.')
  }
  return (
    <article className="panel p-4">
      <div className="flex items-start justify-between gap-2">
        <div><p className="text-xs text-gold">{KINDS[note.kind]}</p>{note.title && <h3 className="mt-0.5 font-semibold">{note.title}</h3>}</div>
        <div className="-mt-2 -mr-2 flex"><IconButton label="Editar entrada" onClick={() => setEditing(true)}><Pencil size={15} /></IconButton><IconButton label="Eliminar entrada" onClick={() => void remove()}><Trash2 size={15} /></IconButton></div>
      </div>
      <p className="mt-1 font-body leading-relaxed [overflow-wrap:anywhere] whitespace-pre-wrap">{note.text}</p>
      <p className="mt-3 text-xs text-dust"><Source bookId={showBook ? note.bookId : undefined} date={note.date} /></p>
      {editing && <NoteForm note={note} onClose={() => setEditing(false)} />}
    </article>
  )
}

export function QuoteCard({ quote, showBook }: { quote: Quote; showBook?: boolean }) {
  const [editing, setEditing] = useState(false)
  const { confirm, attempt } = useFeedback()
  const remove = async () => {
    if (await confirm({ title: 'Eliminar cita', body: 'No se puede deshacer.', confirm: 'Eliminar', danger: true })) await attempt(() => deleteQuote(quote.id), 'Cita eliminada.')
  }
  const btn = 'text-[#5f4528]! hover:bg-[#cdb482]! hover:text-[#33241a]!'
  return (
    <article className="parchment p-4 shadow-md">
      <blockquote className="font-body text-lg leading-relaxed italic [overflow-wrap:anywhere] whitespace-pre-wrap">«{quote.text}»</blockquote>
      <div className="mt-2 flex items-end justify-between gap-2">
        <p className="text-xs text-[#5f4528]"><Source bookId={showBook ? quote.bookId : undefined} page={quote.page} date={quote.date} />{!showBook && quote.page !== undefined && ` · pág. ${quote.page}`}{quote.tags.length > 0 && ` · ${quote.tags.join(', ')}`}</p>
        <div className="-mr-2 -mb-2 flex">
          <IconButton label={quote.favorite ? 'Quitar de favoritas' : 'Marcar como favorita'} aria-pressed={quote.favorite} className={btn} onClick={() => void attempt(() => saveQuote({ ...quote, favorite: !quote.favorite }))}><Heart size={16} fill={quote.favorite ? '#8f332c' : 'none'} /></IconButton>
          <IconButton label="Editar cita" className={btn} onClick={() => setEditing(true)}><Pencil size={15} /></IconButton><IconButton label="Eliminar cita" className={btn} onClick={() => void remove()}><Trash2 size={15} /></IconButton>
        </div>
      </div>
      {editing && <QuoteForm quote={quote} onClose={() => setEditing(false)} />}
    </article>
  )
}

function useSubmit(save: () => Promise<unknown>, onClose: () => void) {
  const [error, setError] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    save().then(onClose, (err: unknown) => setError(messageOf(err)))
  }
  const footer = (
    <>
      {error && <p role="alert" className="rounded border border-ember bg-[#3a1814] px-3 py-2 text-sm">{error}</p>}
      <div className="flex justify-end gap-2"><Button onClick={onClose}>Cancelar</Button><Button type="submit" variant="primary">Guardar</Button></div>
    </>
  )
  return { submit, footer }
}

function NoteForm({ note, bookId: initial, onClose }: { note?: Note; bookId?: string; onClose: () => void }) {
  const { today } = useLibrary()
  const [id] = useState(note?.id ?? newId())
  const [kind, setKind] = useState<NoteKind>(note?.kind ?? 'reflection')
  const [bookId, setBookId] = useState(note?.bookId ?? initial ?? '')
  const [title, setTitle] = useState(note?.title ?? '')
  const [text, setText] = useState(note?.text ?? '')
  const { submit, footer } = useSubmit(() => saveNote({ id, kind, bookId: bookId || undefined, date: note?.date ?? today, title: title.trim(), text }), onClose)
  return (
    <Modal title={note ? 'Editar entrada' : 'Nueva entrada'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Tipo">{(i) => <select id={i} className="field" value={kind} onChange={(e) => setKind(e.target.value as NoteKind)}>{Object.entries(KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>}</Field>
          <Field label="Libro">{(i) => <BookSelect id={i} value={bookId} onChange={setBookId} empty="Ninguno" />}</Field>
        </div>
        <Field label="Título (opcional)">{(i) => <input id={i} className="field" value={title} onChange={(e) => setTitle(e.target.value)} />}</Field>
        <Field label="Texto">{(i) => <textarea id={i} rows={7} autoFocus className="field font-body" value={text} onChange={(e) => setText(e.target.value)} />}</Field>
        {footer}
      </form>
    </Modal>
  )
}

function QuoteForm({ quote, bookId: initial, onClose }: { quote?: Quote; bookId?: string; onClose: () => void }) {
  const { today } = useLibrary()
  const [id] = useState(quote?.id ?? newId())
  const [bookId, setBookId] = useState(quote?.bookId ?? initial ?? '')
  const [text, setText] = useState(quote?.text ?? '')
  const [page, setPage] = useState(quote?.page?.toString() ?? '')
  const [tags, setTags] = useState(quote?.tags.join(', ') ?? '')
  const { submit, footer } = useSubmit(
    () => saveQuote({ id, sessionId: quote?.sessionId, bookId: bookId || undefined, date: quote?.date ?? today, text, page: optionalInt(page), tags: [...new Set(tags.split(',').map((t) => t.trim()).filter(Boolean))], favorite: quote?.favorite ?? false }),
    onClose,
  )
  return (
    <Modal title={quote ? 'Editar cita' : 'Nueva cita'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Cita">{(i) => <textarea id={i} rows={5} autoFocus className="field font-body" value={text} onChange={(e) => setText(e.target.value)} />}</Field>
        <div className="grid grid-cols-[1fr_6rem] gap-3">
          <Field label="Libro">{(i) => <BookSelect id={i} value={bookId} onChange={setBookId} empty="Ninguno" />}</Field>
          <Field label="Página">{(i) => <input id={i} type="number" inputMode="numeric" min={0} className="field" value={page} onChange={(e) => setPage(e.target.value)} />}</Field>
        </div>
        <Field label="Etiquetas" hint="Separadas por comas.">{(i) => <input id={i} className="field" value={tags} onChange={(e) => setTags(e.target.value)} />}</Field>
        {footer}
      </form>
    </Modal>
  )
}
