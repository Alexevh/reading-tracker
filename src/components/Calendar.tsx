import { ChevronLeft, ChevronRight, Flame, Shield } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { daysInMonth, longDate, monthName, monthOf, yearOf } from '../domain/dates'
import { useLibrary } from '../state/library'
import { cx, IconButton, plural } from './ui'

const LABEL = { read: 'mínimo alcanzado', protected: 'día protegido', missed: 'sin lectura suficiente', pending: 'todavía a tiempo' } as const

export function Calendar() {
  const { year, today, engine, chronicle } = useLibrary()
  const [offset, setOffset] = useState<{ year: number; month: number }>()
  const initial = yearOf(today) === year ? Number(today.slice(5, 7)) : yearOf(today) > year ? 12 : 1
  const m = offset?.year === year ? offset.month : initial
  const month = `${year}-${String(m).padStart(2, '0')}`
  const stats = chronicle.months[m - 1]!
  const lead = (new Date(year, m - 1, 1).getDay() + 6) % 7
  const go = (n: number) => setOffset({ year, month: m + n })
  const isNow = monthOf(today) === month
  const open = isNow && engine.streak.days.get(today) === 'pending' ? 1 : 0
  const closed = Math.max(0, stats.elapsed - open)
  const missed = Math.max(0, closed - stats.readDays)

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <IconButton label="Mes anterior" disabled={m === 1} onClick={() => go(-1)} className="disabled:opacity-30"><ChevronLeft size={20} /></IconButton>
        <h3 className="font-semibold" aria-live="polite">{monthName(month)} {year}</h3>
        <IconButton label="Mes siguiente" disabled={m === 12} onClick={() => go(1)} className="disabled:opacity-30"><ChevronRight size={20} /></IconButton>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs text-dust" aria-hidden>{['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => <span key={d} className="py-1">{d}</span>)}</div>
      <ol className="grid grid-cols-7 gap-1">
        {Array.from({ length: daysInMonth(month) }, (_, i) => {
          const day = `${month}-${String(i + 1).padStart(2, '0')}`
          const state = engine.streak.days.get(day)
          const pages = chronicle.byDay.get(day) ?? 0
          return (
            <li key={day} style={i === 0 ? { gridColumnStart: lead + 1 } : undefined}
              title={`${longDate(day)}: ${pages ? plural(pages, 'página') : 'sin lectura'}${state ? `, ${LABEL[state]}` : ''}`}
              className={cx('relative grid aspect-square place-items-center rounded-sm text-sm tabular-nums',
                state === 'read' ? 'bg-[#5c7345] font-semibold text-white' : state === 'protected' ? 'border border-gold text-gold' : state === 'missed' ? 'bg-[#1a130d] text-[#a08c6c]' : 'text-dust',
                day === today && 'ring-2 ring-gold')}>
              <span className="sr-only">{longDate(day)}: {pages} páginas{state ? `, ${LABEL[state]}` : ''}</span>
              <span aria-hidden>{i + 1}</span>
              {state === 'protected' && <Shield size={10} className="absolute right-0.5 bottom-0.5" aria-hidden />}
              {state === 'read' && <Flame size={10} className="absolute right-0.5 bottom-0.5 text-[#ffd98a]" aria-hidden />}
            </li>
          )
        })}
      </ol>
      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        {[
          ['Días leídos', String(stats.readDays)], ['Días sin lectura', String(missed)],
          ['Cumplimiento', closed ? `${Math.min(100, Math.round((stats.readDays / closed) * 100))} %` : '—'],
          ['Promedio diario', stats.elapsed ? `${(stats.pages / stats.elapsed).toLocaleString('es-UY', { maximumFractionDigits: 1 })} págs.` : '—'],
        ].map(([k, v]) => <div key={k} className="flex justify-between border-b border-grain pb-1"><dt className="text-dust">{k}</dt><dd className="tabular-nums">{v}</dd></div>)}
      </dl>
      <p className="mt-3 text-xs text-dust">
        <Shield size={12} className="mr-1 inline text-gold" />
        {engine.streak.shieldAvailable ? 'Esta semana todavía podés faltar un día sin perder la racha.' : 'La protección de esta semana ya se usó. Vuelve el lunes.'} <Link to="/registrar" className="underline hover:text-parchment">Registrar un día olvidado</Link>
      </p>
    </div>
  )
}
