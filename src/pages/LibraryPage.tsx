import { Grid2x2, List, Plus, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { BookCover, leatherOf } from '../components/BookCover'
import { BookForm } from '../components/BookForm'
import { Stars, STATUS, StatusTag } from '../components/status'
import { Bar, Button, cx, Empty, IconButton, PageHeader, plural, Tabs } from '../components/ui'
import { shortDate, yearOf } from '../domain/dates'
import type { BookStatus } from '../domain/schema'
import { useLibrary, type BookInfo } from '../state/library'

type View = 'all' | 'shelf' | 'history'
type Sort = 'recent' | 'title' | 'author' | 'progress' | 'pages' | 'rating' | 'lastRead'
const SORTS: Record<Sort, { label: string; fn: (a: BookInfo, b: BookInfo) => number }> = {
  recent: { label: 'Agregados recientemente', fn: (a, b) => b.book.createdAt.localeCompare(a.book.createdAt) },
  lastRead: { label: 'Leídos recientemente', fn: (a, b) => (b.lastRead ?? '').localeCompare(a.lastRead ?? '') },
  title: { label: 'Título', fn: (a, b) => a.book.title.localeCompare(b.book.title, 'es') },
  author: { label: 'Autor', fn: (a, b) => a.book.author.localeCompare(b.book.author, 'es') },
  progress: { label: 'Avance', fn: (a, b) => (b.progress.percent ?? -1) - (a.progress.percent ?? -1) },
  pages: { label: 'Cantidad de páginas', fn: (a, b) => (b.book.totalPages ?? 0) - (a.book.totalPages ?? 0) },
  rating: { label: 'Calificación', fn: (a, b) => (b.book.rating ?? 0) - (a.book.rating ?? 0) },
}
const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

export function LibraryPage() {
  const { infos } = useLibrary()
  const [params, setParams] = useSearchParams()
  const [adding, setAdding] = useState(params.has('nuevo'))
  const view = (params.get('vista') as View | null) ?? 'all'
  const books = [...infos.values()]
  const close = () => {
    setAdding(false)
    if (params.has('nuevo')) setParams({}, { replace: true })
  }
  return (
    <>
      <PageHeader title="Mi biblioteca" lead={books.length ? `${plural(books.length, 'libro')} en tus estantes, compartidos entre todos los años.` : undefined}
        actions={<Button variant="primary" onClick={() => setAdding(true)}><Plus size={18} />Agregar libro</Button>} />
      {books.length === 0 ? (
        <Empty title="Los estantes están vacíos" action={<Button variant="primary" onClick={() => setAdding(true)}>Agregar el primer libro</Button>}>Con el título alcanza para empezar. El resto lo completás cuando quieras.</Empty>
      ) : (
        <>
          <div className="mb-6"><Tabs label="Vista" value={view} onChange={(v) => setParams(v === 'all' ? {} : { vista: v })} options={[{ value: 'all', label: 'Todos' }, { value: 'shelf', label: 'Próximas aventuras' }, { value: 'history', label: 'Colección histórica' }]} /></div>
          {view === 'all' ? <AllBooks books={books} /> : view === 'shelf' ? <Bookshelf books={books} onAdd={() => setAdding(true)} /> : <History books={books} />}
        </>
      )}
      {adding && <BookForm onClose={close} />}
    </>
  )
}

function AllBooks({ books }: { books: BookInfo[] }) {
  const [q, setQ] = useState('')
  const [genre, setGenre] = useState('')
  const [status, setStatus] = useState<BookStatus | ''>('')
  const [sort, setSort] = useState<Sort>('recent')
  const [layout, setLayout] = useState<'grid' | 'list'>(() => (localStorage.getItem('layout') === 'list' ? 'list' : 'grid'))
  const genres = [...new Set(books.map((b) => b.book.genre).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'))
  const shown = useMemo(
    () => books.filter(({ book: b }) => (!q || fold(`${b.title} ${b.author} ${b.tags.join(' ')}`).includes(fold(q.trim()))) && (!genre || b.genre === genre) && (!status || b.status === status)).sort(SORTS[sort].fn),
    [books, q, genre, status, sort],
  )
  const change = (l: 'grid' | 'list') => { setLayout(l); localStorage.setItem('layout', l) }
  return (
    <>
      <div className="mb-6 flex flex-wrap gap-2">
        <div className="relative min-w-56 flex-1 basis-full sm:basis-0"><Search size={18} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-dust" /><input type="search" aria-label="Buscar por título, autor o etiqueta" placeholder="Título, autor o etiqueta" className="field pl-10" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <select aria-label="Género" className="field w-auto max-w-full min-w-36 flex-1 sm:flex-none" value={genre} onChange={(e) => setGenre(e.target.value)}><option value="">Todos los géneros</option>{genres.map((g) => <option key={g}>{g}</option>)}</select>
        <select aria-label="Estado" className="field w-auto max-w-full min-w-36 flex-1 sm:flex-none" value={status} onChange={(e) => setStatus(e.target.value as BookStatus | '')}><option value="">Todos los estados</option>{Object.entries(STATUS).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}</select>
        <select aria-label="Ordenar por" className="field w-auto max-w-full min-w-36 flex-1 sm:flex-none" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>{Object.entries(SORTS).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}</select>
        <div className="flex">
          <IconButton label="Ver portadas" aria-pressed={layout === 'grid'} className={cx(layout === 'grid' && 'bg-oak text-gold')} onClick={() => change('grid')}><Grid2x2 size={18} /></IconButton>
          <IconButton label="Ver lista" aria-pressed={layout === 'list'} className={cx(layout === 'list' && 'bg-oak text-gold')} onClick={() => change('list')}><List size={18} /></IconButton>
        </div>
      </div>
      {!shown.length ? (
        <Empty title="Ningún libro coincide" action={<Button onClick={() => { setQ(''); setGenre(''); setStatus('') }}>Quitar filtros</Button>} />
      ) : layout === 'grid' ? (
        <ul className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
          {shown.map((i) => (
            <li key={i.book.id}>
              <Link to={`/biblioteca/${i.book.id}`} className="group block">
                <BookCover book={i.book} className="transition-transform group-hover:-translate-y-1" />
                <p className="mt-3 line-clamp-2 font-body leading-snug font-medium group-hover:text-gold">{i.book.title}</p>
                <p className="truncate text-sm text-dust">{i.book.author || 'Autor sin indicar'}</p>
                <div className="mt-2 flex items-center justify-between gap-2"><StatusTag status={i.book.status} /><Stars value={i.book.rating} /></div>
                {(i.book.status === 'reading' || i.book.status === 'paused') && <ProgressLine info={i} />}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="panel divide-y divide-grain">
          {shown.map((i) => (
            <li key={i.book.id}>
              <Link to={`/biblioteca/${i.book.id}`} className="grid grid-cols-[2.75rem_1fr_auto] items-center gap-4 p-3 hover:bg-oak sm:grid-cols-[2.75rem_2fr_1fr_1fr_auto]">
                <BookCover book={i.book} />
                <div className="min-w-0"><p className="truncate font-body font-medium">{i.book.title}</p><p className="truncate text-sm text-dust">{i.book.author || 'Autor sin indicar'}</p></div>
                <span className="hidden truncate text-sm text-dust sm:block">{i.book.genre}</span>
                <span className="hidden text-sm sm:block">{i.progress.total ? `${i.progress.page} / ${i.progress.total}` : i.progress.page ? `pág. ${i.progress.page}` : '—'}</span>
                <StatusTag status={i.book.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

export function ProgressLine({ info }: { info: BookInfo }) {
  const { page, percent, remaining } = info.progress
  if (percent === undefined) return <p className="mt-2 text-xs text-dust">Página {page} · total sin indicar</p>
  return (
    <div className="mt-2">
      <Bar value={percent} label={`Avance de ${info.book.title}`} />
      <p className="mt-1 flex justify-between text-xs text-dust"><span>{percent} %</span><span>{remaining === 0 ? 'Completo' : remaining === 1 ? 'Queda 1 pág.' : `Quedan ${remaining} págs.`}</span></p>
    </div>
  )
}

/** Libros pendientes de canto: el grosor sale de sus páginas. */
export function Bookshelf({ books, onAdd }: { books: BookInfo[]; onAdd?: () => void }) {
  const pending = books.filter((b) => b.book.status === 'pending')
  return (
    <section>
      <h2 className="text-xl font-semibold">Bookshelf: mis próximas aventuras</h2>
      <p className="mt-1 mb-4 font-body text-dust">{pending.length ? 'El grosor de cada lomo depende de sus páginas.' : 'No hay libros pendientes.'}</p>
      {pending.length ? <Shelf books={pending} /> : onAdd && <Button onClick={onAdd}>Agregar uno pendiente</Button>}
    </section>
  )
}

export function Shelf({ books }: { books: BookInfo[] }) {
  return (
    <div className="overflow-hidden rounded-md border-x-[10px] border-t-[10px] border-[#4a3019]">
      <ul className="flex flex-wrap items-end">
        {books.map(({ book }) => {
          const [leather, gilt] = leatherOf(book)
          const width = Math.round(Math.min(72, Math.max(44, 34 + (book.totalPages ?? 250) / 16)))
          const height = 176 + (book.title.length * 13) % 40
          return (
            <li key={book.id} className="shelf flex h-60 grow-0 items-end px-[2px] pt-4">
              <Link to={`/biblioteca/${book.id}`} title={`${book.title}${book.author ? `, de ${book.author}` : ''}`} aria-label={book.title}
                className="relative flex flex-col items-center justify-between rounded-t-sm py-3 transition-transform hover:-translate-y-2 focus-visible:-translate-y-2"
                style={{ width, height, color: gilt, background: `linear-gradient(90deg, #0008, transparent 22%, #fff2 45%, transparent 65%, #0008), ${leather}` }}>
                <span className="h-1.5 w-full border-y" style={{ borderColor: gilt }} />
                <span className="line-clamp-2 max-h-[72%] flex-1 overflow-hidden py-2 text-center font-display text-[13px] leading-tight font-semibold [writing-mode:vertical-rl]">{book.title}</span>
                <span className="h-1.5 w-full border-y" style={{ borderColor: gilt }} />
              </Link>
            </li>
          )
        })}
        <li aria-hidden className="shelf h-60 min-w-4 flex-1" />
      </ul>
    </div>
  )
}

function History({ books }: { books: BookInfo[] }) {
  const entries = books.flatMap((info) => {
    const done = info.readings.filter((r) => r.finishedOn).map((r) => ({ info, date: r.finishedOn, key: r.id }))
    return done.length ? done : info.timesRead ? [{ info, date: undefined, key: info.book.id }] : []
  })
  if (!entries.length) return <Empty title="La colección empieza con un final">Cuando termines un libro va a quedar acá, agrupado por año.</Empty>
  const years = [...new Set(entries.map((e) => (e.date ? yearOf(e.date) : 0)))].sort((a, b) => b - a)
  return (
    <div className="space-y-10">
      {years.map((y) => {
        const list = entries.filter((e) => (e.date ? yearOf(e.date) : 0) === y).sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))
        return (
          <section key={y}>
            <h2 className="mb-4 flex items-baseline gap-3 border-b border-grain pb-2 text-xl font-semibold">{y || 'Sin fecha'}<span className="font-ui text-sm font-normal text-dust">{plural(list.length, 'libro')}</span></h2>
            <ul className="grid grid-cols-3 gap-4 sm:grid-cols-4 md:grid-cols-6">
              {list.map((e) => (
                <li key={e.key}><Link to={`/biblioteca/${e.info.book.id}`} className="block hover:text-gold"><BookCover book={e.info.book} /><p className="mt-2 line-clamp-2 font-body text-sm">{e.info.book.title}</p><Stars value={e.info.book.rating} />{e.date && <p className="text-xs text-dust">{shortDate(e.date)}</p>}</Link></li>
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
