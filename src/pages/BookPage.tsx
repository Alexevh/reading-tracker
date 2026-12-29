import { ArrowLeft, ExternalLink, Pencil, Star, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { BookCover } from '../components/BookCover'
import { BookForm } from '../components/BookForm'
import { useCelebrate } from '../components/Rewards'
import { SessionForm } from '../components/SessionForm'
import { Stars, StatusTag } from '../components/status'
import { Button, Empty, Field, Modal, Panel, plural, useFeedback } from '../components/ui'
import { deleteBook, rateBook, saveProfile, setStatus, undoFinish } from '../db/actions'
import { shortDate } from '../domain/dates'
import type { BookStatus } from '../domain/schema'
import { openLibraryUrl } from '../openlibrary/openlibrary'
import { useLibrary } from '../state/library'
import { NoteCard, QuoteCard } from './JournalPage'
import { ProgressLine } from './LibraryPage'
import { SessionList } from './LogPage'

export function BookPage() {
  const { id = '' } = useParams()
  const lib = useLibrary()
  const navigate = useNavigate()
  const celebrate = useCelebrate()
  const { confirm, attempt } = useFeedback()
  const [modal, setModal] = useState<'edit' | 'log' | 'finish'>()
  const [finishDate, setFinishDate] = useState(lib.today)
  const info = lib.infos.get(id)
  if (!info) return <Empty title="Ese libro no está en la biblioteca" action={<Link to="/biblioteca" className="text-gold underline">Volver a los estantes</Link>} />
  const { book, reading, sessions } = info
  const isMain = lib.profile.mainBookId === id
  const change = (s: BookStatus, date?: string) => attempt(async () => celebrate(await setStatus(id, s, date)))

  const remove = async () => {
    const ok = await confirm({
      title: `Eliminar «${book.title}»`, confirm: 'Eliminar libro', danger: true,
      body: sessions.length ? `También se borran sus ${plural(sessions.length, 'sesión', 'sesiones')} y los XP que dieron. Tus notas y citas se conservan. Si lo dejaste a medias, podés marcarlo como abandonado y no perder nada.` : 'Tus notas y citas se conservan.',
    })
    if (ok && (await attempt(() => deleteBook(id), 'Libro eliminado.'))) navigate('/biblioteca')
  }

  const details: [string, string | undefined][] = [
    ['Género', book.genre], ['Editorial', book.publisher], ['Publicado', book.publishedYear?.toString()],
    ['Adquirido', book.acquiredOn && shortDate(book.acquiredOn)], ['Inicio', reading?.startedOn && shortDate(reading.startedOn)],
    ['Final', reading?.finishedOn && shortDate(reading.finishedOn)], ['Abandonado', reading?.abandonedOn && shortDate(reading.abandonedOn)],
    ['Veces leído', info.timesRead ? String(info.timesRead) : undefined], ['Etiquetas', book.tags.join(', ')], ['ISBN', book.isbn],
  ]
  const notes = lib.notes.filter((n) => n.bookId === id)
  const quotes = lib.quotes.filter((q) => q.bookId === id)
  const st = book.status

  return (
    <>
      <Link to="/biblioteca" className="mb-4 inline-flex min-h-11 items-center gap-2 text-sm text-dust hover:text-parchment"><ArrowLeft size={16} />Mi biblioteca</Link>
      <div className="grid gap-6 md:grid-cols-[14rem_1fr]">
        <div className="mx-auto w-44 md:w-full"><BookCover book={book} /></div>
        <div>
          <StatusTag status={st} />
          <h1 className="mt-2 text-3xl font-semibold [overflow-wrap:anywhere]">{book.title}</h1>
          <p className="mt-1 font-body text-lg text-dust">{book.author || 'Autor sin indicar'}</p>
          <div className="mt-2 -ml-2"><Stars value={book.rating} onChange={(v) => void attempt(() => rateBook(id, v))} /></div>
          {st !== 'pending' && <div className="max-w-md"><ProgressLine info={info} /></div>}
          <div className="mt-5 flex flex-wrap gap-2">
            {st !== 'finished' && <Button variant="primary" onClick={() => setModal('log')}>Registrar lectura</Button>}
            {st === 'pending' && <Button onClick={() => void change('reading')}>Empezar a leer</Button>}
            {st === 'reading' && <Button onClick={() => void change('paused')}>Pausar</Button>}
            {(st === 'paused' || st === 'abandoned') && <Button onClick={() => void change('reading')}>Retomar</Button>}
            {(st === 'reading' || st === 'paused') && <Button onClick={() => { setFinishDate(lib.today); setModal('finish') }}>Terminé el libro</Button>}
            {(st === 'reading' || st === 'paused') && <Button onClick={() => void change('abandoned')}>Abandonar</Button>}
            {(st === 'reading' || st === 'paused') && !sessions.length && <Button onClick={() => void change('pending')}>Volver a pendientes</Button>}
            {st === 'finished' && <Button variant="primary" onClick={() => void change('reading')}>Volver a leer</Button>}
            {st === 'finished' && reading?.finishMode === 'manual' && <Button onClick={() => void attempt(() => undoFinish(id), 'Lectura reabierta.')}>Deshacer final</Button>}
            {st === 'reading' && <Button aria-pressed={isMain} onClick={() => void attempt(() => saveProfile({ mainBookId: isMain ? undefined : id }))}><Star size={16} fill={isMain ? 'currentColor' : 'none'} className="text-gold" />{isMain ? 'Es tu lectura principal' : 'Hacer lectura principal'}</Button>}
            <Button variant="ghost" onClick={() => setModal('edit')}><Pencil size={16} />Editar</Button>
            <Button variant="ghost" onClick={() => void remove()}><Trash2 size={16} />Eliminar</Button>
          </div>
          <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3">{details.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt className="text-dust">{k}</dt><dd className="font-body text-base">{v}</dd></div>)}</dl>
          {book.openLibraryId && <a href={openLibraryUrl(book.openLibraryId)} target="_blank" rel="noreferrer" className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm text-gold underline">Ver en Open Library<ExternalLink size={14} /></a>}
          {book.comments && <p className="mt-5 max-w-prose font-body whitespace-pre-wrap">{book.comments}</p>}
        </div>
      </div>
      <div className="mt-8 grid items-start gap-6 lg:grid-cols-2">
        <Panel title="Sesiones"><SessionList sessions={sessions} hideBook /></Panel>
        <Panel title="Notas y citas" action={<Link to={`/diario?libro=${id}`} className="text-sm text-gold underline">Abrir en el diario</Link>}>
          {notes.length + quotes.length ? <div className="space-y-4">{quotes.map((q) => <QuoteCard key={q.id} quote={q} />)}{notes.map((n) => <NoteCard key={n.id} note={n} />)}</div> : <p className="font-body text-dust">Todavía no guardaste nada de este libro.</p>}
        </Panel>
      </div>
      {modal === 'edit' && <BookForm book={book} onClose={() => setModal(undefined)} />}
      {modal === 'log' && <Modal title={book.title} onClose={() => setModal(undefined)}><SessionForm bookId={id} onDone={() => setModal(undefined)} /></Modal>}
      {modal === 'finish' && (
        <Modal title="Terminé el libro" onClose={() => setModal(undefined)}>
          <Field label="¿Qué día lo terminaste?" hint={sessions.length ? 'Las páginas que falten registrar no se suman solas. Si leíste hoy, conviene registrarlas primero.' : 'Sin sesiones registradas, cuenta para tu meta y el mapa, pero no da XP.'}>{(i) => <input id={i} type="date" className="field" max={lib.today} value={finishDate} onChange={(e) => setFinishDate(e.target.value)} />}</Field>
          <div className="mt-5 flex justify-end gap-2"><Button onClick={() => setModal(undefined)}>Cancelar</Button><Button variant="primary" disabled={!finishDate} onClick={() => { setModal(undefined); void change('finished', finishDate) }}>Marcar como terminado</Button></div>
        </Modal>
      )}
    </>
  )
}
