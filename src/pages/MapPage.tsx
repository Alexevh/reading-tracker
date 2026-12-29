import { Lock } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AdventureMap } from '../components/AdventureMap'
import { BookCover } from '../components/BookCover'
import { Bar, cx, PageHeader, Panel, plural } from '../components/ui'
import { shortDate } from '../domain/dates'
import { REGIONS } from '../domain/regions'
import { useLibrary } from '../state/library'

export function MapPage() {
  const { chronicle, year, goal, settings } = useLibrary()
  const books = chronicle.finished.length
  const next = REGIONS.find((r) => r.books > books)
  const scroller = useRef<HTMLDivElement>(null)
  // En pantallas chicas el mapa no entra completo: arranca mostrando el próximo destino.
  useEffect(() => {
    const el = scroller.current
    if (el) el.scrollLeft = (el.scrollWidth - el.clientWidth) * (REGIONS.findIndex((r) => r.books > books) / 4 || (books >= 20 ? 1 : 0))
  }, [books])
  const [key, setKey] = useState((next ?? REGIONS.at(-1)!).key)
  const index = REGIONS.findIndex((r) => r.key === key)
  const region = REGIONS[index]!
  const open = books >= region.books
  const previous = REGIONS[index - 1]?.books ?? 0
  const path = chronicle.finished.slice(previous, region.books)

  return (
    <>
      <PageHeader title="Mapa de aventura" lead={next ? `${plural(books, 'libro terminado', 'libros terminados')} en ${year}. ${next.books - books === 1 ? 'Falta 1' : `Faltan ${next.books - books}`} para llegar a ${next.name}.` : `Recorriste todo el mapa de ${year}.`} />
      <div ref={scroller} className="overflow-x-auto rounded-md border-4 border-[#4a3019]" tabIndex={0} role="region" aria-label="Mapa, desplazable"><div className="min-w-[44rem]"><AdventureMap books={books} selected={key} onSelect={(r) => setKey(r.key)} animate={settings.animations} /></div></div>
      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1fr_1.3fr]">
        <ul className="space-y-2" aria-label="Regiones">
          {REGIONS.map((r) => (
            <li key={r.key}>
              <button type="button" aria-pressed={r.key === key} onClick={() => setKey(r.key)} className={cx('flex min-h-12 w-full items-center justify-between gap-3 rounded border px-4 py-2 text-left', r.key === key ? 'border-gold bg-oak' : 'border-grain hover:border-bronze')}>
                <span className={cx('font-display', books < r.books && 'text-dust')}>{r.name}</span>
                <span className="flex shrink-0 items-center gap-1.5 text-sm text-dust">{books >= r.books ? 'Desbloqueada' : <><Lock size={13} />{books} / {r.books}</>}</span>
              </button>
            </li>
          ))}
        </ul>
        <Panel title={region.name}>
          <p className="font-body text-lg italic">{region.lore}</p>
          {open ? <p className="mt-3 text-sm text-dust">Desbloqueada el {shortDate(chronicle.finished[region.books - 1]!.reading.finishedOn!)}.</p> : <div className="mt-4"><Bar value={(books / region.books) * 100} label={`Avance hacia ${region.name}`} tone="bg-gold" /><p className="mt-1.5 text-sm text-dust">{region.books - books === 1 ? 'Falta 1 libro' : `Faltan ${region.books - books} libros`} para entrar.</p></div>}
          {path.length > 0 && <><h3 className="mt-5 mb-3 text-sm font-semibold">Libros de este tramo</h3><ul className="grid grid-cols-4 gap-3 sm:grid-cols-6">{path.map((f) => <li key={f.reading.id}><Link to={`/biblioteca/${f.book.id}`} title={f.book.title}><BookCover book={f.book} /><span className="sr-only">{f.book.title}</span></Link></li>)}</ul></>}
          <div className="mt-5 border-t border-grain pt-4"><p className="mb-1.5 flex justify-between text-sm"><span>Meta de {year}</span><span className="text-dust">{books} de {goal.books} libros</span></p><Bar value={(books / goal.books) * 100} label="Meta anual de libros" /></div>
        </Panel>
      </div>
    </>
  )
}
