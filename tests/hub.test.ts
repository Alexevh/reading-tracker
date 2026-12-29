import { describe, expect, it } from 'vitest'
import { defaultGoal } from '../src/db/db'
import { hubSummary } from '../src/hub/summary'
import { book, facts, reading, session } from './helpers'

describe('resumen para Personal Hub', () => {
  it('publica sesiones y libros terminados, sin notas', () => {
    const f = facts({
      books: [book({ title: 'Fundación', comments: 'privado' })],
      readings: [reading({ finishedOn: '2027-01-03' })],
      sessions: [session('2027-01-02', 20, { id: 'a', notes: 'privado', createdAt: '2027-01-02T12:00:00.000Z' }), session('2027-01-03', 1, { id: 'b', createdAt: '2027-01-03T12:00:00.000Z' })],
    })
    const s = hubSummary(f, '2027-01-03', defaultGoal)
    expect(s.recentEvents?.map((e) => [e.id, e.date, e.category, e.description])).toEqual([
      ['sesion-a', '2027-01-02', 'lectura', 'Lectura de «Fundación», 20 páginas'],
      ['sesion-b', '2027-01-03', 'lectura', 'Lectura de «Fundación», 1 página'],
      ['libro-r1', '2027-01-03', 'libro', 'Libro terminado: «Fundación»'],
      ['registro-2027-01-01', '2027-01-01', 'biblioteca', '1 libro agregado a la biblioteca'],
    ])
    expect(s.goals?.map((g) => [g.id, g.current])).toEqual([['libros-2027', 1], ['paginas-2027', 21]])
    expect(s.xp).toBeGreaterThan(0)
    expect(JSON.stringify(s)).not.toContain('privado')
  })

  it('cargar libros leídos hace meses cuenta como actividad del día en que se cargan', () => {
    const now = '2026-12-29T15:00:00.000Z'
    const ids = ['x', 'y', 'z']
    const f = facts({
      books: ids.map((id) => book({ id, status: 'finished', createdAt: now })),
      readings: ids.map((id) => reading({ id: `r-${id}`, bookId: id, finishedOn: '2026-02-28', createdAt: now })),
      sessions: [],
    })
    const events = hubSummary(f, '2026-12-29', defaultGoal).recentEvents ?? []
    expect(events.filter((e) => e.date === '2026-12-29')).toEqual([{ id: 'registro-2026-12-29', date: '2026-12-29', category: 'biblioteca', description: '3 libros agregados a la biblioteca' }])
    expect(events.filter((e) => e.category === 'libro').map((e) => e.date)).toEqual(['2026-02-28', '2026-02-28', '2026-02-28'])
    const late = hubSummary(facts({ books: [], readings: [], sessions: [session('2026-12-01', 9, { createdAt: now })] }), '2026-12-29', defaultGoal).recentEvents
    expect(late?.at(-1)).toMatchObject({ date: '2026-12-29', description: 'Lecturas anteriores registradas' })
  })

  it('avisa el día en que se cumplen las dos metas del año, también al año siguiente', () => {
    const f = facts({
      books: [book({ title: 'Fundación' })],
      readings: [reading({ finishedOn: '2027-02-01' })],
      sessions: [session('2027-01-02', 20, { id: 'a' }), session('2027-03-05', 15, { id: 'b' })],
    })
    const marks = (pages: number, today: string) =>
      hubSummary(f, today, (year) => ({ ...defaultGoal(year), books: 1, pages })).recentEvents?.filter((e) => e.category === 'hito').map((e) => [e.id, e.date])
    expect(marks(30, '2027-03-05')).toEqual([['metas-2027', '2027-03-05']])
    expect(marks(10, '2028-01-10')).toEqual([['metas-2027', '2027-02-01']])
    expect(marks(36, '2027-03-05')).toEqual([])
  })

  it('funciona antes del primer año y sin registros', () => {
    expect(hubSummary(facts({ books: [], readings: [] }), '2026-12-29', defaultGoal)).toMatchObject({ level: 1, xp: 0, recentEvents: [] })
  })
})
