import { addDays, eachDay, weekOf } from './dates'
import type { Session } from './schema'

/** Mínimo diario para que un día cuente. Fijo, para que cambiar metas no altere la racha pasada. */
export const MIN_PAGES = 5

export type DayState = 'read' | 'protected' | 'missed' | 'pending'

export interface StreakResult {
  current: number
  best: number
  /** Racha alcanzada en cada día leído. */
  runs: Map<string, number>
  days: Map<string, DayState>
  /** La protección de la semana en curso sigue disponible. */
  shieldAvailable: boolean
}

export function pagesByDay(sessions: Session[]): Map<string, number> {
  const map = new Map<string, number>()
  for (const s of sessions) map.set(s.date, (map.get(s.date) ?? 0) + s.pages)
  return map
}

/**
 * Se calcula desde los registros, así da igual cuántos días pasaron sin abrir la app.
 * Cada semana (lunes a domingo) cubre un día perdido: mantiene la racha, pero no la suma.
 */
export function computeStreak(byDay: Map<string, number>, today: string): StreakResult {
  const runs = new Map<string, number>()
  const days = new Map<string, DayState>()
  const usedShields = new Set<string>()
  const first = [...byDay.keys()].sort()[0]
  let run = 0
  let best = 0
  if (first) {
    for (const day of eachDay(first, today)) {
      if ((byDay.get(day) ?? 0) >= MIN_PAGES) {
        run++
        best = Math.max(best, run)
        runs.set(day, run)
        days.set(day, 'read')
      } else if (day === today) {
        days.set(day, 'pending')
      } else if (run > 0 && !usedShields.has(weekOf(day))) {
        usedShields.add(weekOf(day))
        days.set(day, 'protected')
      } else {
        run = 0
        days.set(day, 'missed')
      }
    }
    // Una protección al final de una racha que igual se cortó no salvó nada: se muestra como día perdido.
    let day = today
    let broken = false
    while (day >= first) {
      const state = days.get(day)
      if (state === 'missed') broken = true
      else if (state === 'read') broken = false
      else if (state === 'protected' && broken) days.set(day, 'missed')
      day = addDays(day, -1)
    }
  }
  return { current: run, best, runs, days, shieldAvailable: !usedShields.has(weekOf(today)) }
}
