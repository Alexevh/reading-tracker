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
    const s = hubSummary(f, '2027-01-03', defaultGoal(2027))
    expect(s.recentEvents?.map((e) => [e.id, e.date, e.category, e.description])).toEqual([
      ['sesion-a', '2027-01-02', 'lectura', 'Lectura de «Fundación», 20 páginas'],
      ['sesion-b', '2027-01-03', 'lectura', 'Lectura de «Fundación», 1 página'],
      ['libro-r1', '2027-01-03', 'libro', 'Libro terminado: «Fundación»'],
    ])
    expect(s.goals?.map((g) => [g.id, g.current])).toEqual([['libros-2027', 1], ['paginas-2027', 21]])
    expect(s.xp).toBeGreaterThan(0)
    expect(JSON.stringify(s)).not.toContain('privado')
  })

  it('funciona antes del primer año y sin registros', () => {
    expect(hubSummary(facts({ books: [], readings: [] }), '2026-12-29', defaultGoal(2027))).toMatchObject({ level: 1, xp: 0, recentEvents: [] })
  })
})
