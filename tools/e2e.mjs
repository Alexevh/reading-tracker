// Recorrido de punta a punta en Chrome sobre dist/. Uso: npm run build && npm run e2e [carpeta de capturas]
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const shots = process.argv[2]
if (shots) mkdirSync(shots, { recursive: true })
const server = await preview({ preview: { port: 4199, strictPort: false }, logLevel: 'error' })
const url = server.resolvedUrls.local[0]
const browser = await chromium.launch({ channel: 'chrome' })
const DESKTOP = { width: 1280, height: 900 }
const MOBILE = { width: 375, height: 800 }

async function open(viewport, now, opts = {}) {
  const context = await browser.newContext({ viewport, locale: 'es-UY', serviceWorkers: opts.sw ? 'allow' : 'block' })
  const page = await context.newPage()
  page.setDefaultTimeout(10_000)
  const problems = []
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text().slice(0, 300)))
  page.on('pageerror', (e) => problems.push(String(e)))
  page.on('request', (r) => { if (!r.url().startsWith(url) && !/^(data|blob):/.test(r.url())) problems.push(`Pedido externo: ${r.url()}`) })
  if (now) await page.clock.install({ time: new Date(now) })
  await page.goto(url)
  await page.getByRole('heading', { name: 'Dashboard' }).waitFor({ state: 'attached' })
  return { context, page, problems }
}

/** Un backup realista hasta `until`: 14 libros y lectura casi diaria. */
function seed(until, from = '2027-01-01') {
  const T = '2026-12-20T12:00:00.000Z'
  const data = [
    ['El nombre del viento', 'Patrick Rothfuss', 'Fantasía', 662], ['Rayuela', 'Julio Cortázar', 'Novela', 600], ['Sapiens', 'Yuval Noah Harari', 'Historia', 496],
    ['Ficciones', 'Jorge Luis Borges', 'Cuento', 218], ['La tregua', 'Mario Benedetti', 'Novela', 208], ['Dune', 'Frank Herbert', 'Ciencia ficción', 704],
    ['Meditaciones', 'Marco Aurelio', 'Filosofía', 192], ['Cosmos', 'Carl Sagan', 'Ciencia', 432], ['El astillero', 'Juan Carlos Onetti', 'Novela', 240],
    ['Los miserables', 'Victor Hugo', 'Clásicos', 1400], ['El Hobbit', 'J. R. R. Tolkien', 'Fantasía', 310], ['1984', 'George Orwell', 'Ciencia ficción', 326],
    ['Cien años de soledad', 'Gabriel García Márquez', 'Novela', 471], ['Las venas abiertas de América Latina', 'Eduardo Galeano', 'Historia', 379],
  ]
  const books = data.map(([title, author, genre, totalPages], i) => ({ id: `b${i}`, title, author, genre, totalPages, status: 'pending', comments: '', tags: [], previousReads: 0, acquiredOn: '2026-05-01', createdAt: T, updatedAt: T }))
  const readings = [], sessions = []
  let b = 0, page = 0
  for (let d = new Date(`${from}T12:00:00Z`), n = 0; d.toISOString().slice(0, 10) <= until && b < 8; d.setUTCDate(d.getUTCDate() + 1), n++) {
    const day = d.toISOString().slice(0, 10)
    if (n % 11 === 5 || (n % 60 > 53 && n % 2)) continue
    const book = books[b]
    if (!readings[b]) readings[b] = { id: `r${b}`, bookId: book.id, startedOn: day, initialPage: 0, fromBacklog: true, createdAt: T, updatedAt: T }
    const end = Math.min(book.totalPages, page + 6 + ((n * 7) % 19))
    sessions.push({ id: `s${n}`, bookId: book.id, readingId: `r${b}`, date: day, startPage: page, endPage: end, pages: end - page, minutes: 10 + (n % 30), notes: n % 40 === 0 ? 'Capítulo tranquilo, con lluvia.' : '', createdAt: `${day}T20:00:00.000Z`, updatedAt: `${day}T20:00:00.000Z` })
    book.status = 'reading'
    page = end
    if (end === book.totalPages) { Object.assign(readings[b], { finishedOn: day, finishMode: 'auto' }); book.status = 'finished'; book.rating = 3 + (b % 3); b++; page = 0 }
  }
  const quote = { id: 'q1', bookId: 'b0', date: from, text: 'Las palabras son pálidas sombras de nombres olvidados.', page: 88, tags: ['lenguaje'], favorite: true, createdAt: T, updatedAt: T }
  const note = { id: 'n1', kind: 'reflection', bookId: 'b0', date: from, title: 'Sobre los nombres', text: 'Saber el nombre de algo no alcanza para conocerlo.', createdAt: T, updatedAt: T }
  return { app: 'the-library-quest', schemaVersion: 1, exportedAt: T, data: { books, readings, sessions, notes: [note], quotes: [quote], missions: [], goals: [], xpTransactions: [], achievements: [], profile: [], settings: [] } }
}
const upload = (page, content) => page.getByLabel('Archivo de backup').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(typeof content === 'string' ? content : JSON.stringify(content)) })
const go = async (page, path) => { await page.evaluate((p) => { location.hash = p }, path); await page.locator('main h1').first().waitFor({ state: 'attached' }); await page.waitForTimeout(250) }
async function importSeed(page, content, mode = 'Fusionar') {
  await go(page, '/configuracion')
  await upload(page, content)
  await page.getByRole('button', { name: mode, exact: true }).click()
  await page.getByText(/Backup fusionado/).waitFor()
}
const xpOf = (page) => page.evaluate(() => new Promise((ok) => { const r = indexedDB.open('the-library-quest'); r.onsuccess = () => { const q = r.result.transaction('xpTransactions').objectStore('xpTransactions').getAll(); q.onsuccess = () => { r.result.close(); ok(q.result.reduce((t, x) => t + x.amount, 0)) } } }))

