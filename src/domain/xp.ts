import { yearOf } from './dates'
import { evaluateMissions, isEnabledOn } from './missions'
import type { Facts, XpKind, XpTransaction } from './schema'
import { computeStreak, pagesByDay } from './streak'

export const DAILY_TIERS = [
  { pages: 50, xp: 50 },
  { pages: 30, xp: 35 },
  { pages: 20, xp: 25 },
  { pages: 10, xp: 15 },
  { pages: 5, xp: 10 },
]
export const XP_FINISH = 100
export const XP_BACKLOG = 50
export const XP_STREAK = 100
export const STREAK_STEP = 7

/** XP del día según el mayor tramo alcanzado. No acumulativo. */
export const dailyXp = (pages: number) => DAILY_TIERS.find((t) => pages >= t.pages)?.xp ?? 0
export const nextTier = (pages: number) => [...DAILY_TIERS].reverse().find((t) => t.pages > pages)

export type XpDraft = Omit<XpTransaction, 'createdAt' | 'updatedAt'>

/**
 * Reconstruye el libro de XP completo desde los registros. El id identifica el motivo del premio,
 * así que un mismo motivo no puede pagar dos veces por más que se edite o reimporte.
 */
export function computeXp(facts: Facts, today: string): XpDraft[] {
  const out: XpDraft[] = []
  const push = (id: string, date: string, kind: XpKind, amount: number, description: string) =>
    out.push({ id, year: yearOf(date), date, kind, amount, description })

  const byDay = pagesByDay(facts.sessions)
  for (const [day, pages] of byDay) {
    const xp = dailyXp(pages)
    if (xp) push(`daily:${day}`, day, 'daily', xp, `${pages} páginas en el día`)
  }

  for (const [day, run] of computeStreak(byDay, today).runs)
    if (run % STREAK_STEP === 0) push(`streak:${day}`, day, 'streak', XP_STREAK, `Racha de ${run} días`)

  const books = new Map(facts.books.map((b) => [b.id, b]))
  const tracked = new Set(facts.sessions.map((s) => s.readingId))
  for (const r of facts.readings) {
    // Cargar un libro ya leído suma a la colección, pero no da puntos: hace falta haberlo leído acá.
    if (!r.finishedOn || !tracked.has(r.id)) continue
    const title = books.get(r.bookId)?.title ?? 'Libro'
    push(`finish:${r.id}`, r.finishedOn, 'finish', XP_FINISH, `Terminaste «${title}»`)
    if (r.fromBacklog) push(`backlog:${r.id}`, r.finishedOn, 'backlog', XP_BACKLOG, `«${title}» estaba pendiente en tu biblioteca`)
  }

  const prefs = new Map(facts.missions.map((m) => [m.id, m]))
  for (const { mission, period, completedOn } of evaluateMissions(facts))
    if (completedOn && isEnabledOn(prefs.get(mission.id), completedOn))
      push(`mission:${mission.id}:${period}`, completedOn, 'mission', mission.xp, `Misión: ${mission.title}`)

  return out.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
}

/** Compara el libro guardado con el recalculado y devuelve solo lo que cambia, conservando la fecha de alta. */
export function diffLedger(stored: XpTransaction[], drafts: XpDraft[], now: string) {
  const old = new Map(stored.map((t) => [t.id, t]))
  const put: XpTransaction[] = []
  for (const d of drafts) {
    const prev = old.get(d.id)
    old.delete(d.id)
    if (!prev) put.push({ ...d, createdAt: now, updatedAt: now })
    else if (prev.amount !== d.amount || prev.date !== d.date || prev.description !== d.description)
      put.push({ ...d, createdAt: prev.createdAt, updatedAt: now })
  }
  return { put, remove: [...old.keys()] }
}
