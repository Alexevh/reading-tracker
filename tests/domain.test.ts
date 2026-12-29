import { describe, expect, it } from 'vitest'
import { availableYears, buildEngine, buildYear } from '../src/domain/engine'
import { LEVELS, avatarStage, levelFor } from '../src/domain/levels'
import { evaluateMissions } from '../src/domain/missions'
import { checkSession, findDuplicate, progressOf, reconcileReading, trace } from '../src/domain/reading'
import { computeStreak, pagesByDay } from '../src/domain/streak'
import { computeXp, dailyXp, diffLedger } from '../src/domain/xp'
import type { Facts } from '../src/domain/schema'
import { book, facts, reading, run, session } from './helpers'

const total = (f: Facts, today: string, kind?: string) => computeXp(f, today).filter((t) => !kind || t.kind === kind).reduce((a, t) => a + t.amount, 0)
const streak = (s: ReturnType<typeof run>, today: string) => computeStreak(pagesByDay(s), today)

describe('páginas', () => {
  it('calcula 120 → 145 como 25', () => {
    expect(checkSession({ date: '2027-01-02', startPage: 120, endPage: 145 }, '2027-01-02', 300)).toEqual({ pages: 25 })
  })
  it('acepta el registro rápido y rechaza lo imposible', () => {
    const t = '2027-01-02'
    expect(checkSession({ date: t, pages: 7 }, t)).toEqual({ pages: 7 })
    for (const bad of [
      { date: t }, { date: t, pages: 0 }, { date: t, pages: 2.5 }, { date: '2027-01-03', pages: 5 },
      { date: t, startPage: 50, endPage: 40 }, { date: t, startPage: 50 }, { date: t, startPage: 290, endPage: 301 },
      { date: t, pages: 5, minutes: 0 },
    ]) expect(checkSession(bad, t, 300)).toHaveProperty('error')
    expect(checkSession({ date: t, pages: 20 }, t, 300, 290)).toHaveProperty('error')
  })
  it('mezcla rangos y registros rápidos en orden de fecha', () => {
    const s = [session('2027-01-03', 10), session('2027-01-01', 50, { startPage: 0, endPage: 50 })]
    expect(trace(0, s, 300).page).toBe(60)
    expect(progressOf(book(), reading(), s)).toEqual({ page: 60, total: 300, remaining: 240, percent: 20 })
    expect(progressOf(book({ totalPages: undefined }), reading(), s)).toEqual({ page: 60 })
  })
  it('detecta una sesión repetida', () => {
    const a = session('2027-01-01', 25, { startPage: 0, endPage: 25 })
    expect(findDuplicate({ ...a, id: 'x' }, [a])).toBe(a)
    expect(findDuplicate({ ...a, id: 'x', startPage: 25, endPage: 50 }, [a])).toBeUndefined()
    expect(findDuplicate(a, [a])).toBeUndefined()
  })
})

describe('XP diario', () => {
  it('usa el mayor tramo, sin acumular', () => {
    expect([0, 4, 5, 9, 10, 20, 29, 30, 49, 50, 400].map(dailyXp)).toEqual([0, 0, 10, 10, 15, 25, 25, 35, 35, 50, 50])
  })
  it('suma las sesiones del día y paga una sola vez', () => {
    const f = facts({ sessions: [session('2027-01-01', 3), session('2027-01-01', 27)] })
    const daily = computeXp(f, '2027-01-01').filter((t) => t.kind === 'daily')
    expect(daily).toHaveLength(1)
    expect(daily[0]!.amount).toBe(35)
  })
  it('conciliar dos veces no cambia nada; editar corrige el mismo movimiento', () => {
    const s = session('2027-01-01', 30)
    const first = diffLedger([], computeXp(facts({ sessions: [s] }), '2027-01-01'), 'T1')
    expect(diffLedger(first.put, computeXp(facts({ sessions: [s] }), '2027-01-01'), 'T2')).toEqual({ put: [], remove: [] })
    const edited = diffLedger(first.put, computeXp(facts({ sessions: [{ ...s, pages: 6 }] }), '2027-01-01'), 'T2')
    expect(edited.put.find((t) => t.kind === 'daily')).toMatchObject({ amount: 10, createdAt: 'T1', updatedAt: 'T2' })
    expect(diffLedger(first.put, [], 'T3').remove).toHaveLength(first.put.length)
  })
})

