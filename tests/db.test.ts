import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  deleteBook, deleteSession, saveBook, saveNote, saveSession, setStatus, toggleMission, undoFinish, type BookDraft, type SessionDraft,
} from '../src/db/actions'
import { applyImport, createBackup, csvCell, mergeData, parseBackup, readAll, restoreSnapshot, sessionsCsv, summarize, takeSnapshot, type BackupData } from '../src/db/backup'
import { db, newId } from '../src/db/db'
import { addDays, dayOf } from '../src/domain/dates'

const today = dayOf(new Date())
const draft = (p: Partial<BookDraft> = {}): BookDraft => ({
  id: newId(), title: 'El nombre del viento', author: 'P. Rothfuss', genre: 'Fantasía', totalPages: 100, status: 'pending',
  comments: '', tags: [], previousReads: 0, ...p,
})
const log = (bookId: string, p: Partial<SessionDraft> = {}): SessionDraft => ({ id: newId(), bookId, date: today, notes: '', pages: 10, ...p })
const xp = async () => (await db.xpTransactions.toArray()).reduce((a, t) => a + t.amount, 0)
const load = async (text: string): Promise<BackupData> => {
  const r = parseBackup(text)
  if (!r.ok) throw new Error(r.errors.join('\n'))
  return r.data
}

beforeEach(async () => {
  for (const t of db.tables) await t.clear()
})

describe('sesiones', () => {
  it('registrar en un libro pendiente lo empieza, suma XP y al final lo termina', async () => {
    const b = draft()
    await saveBook(b)
    const r = await saveSession(log(b.id, { pages: undefined, startPage: 0, endPage: 60 }))
    expect((await db.books.get(b.id))?.status).toBe('reading')
    expect(r.xp).toBe(await xp())
    const end = await saveSession(log(b.id, { pages: 40 }))
    expect(end.finished).toEqual([b.title])
    expect(end.regions).toEqual(['Bosque de las Historias'])
    expect((await db.books.get(b.id))?.status).toBe('finished')
    expect((await db.xpTransactions.toArray()).filter((t) => t.kind === 'backlog')).toHaveLength(1)
  })
  it('editar y borrar deshace el final, el XP y los logros', async () => {
    const b = draft()
    await saveBook(b)
    const s1 = log(b.id, { pages: 60, date: addDays(today, -1) })
    const s2 = log(b.id, { pages: 40 })
    await saveSession(s1)
    const before = await xp()
    await saveSession(s2)
    await saveSession({ ...s2, pages: 6 })
    expect((await db.books.get(b.id))?.status).toBe('reading')
    expect((await db.xpTransactions.toArray()).some((t) => t.kind === 'finish')).toBe(false)
    await deleteSession(s2.id)
    expect(await xp()).toBe(before)
    await deleteSession(s1.id)
    expect(await xp()).toBe(0)
    expect(await db.achievements.count()).toBe(0)
    expect((await db.books.get(b.id))?.status).toBe('pending')
    expect(await db.readings.count()).toBe(0)
  })
  it('un doble envío no duplica y una repetida pide confirmación', async () => {
    const b = draft()
    await saveBook(b)
    const s = log(b.id)
    await Promise.all([saveSession(s), saveSession(s)])
    expect(await db.sessions.count()).toBe(1)
    await expect(saveSession(log(b.id))).rejects.toThrow('Ya registraste')
    await saveSession(log(b.id), { allowDuplicate: true })
    expect(await db.sessions.count()).toBe(2)
  })
  it('un error no deja nada a medias', async () => {
    const b = draft()
    await saveBook(b)
    await expect(saveSession(log(b.id, { pages: 101 }))).rejects.toThrow('Quedan 100')
    expect((await db.books.get(b.id))?.status).toBe('pending')
    expect(await db.readings.count()).toBe(0)
  })
  it('una sesión olvidada completa la lectura terminada; una posterior abre una relectura', async () => {
    const b = draft()
    await saveBook(b)
    await saveSession(log(b.id, { pages: 100, date: addDays(today, -3) }))
    await saveSession(log(b.id, { pages: 5, date: addDays(today, -5) }))
    expect(await db.readings.count()).toBe(1)
    await saveSession(log(b.id, { pages: 5 }))
    expect(await db.readings.count()).toBe(2)
    expect((await db.books.get(b.id))?.status).toBe('reading')
    expect((await db.xpTransactions.toArray()).filter((t) => t.kind === 'finish')).toHaveLength(1)
  })
  it('mover la sesión a otro libro corrige ambos', async () => {
    const [a, b] = [draft(), draft({ title: 'Otro' })]
    await saveBook(a)
    await saveBook(b)
    const s = log(a.id)
    await saveSession(s)
    await saveSession({ ...s, bookId: b.id })
    expect((await db.books.get(a.id))?.status).toBe('pending')
    expect((await db.books.get(b.id))?.status).toBe('reading')
  })
})

