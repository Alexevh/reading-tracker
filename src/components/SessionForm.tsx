import { ChevronDown, Minus, Plus } from 'lucide-react'
import { useId, useMemo, useRef, useState, type FormEvent } from 'react'
import { DuplicateSessionError, deleteSession, saveSession } from '../db/actions'
import { newId } from '../db/db'
import { checkSession, trace } from '../domain/reading'
import type { Session } from '../domain/schema'
import { useLibrary, type BookInfo } from '../state/library'
import { useCelebrate } from './Rewards'
import { Button, Field, IconButton, messageOf, optionalInt, Tabs, useFeedback } from './ui'

/** La página en la que quedó el libro, sin contar la sesión que se está editando. */
function pageBefore(info: BookInfo | undefined, editing?: Session): number {
  if (!info) return 0
  const reading = editing && editing.bookId === info.book.id ? info.readings.find((r) => r.id === editing.readingId) : info.reading
  if (!reading || (!editing && reading.finishedOn)) return 0
  return trace(reading.initialPage, info.sessions.filter((s) => s.readingId === reading.id && s.id !== editing?.id), info.book.totalPages).page
}

/**
 * Registro de lectura. En el caso común alcanza con un número: el libro, la fecha
 * y la página inicial ya vienen puestos.
 */
export function SessionForm({ bookId: fixedBook, session, compact, onDone }: { bookId?: string; session?: Session; compact?: boolean; onDone?: () => void }) {
  const lib = useLibrary()
  const celebrate = useCelebrate()
  const { confirm, toast, attempt } = useFeedback()
  const groupId = useId()
  const idRef = useRef(session?.id ?? newId())
  const busy = useRef(false)

  const groups = useMemo(() => {
    const all = [...lib.infos.values()].sort((a, b) => a.book.title.localeCompare(b.book.title, 'es'))
    const of = (...st: string[]) => all.filter((i) => st.includes(i.book.status))
    return [
      { label: 'Leyendo', items: of('reading') }, { label: 'En pausa', items: of('paused') }, { label: 'Pendientes', items: of('pending') },
      { label: 'Abandonados', items: of('abandoned') }, { label: 'Terminados (volver a leer)', items: of('finished') },
    ].filter((g) => g.items.length)
  }, [lib.infos])

  const [bookId, setBookId] = useState(session?.bookId ?? fixedBook ?? lib.mainBook?.book.id ?? groups[0]?.items[0]?.book.id ?? '')
  const info = lib.infos.get(bookId)
  const from = pageBefore(info, session)
  const [mode, setMode] = useState<'range' | 'quick'>(session && session.startPage === undefined ? 'quick' : 'range')
  const [date, setDate] = useState(session?.date ?? lib.today)
  // Vacío = seguir desde la última página conocida.
  const [start, setStart] = useState(session?.startPage?.toString() ?? '')
  const [end, setEnd] = useState(session?.endPage?.toString() ?? '')
  const [pages, setPages] = useState(session?.startPage === undefined ? (session?.pages.toString() ?? '') : '')
  const [minutes, setMinutes] = useState(session?.minutes?.toString() ?? '')
  const [notes, setNotes] = useState(session?.notes ?? '')
  const [quote, setQuote] = useState('')
  const [quotePage, setQuotePage] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const input = {
    date, minutes: optionalInt(minutes),
    ...(mode === 'range' ? { startPage: optionalInt(start) ?? from, endPage: optionalInt(end) } : { pages: optionalInt(pages) }),
  }
  const preview = mode === 'range' && end !== '' ? checkSession(input, lib.today, info?.book.totalPages, from) : undefined
  const count = preview && 'pages' in preview ? preview.pages : undefined

  const reset = () => {
    idRef.current = newId()
    setStart(''); setEnd(''); setPages(''); setMinutes(''); setNotes(''); setQuote(''); setQuotePage(''); setError(''); setDate(lib.today)
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy.current) return
    const check = checkSession(input, lib.today, info?.book.totalPages, from)
    if (!info) return setError('Elegí un libro.')
    if ('error' in check) return setError(check.error)
    busy.current = true
    setSaving(true)
    setError('')
    const id = idRef.current
    const draft = { ...input, id, bookId, notes, quotes: [{ text: quote, page: optionalInt(quotePage) }] }
    try {
      let rewards
      try {
        rewards = await saveSession(draft)
      } catch (err) {
        if (!(err instanceof DuplicateSessionError)) throw err
        if (!(await confirm({ title: '¿Otra sesión igual?', body: err.message, confirm: 'Sí, registrar' }))) return
        rewards = await saveSession(draft, { allowDuplicate: true })
      }
      if (session) toast('Sesión corregida. Los puntos ya están recalculados.')
      else {
        celebrate(rewards, () => void attempt(() => deleteSession(id), 'Sesión deshecha.'))
        reset()
      }
      onDone?.()
    } catch (err) {
      setError(messageOf(err))
    } finally {
      busy.current = false
      setSaving(false)
    }
  }

  const bump = (n: number) => setPages(String(Math.max(1, (optionalInt(pages) || 0) + n)))

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {(!fixedBook || session) && (
        <Field label="Libro">
          {(id) => (
            <select id={id} className="field" value={bookId} onChange={(e) => { setBookId(e.target.value); setStart(''); setEnd(''); setError('') }}>
              {groups.map((g) => <optgroup key={g.label} label={g.label}>{g.items.map((i) => <option key={i.book.id} value={i.book.id}>{i.book.title}</option>)}</optgroup>)}
            </select>
          )}
        </Field>
      )}
      <Tabs label="Forma de registro" value={mode} onChange={(m) => { setMode(m); setError('') }} options={[{ value: 'range', label: 'Hasta qué página' }, { value: 'quick', label: 'Cuántas páginas' }]} />

      {mode === 'range' ? (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Página inicial">{(id) => <input id={id} className="field text-lg" type="number" inputMode="numeric" min={0} placeholder={String(from)} value={start} onChange={(e) => setStart(e.target.value)} />}</Field>
          <Field label="Página final" hint={count ? `${count} ${count === 1 ? 'página leída' : 'páginas leídas'}` : info?.book.totalPages ? `de ${info.book.totalPages}` : undefined}>
            {(id) => <input id={id} className="field text-lg" type="number" inputMode="numeric" min={1} autoFocus={!compact && !session} value={end} onChange={(e) => setEnd(e.target.value)} />}
          </Field>
        </div>
      ) : (
        <Field label="Páginas leídas" hint={info?.book.totalPages ? `Vas por la ${from} de ${info.book.totalPages}` : undefined}>
          {(id) => (
            <div className="flex items-center gap-2">
              <IconButton label="Una menos" className="border border-grain" onClick={() => bump(-1)}><Minus size={18} /></IconButton>
              <input id={id} className="field text-center text-lg" type="number" inputMode="numeric" min={1} value={pages} onChange={(e) => setPages(e.target.value)} />
              <IconButton label="Una más" className="border border-grain" onClick={() => bump(1)}><Plus size={18} /></IconButton>
              <Button onClick={() => bump(5)}>+5</Button>
              <Button onClick={() => bump(10)}>+10</Button>
            </div>
          )}
        </Field>
      )}

      <details className="group" open={session ? true : undefined}>
        <summary className="flex min-h-11 list-none items-center gap-2 text-sm text-dust hover:text-parchment">
          <ChevronDown size={16} className="transition-transform group-open:rotate-180" />Fecha, tiempo, notas y cita
        </summary>
        <div className="mt-2 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Fecha">{(id) => <input id={id} type="date" className="field" max={lib.today} value={date} onChange={(e) => setDate(e.target.value)} />}</Field>
            <Field label="Minutos (opcional)">{(id) => <input id={id} type="number" inputMode="numeric" min={1} className="field" value={minutes} onChange={(e) => setMinutes(e.target.value)} />}</Field>
          </div>
          <Field label="Notas">{(id) => <textarea id={id} rows={2} className="field font-body" value={notes} onChange={(e) => setNotes(e.target.value)} />}</Field>
          <div className="grid grid-cols-[1fr_5.5rem] gap-3">
            <Field label={session ? 'Agregar otra cita' : 'Cita favorita'}>{(id) => <textarea id={id} rows={2} className="field font-body" value={quote} onChange={(e) => setQuote(e.target.value)} />}</Field>
            <Field label="Página">{(id) => <input id={id} type="number" inputMode="numeric" min={0} className="field" value={quotePage} onChange={(e) => setQuotePage(e.target.value)} />}</Field>
          </div>
        </div>
      </details>

      {error && <p id={groupId} role="alert" className="rounded border border-ember bg-[#3a1814] px-3 py-2 text-sm">{error}</p>}
      <Button type="submit" variant="primary" disabled={saving || !info} className="w-full text-base">{session ? 'Guardar cambios' : 'Registrar lectura'}</Button>
    </form>
  )
}
