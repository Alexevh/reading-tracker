import { Star } from 'lucide-react'
import type { BookStatus } from '../domain/schema'
import { cx } from './ui'

export const STATUS: Record<BookStatus, { label: string; tone: string }> = {
  pending: { label: 'Pendiente', tone: 'border-[#6a5238] text-dust' },
  reading: { label: 'En progreso', tone: 'border-sage text-[#b3cc97]' },
  paused: { label: 'En pausa', tone: 'border-bronze text-[#dcab78]' },
  finished: { label: 'Terminado', tone: 'border-gold text-gold' },
  abandoned: { label: 'Abandonado', tone: 'border-blood text-ember' },
}
export const StatusTag = ({ status }: { status: BookStatus }) => (
  <span className={cx('inline-block rounded-sm border px-2 py-0.5 text-xs whitespace-nowrap', STATUS[status].tone)}>{STATUS[status].label}</span>
)

export function Stars({ value, onChange }: { value?: number; onChange?: (v: number | undefined) => void }) {
  if (!onChange)
    return value ? <span className="inline-flex text-gold" role="img" aria-label={`${value} de 5 estrellas`}>{[1, 2, 3, 4, 5].map((n) => <Star key={n} size={14} fill={n <= value ? 'currentColor' : 'none'} />)}</span> : null
  return (
    <div role="group" aria-label="Calificación" className="flex">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" aria-label={`${n} ${n === 1 ? 'estrella' : 'estrellas'}`} aria-pressed={value === n} onClick={() => onChange(value === n ? undefined : n)} className="grid size-10 place-items-center text-gold">
          <Star size={22} fill={value && n <= value ? 'currentColor' : 'none'} />
        </button>
      ))}
    </div>
  )
}