describe('estados', () => {
  it('terminar a mano se puede deshacer, y abandonar se puede retomar', async () => {
    const b = draft()
    await saveBook(b)
    await setStatus(b.id, 'reading')
    await setStatus(b.id, 'finished')
    await undoFinish(b.id)
    expect((await db.readings.toArray())[0]!.finishedOn).toBeUndefined()
    await setStatus(b.id, 'abandoned')
    await saveSession(log(b.id))
    expect((await db.readings.toArray())[0]!.abandonedOn).toBeUndefined()
    expect((await db.books.get(b.id))?.status).toBe('reading')
  })
  it('subir el total de páginas reabre un final automático', async () => {
    const b = draft()
    await saveBook(b)
    await saveSession(log(b.id, { pages: 100 }))
    await saveBook({ ...b, status: 'finished', totalPages: 150 })
    expect((await db.books.get(b.id))?.status).toBe('reading')
  })
  it('un libro ya leído entra en la colección sin XP', async () => {
    await saveBook(draft({ status: 'finished' }))
    await saveBook(draft({ status: 'finished', title: 'Con fecha', finishedOn: today }))
    expect(await xp()).toBe(0)
    expect(await db.readings.count()).toBe(1)
  })
  it('un libro ya empezado arranca en su página', async () => {
    const b = draft({ status: 'reading', initialPage: 80 })
    await saveBook(b)
    const r = await saveSession(log(b.id, { pages: 20 }))
    expect(r.finished).toHaveLength(1)
  })
  it('borrar un libro quita sus sesiones y conserva las notas', async () => {
    const b = draft()
    await saveBook(b)
    await saveSession(log(b.id, { quotes: [{ text: 'Una cita', page: 3 }] }))
    await saveNote({ id: newId(), kind: 'idea', bookId: b.id, date: today, title: '', text: 'Nota' })
    await deleteBook(b.id)
    expect([await db.sessions.count(), await db.readings.count(), await xp()]).toEqual([0, 0, 0])
    expect((await db.notes.toArray())[0]!.bookId).toBeUndefined()
    expect((await db.quotes.toArray())[0]!.bookId).toBeUndefined()
  })
  it('apagar una misión cumplida hoy conserva sus puntos', async () => {
    const b = draft()
    await saveBook(b)
    await saveSession(log(b.id))
    const before = await xp()
    await toggleMission('d-pages', false)
    expect(await xp()).toBe(before)
  })
})

describe('backup', () => {
  const seed = async () => {
    const b = draft()
    await saveBook(b)
    await saveSession(log(b.id, { quotes: [{ text: 'Una cita' }] }))
    return b
  }
  it('exportar e importar devuelve lo mismo', async () => {
    await seed()
    const before = await readAll()
    const text = await createBackup()
    for (const t of db.tables) await t.clear()
    await applyImport(await load(text), 'replace')
    expect(await readAll()).toEqual(before)
  })
  it('fusionar el mismo archivo no duplica', async () => {
    await seed()
    const before = await readAll()
    const data = await load(await createBackup())
    expect(summarize(data, before)).toMatchObject({ newBooks: 0, newSessions: 0, books: 1 })
    await applyImport(data, 'merge')
    expect(await readAll()).toEqual(before)
  })
  it('reconoce el mismo libro cargado en dos lugares', async () => {
    await seed()
    const a = await readAll()
    for (const t of db.tables) await t.clear()
    const b = draft({ title: 'EL NOMBRE DEL VIENTO ' })
    await saveBook(b)
    await saveSession(log(b.id))
    await saveSession(log(b.id, { pages: 7 }))
    const m = mergeData(a, await readAll())
    expect([m.books.length, m.readings.length, m.sessions.length]).toEqual([1, 1, 2])
  })
  it('rechaza archivos inválidos sin tocar los datos', async () => {
    await seed()
    const before = await readAll()
    const good = JSON.parse(await createBackup())
    const cases: [unknown, RegExp][] = [
      [{ hola: 1 }, /no es un backup/],
      [{ ...good, schemaVersion: 99 }, /más nueva/],
      [{ ...good, data: { ...good.data, books: [] } }, /libro que no está/],
      [{ ...good, data: { ...good.data, sessions: [{ ...good.data.sessions[0], pages: -5 }] } }, /Sesión n\.º 1/],
      [{ ...good, data: { ...good.data, sessions: [{ ...good.data.sessions[0], date: '2027-02-31' }] } }, /no existe/],
    ]
    for (const [file, message] of cases) {
      const r = parseBackup(JSON.stringify(file))
      expect(r.ok).toBe(false)
      if (!r.ok) expect(r.errors.join(' ')).toMatch(message)
    }
    expect(parseBackup('{').ok).toBe(false)
    expect(await readAll()).toEqual(before)
  })
  it('restaura una copia anterior', async () => {
    const b = await seed()
    await takeSnapshot('prueba')
    const id = (await db.snapshots.toArray())[0]!.id
    await deleteBook(b.id)
    await restoreSnapshot(id)
    expect([await db.books.count(), await db.sessions.count()]).toEqual([1, 1])
  })
  it('el CSV escapa comillas y fórmulas', async () => {
    expect(csvCell('di "hola", ya')).toBe('"di ""hola"", ya"')
    expect(csvCell('=1+1')).toBe("'=1+1")
    await seed()
    expect(sessionsCsv(await db.sessions.toArray(), await db.books.toArray()).split('\r\n')).toHaveLength(2)
  })
})