describe('racha', () => {
  it('cuenta días seguidos y no penaliza el día en curso', () => {
    expect(streak(run('2027-01-04', 5), '2027-01-08').current).toBe(5)
    expect(streak(run('2027-01-04', 5), '2027-01-09').current).toBe(5)
  })
  it('menos de cinco páginas no cuenta', () => {
    expect(streak(run('2027-01-04', 3, 4), '2027-01-06').current).toBe(0)
  })
  it('la protección cubre un día por semana, sin contarlo', () => {
    // Lunes y martes leídos, miércoles no, jueves leído.
    const s = [...run('2027-01-04', 2), ...run('2027-01-07', 1)]
    const r = streak(s, '2027-01-07')
    expect(r.current).toBe(3)
    expect(r.days.get('2027-01-06')).toBe('protected')
    expect(r.shieldAvailable).toBe(false)
    expect(total(facts({ sessions: s }), '2027-01-07', 'daily')).toBe(30)
  })
  it('un segundo día perdido en la semana corta la racha', () => {
    const r = streak([...run('2027-01-04', 2), ...run('2027-01-08', 1)], '2027-01-08')
    expect(r.current).toBe(1)
    expect(r.best).toBe(2)
    expect(r.days.get('2027-01-06')).toBe('missed')
  })
  it('se corta tras muchos días sin abrir la app', () => {
    const r = streak(run('2027-01-04', 10), '2027-03-01')
    expect([r.current, r.best]).toEqual([0, 10])
  })
  it('cruza el fin de año', () => {
    expect(streak(run('2027-12-28', 8), '2028-01-04').current).toBe(8)
  })
  it('premia cada siete días', () => {
    expect(total(facts({ sessions: run('2027-01-04', 6) }), '2027-01-09', 'streak')).toBe(0)
    expect(total(facts({ sessions: run('2027-01-04', 7) }), '2027-01-10', 'streak')).toBe(100)
    expect(total(facts({ sessions: run('2027-01-04', 14) }), '2027-01-17', 'streak')).toBe(200)
  })
})

describe('niveles', () => {
  it('respeta los umbrales exactos', () => {
    expect(levelFor(0).current.level).toBe(1)
    for (const l of LEVELS.slice(1)) {
      expect(levelFor(l.xp - 1).current.level).toBe(l.level - 1)
      expect(levelFor(l.xp).current.level).toBe(l.level)
    }
    expect(levelFor(99_999)).toMatchObject({ percent: 100, missing: 0 })
  })
  it('el avatar recorre cinco etapas', () => {
    expect(LEVELS.map((l) => avatarStage(l.level))).toEqual([1, 1, 2, 2, 3, 4, 4, 5, 5, 5])
  })
  it('un año de hábito mínimo dura casi todo el año', () => {
    const s = run('2027-01-01', 365, 8)
    const y = (day: string) => {
      const f = facts({ books: [book({ totalPages: undefined })], sessions: s.filter((x) => x.date <= day) })
      return buildYear(f, buildEngine(f, day), 2027).level.current.level
    }
    expect(y('2027-01-07')).toBe(1)
    expect(y('2027-06-30')).toBeLessThanOrEqual(6)
    expect(y('2027-12-31')).toBeGreaterThanOrEqual(7)
  })
})

describe('final de un libro', () => {
  const s1 = session('2027-02-01', 290, { startPage: 0, endPage: 290 })
  const s2 = session('2027-02-05', 10, { startPage: 290, endPage: 300 })
  it('termina al llegar al final y se reabre si se corrige', () => {
    const done = reconcileReading(reading(), book(), [s1, s2])
    expect(done).toMatchObject({ finishedOn: '2027-02-05', finishMode: 'auto' })
    expect(reconcileReading(done, book(), [s1]).finishedOn).toBeUndefined()
  })
  it('no toca un final marcado a mano', () => {
    const r = reading({ finishedOn: '2027-02-03', finishMode: 'manual' })
    expect(reconcileReading(r, book(), [])).toBe(r)
  })
  it('paga 100, más 50 si estaba pendiente, y nada si no hubo sesiones', () => {
    const f = (r: object, sessions = [s1, s2]) => facts({ readings: [reading({ finishedOn: '2027-02-05', ...r })], sessions })
    expect(total(f({}), '2027-02-05', 'finish')).toBe(100)
    expect(total(f({}), '2027-02-05', 'backlog')).toBe(0)
    expect(total(f({ fromBacklog: true }), '2027-02-05', 'backlog')).toBe(50)
    expect(total(f({}, []), '2027-02-05')).toBe(0)
  })
})