const scenarios = {
  async 'primer uso, registro y persistencia'() {
    const { page, problems, context } = await open(MOBILE, '2027-01-04T21:00:00')
    if (shots) await page.screenshot({ path: `${shots}/vacio.png`, fullPage: true })
    await page.getByRole('link', { name: 'Agregar un libro' }).click()
    await page.getByLabel('Título').fill('El Hobbit')
    await page.getByLabel('Páginas', { exact: true }).fill('20')
    await page.getByRole('button', { name: 'Agregar libro' }).last().click()
    await page.getByText('ya está en tu biblioteca').waitFor()
    await go(page, '/registrar')
    // Registro rápido: un solo número y un toque.
    await page.getByLabel('Página final').fill('12')
    await page.getByText('12 páginas leídas').waitFor()
    await page.getByRole('button', { name: 'Registrar lectura' }).click()
    await page.getByText('+20 XP').waitFor()
    await page.waitForTimeout(500)
    if (shots) await page.screenshot({ path: `${shots}/recompensa.png` })
    await page.reload()
    await page.getByText('Hoy · págs. 0–12').waitFor()
    assert.equal(await xpOf(page), 20)
    // Error comprensible, y final del libro.
    await page.getByLabel('Página final').fill('25')
    await page.getByRole('button', { name: 'Registrar lectura' }).click()
    await page.getByText('El libro tiene 20 páginas').waitFor()
    await page.getByLabel('Página final').fill('20')
    await page.getByRole('button', { name: 'Registrar lectura' }).click()
    await page.getByRole('heading', { name: 'Libro terminado' }).waitFor()
    await page.getByText('Bosque de las Historias').first().waitFor()
    await page.waitForFunction(() => getComputedStyle(document.querySelector('dialog .text-center')).opacity === '1')
    if (shots) await page.screenshot({ path: `${shots}/hito.png` })
    await page.getByRole('button', { name: 'Deshacer' }).click()
    await page.getByText('Sesión deshecha').waitFor()
    assert.equal(await xpOf(page), 20)
    // Editar y borrar.
    await page.getByRole('button', { name: 'Editar sesión' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Página final').fill('4')
    await dialog.getByRole('button', { name: 'Guardar cambios' }).click()
    await page.getByText('Sesión corregida').waitFor()
    assert.equal(await xpOf(page), 0)
    await page.getByRole('button', { name: 'Eliminar sesión' }).click()
    await dialog.getByRole('button', { name: 'Eliminar' }).click()
    await page.getByText('Todavía no hay sesiones').waitFor()
    assert.deepEqual(problems, [])
    await context.close()
  },

  async 'datos desde Open Library'() {
    const { page, problems, context } = await open(MOBILE, '2027-01-04T21:00:00')
    const cors = { 'access-control-allow-origin': '*' }
    const edition = (n, title, cover) => ({ key: `/books/OL${n}M`, title, authors: [{ name: 'J. R. R. Tolkien' }], number_of_pages: 407, publish_date: '2011', publishers: [{ name: 'HarperCollins' }], subjects: [{ name: 'Fantasy' }], ...(cover && { cover: { large: 'https://covers.openlibrary.org/b/id/1-L.jpg' } }) })
    await page.route('https://openlibrary.org/**', (r) => {
      const json = r.request().url().includes('9780261103573') ? { a: edition(1, 'La comunidad del anillo', true) } : r.request().url().includes('9788420471839') ? { a: edition(2, 'Otro título') } : {}
      return r.fulfill({ json, headers: cors })
    })
    await page.route('https://covers.openlibrary.org/**', (r) => r.fulfill({ path: 'public/icon-192.png', headers: cors }))
    await go(page, '/biblioteca?nuevo')
    const code = page.getByLabel('Código del libro')
    await code.fill('9780261103574')
    await code.press('Enter')
    await page.getByText('Ese código no es válido').waitFor()
    await code.fill('9780306406157')
    await code.press('Enter')
    await page.getByText('Open Library no tiene ese código').waitFor()
    await page.getByLabel('Autor').fill('Tolkien')
    await code.fill('9788420471839')
    await code.press('Enter')
    await page.getByText('Encontrado: «Otro título»').waitFor()
    // Otra búsqueda reemplaza lo que completó la anterior, pero no lo escrito a mano.
    await code.fill('978-0-261-10357-3')
    await page.getByRole('button', { name: 'Buscar datos' }).click()
    await page.getByText('Encontrado: «La comunidad del anillo»').waitFor()
    assert.equal(await page.getByLabel('Título').inputValue(), 'La comunidad del anillo')
    assert.equal(await page.getByLabel('Autor').inputValue(), 'Tolkien')
    assert.equal(await page.getByLabel('Páginas', { exact: true }).inputValue(), '407')
    if (shots) await page.screenshot({ path: `${shots}/open-library.png` })
    await page.getByRole('button', { name: 'Agregar libro' }).last().click()
    await page.getByText('ya está en tu biblioteca').waitFor()
    await page.reload()
    await page.getByRole('link', { name: /La comunidad del anillo/ }).first().click()
    assert.equal(await page.getByRole('link', { name: 'Ver en Open Library' }).getAttribute('href'), 'https://openlibrary.org/books/OL1M')
    assert.match(await page.locator('main img').first().getAttribute('src'), /^data:image\/jpeg/)
    await page.getByText('9780261103573').waitFor()
    assert.deepEqual(problems.filter((p) => !/^Pedido externo: https:\/\/(covers\.)?openlibrary\.org\//.test(p)), [])
    await context.close()
  },

  async 'pantallas en escritorio'() { await screens(DESKTOP, 'escritorio') },
  async 'pantallas en tablet'() { await screens({ width: 820, height: 1100 }, 'tablet') },
  async 'pantallas en móvil'() { await screens(MOBILE, 'movil') },

  async 'libro, misiones, diario y metas'() {
    const { page, problems, context } = await open(DESKTOP, '2027-03-10T21:00:00')
    await importSeed(page, seed('2027-03-10'))
    await go(page, '/biblioteca/b10')
    await page.getByRole('button', { name: 'Empezar a leer' }).click()
    await page.getByRole('button', { name: 'Hacer lectura principal' }).click()
    await page.getByRole('button', { name: 'Es tu lectura principal' }).waitFor()
    await page.getByRole('button', { name: 'Pausar' }).click()
    await page.getByRole('button', { name: 'Retomar' }).click()
    await page.getByRole('button', { name: 'Terminé el libro' }).click()
    await page.getByRole('button', { name: 'Marcar como terminado' }).click()
    await page.getByRole('button', { name: 'Seguir' }).click()
    await page.getByRole('button', { name: 'Deshacer final' }).click()
    await page.getByText('Lectura reabierta').waitFor()
    await go(page, '/misiones')
    const sw = page.getByRole('switch', { name: 'Activar «Cien páginas»' })
    await sw.click()
    await page.waitForFunction(() => document.querySelector('[aria-label="Activar «Cien páginas»"]')?.getAttribute('aria-checked') === 'false')
    await go(page, '/diario')
    await page.getByRole('button', { name: 'Nueva entrada' }).click()
    await page.getByRole('dialog').getByLabel('Texto').fill('Una idea para recordar')
    await page.getByRole('dialog').getByRole('button', { name: 'Guardar' }).click()
    await page.getByRole('article').getByText('Una idea para recordar').waitFor()
    await page.getByLabel('Buscar en el diario').fill('nombre')
    assert.equal(await page.getByRole('article').count(), 1)
    await go(page, '/configuracion')
    await page.getByLabel('Libros en el año').fill('20')
    await page.getByRole('button', { name: 'Guardar metas' }).click()
    await page.getByText('Metas guardadas').waitFor()
    await go(page, '/')
    await page.getByText(/ de 20$/).first().waitFor()
    assert.deepEqual(problems, [])
    await context.close()
  },

  async 'backup: exportar, rechazar, fusionar y restaurar'() {
    const { page, problems, context } = await open(DESKTOP, '2027-03-10T21:00:00')
    await importSeed(page, seed('2027-03-10'))
    const before = await xpOf(page)
    const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exportar todo' }).click()])
    assert.match(file.suggestedFilename(), /^library-quest-backup-2027-03-10\.json$/)
    const text = readFileSync(await file.path(), 'utf8')
    const [csv] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Sesiones (CSV)' }).click()])
    assert.match(readFileSync(await csv.path(), 'utf8'), /^\ufefffecha,titulo/)
    await upload(page, text.slice(0, 500))
    await page.getByText('No se importó nada').waitFor()
    await page.clock.setSystemTime(new Date('2027-03-10T21:05:00'))
    await importSeed(page, text)
    assert.equal(await xpOf(page), before)
    await go(page, '/biblioteca/b0')
    await page.getByRole('button', { name: 'Eliminar', exact: true }).click()
    await page.getByRole('button', { name: 'Eliminar libro' }).click()
    await page.getByText('Libro eliminado').waitFor()
    assert.ok((await xpOf(page)) < before)
    await go(page, '/configuracion')
    await page.getByRole('listitem').filter({ hasText: 'Antes de fusionar' }).first().getByRole('button', { name: 'Restaurar' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Restaurar' }).click()
    await page.getByText('Copia restaurada').waitFor()
    assert.equal(await xpOf(page), before)
    assert.deepEqual(problems, [])
    await context.close()
  },

  async 'años separados y cambio de día con la app abierta'() {
    const { page, problems, context } = await open(DESKTOP, '2027-12-31T23:50:00')
    await importSeed(page, seed('2027-12-31', '2027-11-01'))
    await go(page, '/')
    const level = await page.getByText(/, nivel \d+$/).first().innerText()
    assert.doesNotMatch(level, /nivel 1$/)
    await page.clock.setSystemTime(new Date('2028-01-01T00:05:00'))
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await page.getByText(/, nivel 1$/).first().waitFor()
    await page.getByLabel('Página final').fill('700')
    await page.getByRole('button', { name: 'Registrar lectura' }).click()
    await page.getByText(/El libro tiene|XP/).first().waitFor()
    await page.getByRole('combobox', { name: 'Año' }).selectOption('2027')
    await page.getByText('Estás mirando la crónica de 2027').waitFor()
    assert.equal(await page.getByText(/, nivel \d+$/).first().innerText(), level)
    if (shots) await page.screenshot({ path: `${shots}/anio-anterior.png` })
    assert.deepEqual(problems, [])
    await context.close()
  },

  async 'sin conexión'() {
    const { page, problems, context } = await open(DESKTOP, undefined, { sw: true })
    await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready
      if (reg.active.state !== 'activated') await new Promise((ok) => reg.active.addEventListener('statechange', ok, { once: true }))
    })
    await context.setOffline(true)
    await page.reload()
    await page.getByRole('heading', { name: 'Dashboard' }).waitFor({ state: 'attached' })
    await go(page, '/biblioteca?nuevo')
    await page.getByLabel('Título').fill('Libro sin red')
    await page.getByRole('button', { name: 'Agregar libro' }).last().click()
    await page.getByText('ya está en tu biblioteca').waitFor()
    // Primera visita a Estadísticas, que se carga aparte.
    await go(page, '/estadisticas')
    await page.getByText('Todavía no hay lecturas').waitFor()
    await page.reload()
    await go(page, '/biblioteca')
    await page.getByRole('link', { name: /Libro sin red/ }).waitFor()
    assert.ok(await page.evaluate(() => document.fonts.load('16px "Cinzel Variable"').then((f) => f.length > 0, () => false)))
    assert.deepEqual(problems, [])
    await context.close()
  },
}

async function screens(viewport, name) {
  const { page, problems, context } = await open(viewport, '2027-09-15T21:00:00')
  await importSeed(page, seed('2027-09-14'))
  const pages = { dashboard: '/', biblioteca: '/biblioteca', estante: '/biblioteca?vista=shelf', historia: '/biblioteca?vista=history', libro: '/biblioteca/b0', registrar: '/registrar', diario: '/diario', misiones: '/misiones', mapa: '/mapa', estadisticas: '/estadisticas', personaje: '/personaje', configuracion: '/configuracion' }
  const wide = []
  const check = async (key) => {
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    if (over > 0) wide.push(`${key}: +${over}px`)
    if (shots) await page.screenshot({ path: `${shots}/${name}-${key}.png`, fullPage: true })
  }
  for (const [key, path] of Object.entries(pages)) {
    await go(page, path)
    if (key === 'estadisticas') await page.locator('.recharts-surface').first().waitFor()
    await check(key)
  }
  await go(page, '/estadisticas')
  for (const tab of ['Comparar meses', 'Resumen anual']) { await page.getByRole('button', { name: tab }).click(); await page.waitForTimeout(300); await check(tab.split(' ')[0].toLowerCase()) }
  assert.deepEqual(wide, [], 'desborde horizontal')
  assert.deepEqual(problems, [])
  await context.close()
}

const results = await Promise.allSettled(Object.values(scenarios).map((run) => run()))
let failed = 0
Object.keys(scenarios).forEach((name, i) => {
  const r = results[i]
  if (r.status === 'rejected') failed++
  console.log(r.status === 'fulfilled' ? `ok    ${name}` : `FALLA ${name}\n${r.reason?.stack ?? r.reason}`)
})
await browser.close()
await server.close()
process.exit(failed ? 1 : 0)
