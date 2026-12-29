import { Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { SessionForm } from '../components/SessionForm'
import { Button, duration, Empty, IconButton, Modal, PageHeader, Panel, plural, useFeedback } from '../components/ui'
import { deleteSession } from '../db/actions'
import { longDate, weekdayDate, yearOf } from '../domain/dates'
import { bySessionOrder } from '../domain/reading'
import type { Session } from '../domain/schema'
import { useLibrary } from '../state/library'

export function LogPage() {
  const { facts, chronicle, year } = useLibrary()
  return (
    <>
      <PageHeader title="Registrar lectura" lead="Decí hasta qué página llegaste. Lo demás es opcional." />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,26rem)_1fr]">
        <Panel>{facts.books.length ? <SessionForm /> : <Empty title="Primero, un libro" action={<Link to="/biblioteca?nuevo" className="inline-flex min-h-11 items-center rounded bg-gold px-4 text-sm font-semibold text-ink">Agregar un libro</Link>}>Agregá el que estás leyendo y volvé a registrar.</Empty>}</Panel>
        <Panel title={`Sesiones de ${year}`}><SessionList sessions={chronicle.sessions} /></Panel>
      </div>
    </>
  )
}

export function SessionList({ sessions, hideBook }: { sessions: Session[]; hideBook?: boolean }) {
  const { infos, today } = useLibrary()
  const { confirm, attempt } = useFeedback()
  const [editing, setEditing] = useState<Session>()
  const [limit, setLimit] = useState(20)
  if (!sessions.length) return <p className="font-body text-dust">Todavía no hay sesiones registradas.</p>
  const sorted = [...sessions].sort(bySessionOrder).reverse()

  const remove = async (s: Session) => {
    const ok = await confirm({ title: 'Eliminar sesión', body: `Se quitan ${plural(s.pages, 'página')} del ${longDate(s.date)}. El avance del libro, la racha y los XP se recalculan.`, confirm: 'Eliminar', danger: true })
    if (ok) await attempt(() => deleteSession(s.id), 'Sesión eliminada.')
  }
  return (
    <>
      <ul className="divide-y divide-grain">
        {sorted.slice(0, limit).map((s) => (
          <li key={s.id} className="flex items-start gap-3 py-3">
            <div className="min-w-0 flex-1">
              {!hideBook && <Link to={`/biblioteca/${s.bookId}`} className="block truncate font-body font-medium hover:text-gold">{infos.get(s.bookId)?.book.title}</Link>}
              <p className="text-sm text-dust">
                {s.date === today ? 'Hoy' : weekdayDate(s.date)}{yearOf(s.date) !== yearOf(today) && ` ${yearOf(s.date)}`}{s.startPage !== undefined && ` · págs. ${s.startPage}–${s.endPage}`}{s.minutes && ` · ${duration(s.minutes)}`}
              </p>
              {s.notes && <p className="mt-1 font-body text-sm whitespace-pre-wrap">{s.notes}</p>}
            </div>
            <span className="pt-0.5 text-sm whitespace-nowrap tabular-nums">{plural(s.pages, 'pág.', 'págs.')}</span>
            <div className="-my-2 flex">
              <IconButton label="Editar sesión" onClick={() => setEditing(s)}><Pencil size={16} /></IconButton>
              <IconButton label="Eliminar sesión" onClick={() => void remove(s)}><Trash2 size={16} /></IconButton>
            </div>
          </li>
        ))}
      </ul>
      {sorted.length > limit && <Button variant="ghost" className="mt-2 w-full" onClick={() => setLimit(limit + 30)}>Ver más ({sorted.length - limit})</Button>}
      {editing && <Modal title="Editar sesión" onClose={() => setEditing(undefined)}><SessionForm session={editing} onDone={() => setEditing(undefined)} /></Modal>}
    </>
  )
}