describe('misiones', () => {
  it('se cumplen el día exacto y pagan una vez por período', () => {
    const f = facts({ sessions: run('2027-01-04', 6, 25) })
    const ids = computeXp(f, '2027-01-09').filter((t) => t.id.includes('w-')).map((t) => `${t.id}@${t.date}`)
    expect(ids.sort()).toEqual(['mission:w-days:2027-01-04@2027-01-08', 'mission:w-pages:2027-01-04@2027-01-07', 'mission:w-run:2027-01-04@2027-01-06'])
  })
  it('apagar una misión no borra lo ganado antes', () => {
    const f = facts({ sessions: run('2027-01-04', 3), missions: [{ id: 'd-pages', updatedAt: '2027-01-05T00:00:00.000Z', changes: [{ from: '2027-01-05', enabled: false }] }] })
    expect(computeXp(f, '2027-01-06').filter((t) => t.id.startsWith('mission:d-pages')).map((t) => t.date)).toEqual(['2027-01-04'])
  })
  it('explorar género exige uno distinto del primero', () => {
    const books = [book(), book({ id: 'b2', genre: 'Historia' })]
    const one = [session('2027-01-04', 5)]
    const done = (sessions: typeof one) => evaluateMissions(facts({ books, sessions })).some((m) => m.mission.id === 'm-genre' && m.completedOn)
    expect(done(one)).toBe(false)
    expect(done([...one, session('2027-01-05', 5, { bookId: 'b2' })])).toBe(true)
  })
  it('el libro que esperaba pide más de sesenta días de espera', () => {
    const done = (acquiredOn: string) =>
      evaluateMissions(facts({ books: [book({ acquiredOn })], readings: [reading({ fromBacklog: true })], sessions: [session('2027-01-04', 30)] }))
        .some((m) => m.mission.id === 'm-backlog' && m.completedOn)
    expect(done('2026-06-01')).toBe(true)
    expect(done('2026-12-20')).toBe(false)
  })
})

describe('años separados', () => {
  const sessions = [...run('2027-12-22', 10, 10), ...run('2028-01-01', 3, 10)]
  const f = facts({ books: [book({ totalPages: undefined })], sessions })
  const engine = buildEngine(f, '2028-01-03')
  it('cada año tiene su XP, páginas y nivel; la racha continúa', () => {
    const [a, b] = [buildYear(f, engine, 2027), buildYear(f, engine, 2028)]
    expect([a.pages, b.pages]).toEqual([100, 30])
    expect(a.xp + b.xp).toBe(total(f, '2028-01-03'))
    expect(b.xp).toBeLessThan(a.xp)
    expect(engine.streak.current).toBe(13)
    expect(availableYears(f, '2028-01-03', 2027)).toEqual([2028, 2027])
  })
  it('un libro cuenta en el año en que se terminó, y releerlo cuenta en el suyo', () => {
    const g = facts({
      readings: [reading({ finishedOn: '2027-05-01' }), reading({ id: 'r2', startedOn: '2028-01-01', finishedOn: '2028-02-01' })],
      sessions: [session('2027-05-01', 300), session('2028-02-01', 300, { readingId: 'r2' })],
    })
    const e = buildEngine(g, '2028-02-01')
    expect([2027, 2028].map((y) => buildYear(g, e, y).finished.length)).toEqual([1, 1])
  })
  it('antes de 2027 ofrece 2027', () => expect(availableYears(facts(), '2026-12-29', 2027)).toEqual([2027]))
  it('los atributos quedan entre 0 y 100 y no crecen todos con una sola actividad', () => {
    const binge = facts({ books: [book({ totalPages: undefined })], sessions: [session('2027-03-01', 3000)] })
    const a = buildYear(binge, buildEngine(binge, '2027-03-01'), 2027).attributes
    expect(a.wisdom).toBeGreaterThan(50)
    expect(Math.max(a.discipline, a.erudition, a.constancy, a.exploration)).toBeLessThan(20)
  })
  it('el cumplimiento no cuenta hoy como perdido', () => {
    const h = facts({ sessions: run('2027-01-04', 2) })
    const y = buildYear(h, buildEngine(h, '2027-01-06'), 2027)
    expect([y.compliance, y.missedDays, y.elapsedDays]).toEqual([100, 0, 3])
  })
})
