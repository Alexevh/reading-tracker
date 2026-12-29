import { describe, expect, it } from 'vitest'
import isla from '../src/assets/mapa/isla.json'
import { splitPath, type Point } from '../src/domain/path'
import { REGIONS } from '../src/domain/regions'

const legs = isla.legs as unknown as Record<string, Point[]>
const near = (a: Point, b: Point) => expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeLessThan(0.01)

describe('camino del mapa', () => {
  it('sin libros, el viajero está en el campamento', () => {
    const p = splitPath(legs, 0)
    expect(p.done).toHaveLength(1)
    near(p.here, legs.forest![0]!)
  })
  it('al desbloquear cada región está justo en ella', () => {
    for (const r of REGIONS) near(splitPath(legs, r.books).here, legs[r.key]!.at(-1)!)
    near(splitPath(legs, 35).here, legs.realm!.at(-1)!)
  })
  it('cada libro lo hace avanzar', () => {
    const walked = Array.from({ length: 21 }, (_, n) => {
      const { done } = splitPath(legs, n)
      return done.slice(1).reduce((t, p, i) => t + Math.hypot(p[0] - done[i]![0], p[1] - done[i]![1]), 0)
    })
    for (let i = 1; i < walked.length; i++) expect(walked[i]).toBeGreaterThan(walked[i - 1]!)
  })
})
