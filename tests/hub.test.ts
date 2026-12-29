import { describe, expect, it } from 'vitest'
import { defaultGoal } from '../src/db/db'
import { hubSummary } from '../src/hub/summary'
import { book, facts, reading, session } from './helpers'

describe('resumen para Personal Hub', () => {
  it('publica sesiones y libros terminados, sin notas', () => {
    const f = facts({
      books: [book({ title: 'Fundación', comments: 'privado' })],
      readings: [reading({ finishedOn: '2027-01-03' })],
      sessions: [session('2027-01-02', 20, { id: 'a', notes: 'privado' }), session('2027-01-03', 1, { id: 'b' })],
    })
    const s = hubSummary(f, '2027-01-03', defaultGoal)
    expect(s.recentEvents?.map((e) => [e.id, e.date, e.category, e.description])).toEqual([
      ['sesion-a', '2027-01-02', 'lectura', 'Lectura de «Fundación», 20 páginas'],
      ['sesion-b', '2027-01-03', 'lectura', 'Lectura de «Fundación», 1 página'],
      ['libro-r1', '2027-01-03', 'libro', 'Libro terminado: «Fundación»'],
    ])
    expect(s.goals?.map((g) => [g.id, g.current])).toEqual([['libros-2027', 1], ['paginas-2027', 21]])
    expect(s.xp).toBeGreaterThan(0)
    expect(JSON.stringify(s)).not.toContain('privado')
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
