import { REGIONS } from './regions'

export type Point = [number, number]

/** Parte el camino del mapa en lo recorrido y lo que falta. Dentro de un tramo se avanza libro a libro. */
export function splitPath(legs: Record<string, Point[]>, books: number) {
  const done: Point[] = []
  const rest: Point[] = []
  let prev = 0
  for (const r of REGIONS) {
    const pts = legs[r.key]!
    const share = Math.max(0, Math.min(1, (books - prev) / (r.books - prev)))
    prev = r.books
    if (!done.length) done.push(pts[0]!)
    if (share === 1) {
      done.push(...pts.slice(1))
      continue
    }
    const lengths = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i]![0], p[1] - pts[i]![1]))
    let left = share * lengths.reduce((a, b) => a + b, 0)
    lengths.forEach((len, i) => {
      const [a, b] = [pts[i]!, pts[i + 1]!]
      if (!rest.length && left > 0 && left >= len) {
        done.push(b)
        left -= len
        return
      }
      if (left > 0) done.push([a[0] + ((b[0] - a[0]) * left) / len, a[1] + ((b[1] - a[1]) * left) / len])
      left = 0
      rest.push(b)
    })
  }
  const here = done.at(-1)!
  return { done, rest: [here, ...rest], here }
}
