import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Area, AreaChart, Bar as RBar, BarChart, CartesianGrid, LabelList, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { BookCover } from '../components/BookCover'
import { Stars } from '../components/status'
import { cx, duration, Empty, num, PageHeader, Panel, plural, Tabs } from '../components/ui'
import { buildYear, expectedShare, type MonthlyStats } from '../domain/engine'
import { addDays, daysInMonth, eachDay, longDate, monthName, monthOf, monthShort, shortDate, weekOf, yearOf } from '../domain/dates'
import { useLibrary } from '../state/library'
import { GoalBars } from './DashboardPage'
import { QuoteCard } from './JournalPage'

const GOLD = '#c08c30'
const BLUE = '#4589cc'
const GRID = '#3a2c1e'
const AXIS = { stroke: GRID, tick: { fill: '#b9a688', fontSize: 12 }, tickLine: false }
const TIP = { contentStyle: { background: '#2c2118', border: '1px solid #6a5238', borderRadius: 4, fontSize: 13 }, labelStyle: { color: '#f1e6cd' }, itemStyle: { color: '#f1e6cd' }, cursor: { fill: '#ffffff0d' }, isAnimationActive: false }

export default function StatsPage() {
  const { chronicle, year } = useLibrary()
  const [tab, setTab] = useState<'charts' | 'compare' | 'annual'>('charts')
  return (
    <>
      <PageHeader title="Estadísticas" lead={`Crónica de ${year}.`} actions={<Tabs label="Vista" value={tab} onChange={setTab} options={[{ value: 'charts', label: 'Gráficos' }, { value: 'compare', label: 'Comparar meses' }, { value: 'annual', label: 'Resumen anual' }]} />} />
      {!chronicle.sessions.length && !chronicle.finished.length ? (
        <Empty title={`Todavía no hay lecturas en ${year}`} action={<Link to="/registrar" className="inline-flex min-h-11 items-center rounded bg-gold px-4 text-sm font-semibold text-ink">Registrar lectura</Link>}>Los gráficos aparecen con la primera sesión.</Empty>
      ) : tab === 'charts' ? <Charts /> : tab === 'compare' ? <Compare /> : <Annual />}
    </>
  )
}

const Figure = ({ title, children, className }: { title: string; children: ReactNode; className?: string }) => (
  <Panel title={title} className={className}><div className="h-60">{children}</div></Panel>
)

function Charts() {
  const { chronicle: c, goal, today, year } = useLibrary()
  const months = c.months.map((m) => ({ ...m, name: monthShort(m.month), hours: Math.round((m.minutes / 60) * 10) / 10 }))
  let total = 0
  const last = today < `${year}-12-31` ? today : `${year}-12-31`
  const cumulative = eachDay(`${year}-01-01`, last).map((day) => ({ day, pages: (total += c.byDay.get(day) ?? 0) }))
  const genres = c.genres.length > 8 ? [...c.genres.slice(0, 7), { genre: 'Otros', pages: c.genres.slice(7).reduce((t, g) => t + g.pages, 0) }] : c.genres
  let mins = 0
  const time = months.map((m) => ({ name: m.name, hours: m.month <= monthOf(today) ? Math.round(((mins += m.minutes) / 60) * 10) / 10 : null }))

  return (
    <div className="space-y-6">
      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-y border-grain py-4 sm:grid-cols-3 lg:grid-cols-6">
        {[['Páginas', num(c.pages)], ['Libros terminados', String(c.finished.length)], ['Días leídos', String(c.readDays)], ['Cumplimiento', `${c.compliance} %`], ['Promedio diario', `${c.averagePages.toLocaleString('es-UY', { maximumFractionDigits: 1 })} págs.`], ['Tiempo registrado', c.minutes ? duration(c.minutes) : '—']].map(([k, v]) => <div key={k}><dt className="text-sm text-dust">{k}</dt><dd className="text-xl font-semibold">{v}</dd></div>)}
      </dl>
      <Panel title="Actividad diaria"><Heatmap /></Panel>
      <div className="grid gap-6 lg:grid-cols-2">
        <Figure title="Páginas por mes">
          <ResponsiveContainer><BarChart data={months} margin={{ top: 16, right: 4, left: -16 }}><CartesianGrid vertical={false} stroke={GRID} /><XAxis dataKey="name" {...AXIS} interval="equidistantPreserveStart" /><YAxis {...AXIS} axisLine={false} allowDecimals={false} /><Tooltip {...TIP} formatter={(v) => [num(Number(v)), 'Páginas']} /><ReferenceLine y={goal.monthlyPages} stroke="#b9a688" strokeWidth={1.5} strokeDasharray="6 4" ifOverflow="extendDomain" label={{ value: `Meta ${num(goal.monthlyPages)}`, position: 'insideTopRight', fill: '#b9a688', fontSize: 12, dy: -16 }} /><RBar dataKey="pages" fill={GOLD} maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false} /></BarChart></ResponsiveContainer>
        </Figure>
        <Figure title="Libros terminados por mes">
          <ResponsiveContainer><BarChart data={months} margin={{ top: 16, right: 4, left: -16 }}><CartesianGrid vertical={false} stroke={GRID} /><XAxis dataKey="name" {...AXIS} interval="equidistantPreserveStart" /><YAxis {...AXIS} axisLine={false} allowDecimals={false} domain={[0, (m: number) => Math.max(2, m)]} /><Tooltip {...TIP} formatter={(v) => [num(Number(v)), 'Libros']} /><RBar dataKey="books" fill={GOLD} maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false} /></BarChart></ResponsiveContainer>
        </Figure>
        <Figure title="Páginas acumuladas en el año">
          <ResponsiveContainer><AreaChart data={cumulative} margin={{ top: 16, right: 8, left: -8 }}><CartesianGrid vertical={false} stroke={GRID} /><XAxis dataKey="day" {...AXIS} minTickGap={36} tickFormatter={(d: string) => `${Number(d.slice(8))} ${monthShort(monthOf(d)).toLowerCase()}`} /><YAxis {...AXIS} axisLine={false} allowDecimals={false} /><Tooltip {...TIP} labelFormatter={(d) => longDate(String(d))} formatter={(v) => [num(Number(v)), 'Páginas acumuladas']} /><Area dataKey="pages" stroke={GOLD} strokeWidth={2} fill={GOLD} fillOpacity={0.12} isAnimationActive={false} activeDot={{ r: 5, stroke: '#211912', strokeWidth: 2 }} /></AreaChart></ResponsiveContainer>
        </Figure>
        <Figure title="Géneros, por páginas leídas">
          <ResponsiveContainer><BarChart data={genres} layout="vertical" margin={{ left: 0, right: 44 }}><XAxis type="number" hide /><YAxis type="category" dataKey="genre" {...AXIS} axisLine={false} width={118} interval={0} /><Tooltip {...TIP} formatter={(v) => [num(Number(v)), 'Páginas']} /><RBar dataKey="pages" fill={GOLD} maxBarSize={20} radius={[0, 4, 4, 0]} isAnimationActive={false}><LabelList dataKey="pages" position="right" fill="#f1e6cd" fontSize={12} /></RBar></BarChart></ResponsiveContainer>
        </Figure>
        <Figure title="Horas de lectura acumuladas">
          {c.minutes ? <ResponsiveContainer><LineChart data={time} margin={{ top: 16, right: 18, left: -16 }}><CartesianGrid vertical={false} stroke={GRID} /><XAxis dataKey="name" {...AXIS} interval="equidistantPreserveStart" /><YAxis {...AXIS} axisLine={false} /><Tooltip {...TIP} formatter={(v) => [`${num(Number(v))} h`, 'Acumulado']} /><Line dataKey="hours" stroke={GOLD} strokeWidth={2} dot={{ r: 4, fill: GOLD, stroke: '#211912', strokeWidth: 2 }} isAnimationActive={false} /></LineChart></ResponsiveContainer> : <p className="font-body text-dust">Anotá los minutos al registrar una lectura para ver este gráfico.</p>}
        </Figure>
        <Panel title={`Metas de ${year}`} action={<Link to="/configuracion" className="text-sm text-gold underline">Cambiar metas</Link>}><GoalBars />{expectedShare(year, today) > 0 && expectedShare(year, today) < 1 && <p className="mt-4 text-sm text-dust">Transcurrió el {Math.round(expectedShare(year, today) * 100)} % del año.</p>}</Panel>
      </div>
      <details className="panel p-4"><summary className="min-h-8 font-semibold">Ver los datos en tabla</summary><div className="mt-3"><MonthTable months={c.months} /></div></details>
    </div>
  )
}

function MonthTable({ months }: { months: MonthlyStats[] }) {
  return (
    <div className="overflow-x-auto"><table className="w-full text-right text-sm tabular-nums"><thead className="text-dust"><tr><th className="py-2 text-left font-normal">Mes</th>{['Páginas', 'Días leídos', 'Sesiones', 'Libros', 'Minutos', 'XP'].map((h) => <th key={h} className="pl-4 font-normal">{h}</th>)}</tr></thead>
      <tbody className="divide-y divide-grain">{months.map((m) => <tr key={m.month}><th scope="row" className="py-1.5 text-left font-normal">{monthName(m.month)}</th>{[m.pages, m.readDays, m.sessions, m.books, m.minutes, m.xp].map((v, i) => <td key={i} className="pl-4">{num(v)}</td>)}</tr>)}</tbody></table></div>
  )
}

const STEPS = ['#2a2017', '#5b4322', '#8a6428', '#c08c30', '#efc36b']
const stepOf = (p: number) => (p === 0 ? 0 : p < 10 ? 1 : p < 20 ? 2 : p < 30 ? 3 : 4)
function Heatmap() {
  const { chronicle: c, year } = useLibrary()
  const start = weekOf(`${year}-01-01`)
  const days = eachDay(start, `${year}-12-31`)
  const weeks = Math.ceil(days.length / 7)
  return (
    <>
      <div className="overflow-x-auto pb-2" tabIndex={0} role="region" aria-label="Actividad de cada día del año, desplazable">
        <svg viewBox={`0 0 ${weeks * 15 + 4} 124`} className="block w-full min-w-[44rem]" role="img" aria-label={`${c.readDays} días leídos en ${year}`}>
          {Array.from({ length: 12 }, (_, i) => { const first = `${year}-${String(i + 1).padStart(2, '0')}-01`; return <text key={i} x={Math.floor(days.indexOf(first) / 7) * 15} y="10" fontSize="10" fill="#b9a688">{monthShort(first.slice(0, 7))}</text> })}
          {days.map((d, i) => yearOf(d) === year && <rect key={d} x={Math.floor(i / 7) * 15} y={17 + (i % 7) * 15} width="13" height="13" rx="2" fill={STEPS[stepOf(c.byDay.get(d) ?? 0)]}><title>{`${longDate(d)}: ${plural(c.byDay.get(d) ?? 0, 'página')}`}</title></rect>)}
        </svg>
      </div>
      <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-dust">{['Sin lectura', '1–9', '10–19', '20–29', '30 o más páginas'].map((l, i) => <span key={l} className="flex items-center gap-1.5"><span className="size-3 rounded-sm" style={{ background: STEPS[i] }} />{l}</span>)}</p>
    </>
  )
}

function Compare() {
  const { chronicle: c, today, year } = useLibrary()
  const now = yearOf(today) === year ? Number(today.slice(5, 7)) - 1 : 11
  const [a, setA] = useState(Math.max(0, now - 1))
  const [b, setB] = useState(Math.max(1, now))
  const [ma, mb] = [c.months[a]!, c.months[b]!]
  const [na, nb] = [monthName(ma.month), monthName(mb.month)]
  const upTo = (month: string, d: number) => {
    const day = `${month}-${String(d).padStart(2, '0')}`
    if (d > daysInMonth(month) || day > today) return null
    let t = 0
    for (const x of eachDay(`${month}-01`, day)) t += c.byDay.get(x) ?? 0
    return t
  }
  const data = Array.from({ length: 31 }, (_, i) => ({ d: i + 1, a: upTo(ma.month, i + 1), b: upTo(mb.month, i + 1) }))
  const avg = (m: MonthlyStats) => (m.elapsed ? Math.round((m.pages / m.elapsed) * 10) / 10 : 0)
  const rows: [string, number, number][] = [['Páginas', ma.pages, mb.pages], ['Promedio por día', avg(ma), avg(mb)], ['Días leídos', ma.readDays, mb.readDays], ['Sesiones', ma.sessions, mb.sessions], ['Libros terminados', ma.books, mb.books], ['Minutos', ma.minutes, mb.minutes], ['XP', ma.xp, mb.xp]]
  const pick = (value: number, set: (n: number) => void, label: string, color: string) => (
    <label className="flex items-center gap-2 text-sm"><span className="size-3 rounded-full" style={{ background: color }} /><span className="sr-only">{label}</span><select className="field w-auto" value={value} onChange={(e) => set(Number(e.target.value))}>{c.months.map((m, i) => <option key={m.month} value={i}>{monthName(m.month)}</option>)}</select></label>
  )
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">{pick(a, setA, 'Primer mes', BLUE)}<span className="text-dust">contra</span>{pick(b, setB, 'Segundo mes', GOLD)}</div>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Figure title="Páginas acumuladas, día a día">
          <ResponsiveContainer><LineChart data={data} margin={{ top: 8, right: 8, left: -16 }}><CartesianGrid vertical={false} stroke={GRID} /><XAxis dataKey="d" {...AXIS} interval={4} /><YAxis {...AXIS} axisLine={false} allowDecimals={false} /><Tooltip {...TIP} labelFormatter={(d) => `Día ${d}`} /><Legend formatter={(v) => <span style={{ color: '#f1e6cd', fontSize: 13 }}>{v}</span>} /><Line name={na} dataKey="a" stroke={BLUE} strokeWidth={2} dot={false} isAnimationActive={false} /><Line name={a === b ? `${nb} ` : nb} dataKey="b" stroke={GOLD} strokeWidth={2} dot={false} isAnimationActive={false} /></LineChart></ResponsiveContainer>
        </Figure>
        <Panel title={`${na} y ${nb}`}>
          <div className="overflow-x-auto"><table className="w-full text-right text-sm tabular-nums"><thead className="text-dust"><tr><th className="text-left font-normal"><span className="sr-only">Medida</span></th><th className="py-2 pl-3 font-normal">{na}</th><th className="pl-3 font-normal">{nb}</th><th className="pl-3 font-normal">Diferencia</th></tr></thead><tbody className="divide-y divide-grain">{rows.map(([k, x, y]) => { const d = Math.round((y - x) * 10) / 10; return <tr key={k}><th scope="row" className="py-2 text-left font-normal">{k}</th><td className="pl-3">{num(x)}</td><td className="pl-3">{num(y)}</td><td className={cx('pl-3', d > 0 ? 'text-[#b3cc97]' : d < 0 ? 'text-ember' : 'text-dust')}>{d > 0 ? '+' : ''}{num(d)}</td></tr> })}</tbody></table></div>
        </Panel>
      </div>
    </div>
  )
}

function Annual() {
  const { chronicle: c, year, goal, quotes, facts, engine, today, years } = useLibrary()
  const best = [...c.months].sort((a, b) => b.pages - a.pages)[0]!
  const topDay = [...c.byDay].sort((a, b) => b[1] - a[1])[0]
  const rated = c.finished.filter((f) => f.book.rating).sort((a, b) => b.book.rating! - a.book.rating!)[0]
  const favorites = quotes.filter((q) => yearOf(q.date) === year && q.favorite).slice(0, 4)
  const prev = years.includes(year - 1) ? buildYear(facts, engine, year - 1) : undefined
  const over = today > addDays(`${year}-12-31`, 0)
  const lines: [string, string][] = [
    ['Mes con más páginas', best.pages ? `${monthName(best.month)}, ${num(best.pages)}` : '—'], ['Día con más páginas', topDay ? `${shortDate(topDay[0])}, ${num(topDay[1])}` : '—'],
    ['Mejor racha', plural(c.bestStreak, 'día')], ['Días leídos', `${c.readDays} de ${c.elapsedDays}`], ['Género más leído', c.genres[0]?.genre ?? '—'], ['Tiempo registrado', c.minutes ? duration(c.minutes) : '—'],
    ['Nivel alcanzado', `${c.level.current.level}, ${c.level.current.name}`], ['Logros', String(c.achievements.length)],
  ]
  return (
    <div className="space-y-8">
      <section className="parchment px-6 py-8 text-center shadow-xl sm:px-10">
        <p className="font-body italic">{over ? 'Así fue tu año' : 'Así va tu año'}</p>
        <h2 className="font-display text-4xl font-semibold">{year}</h2>
        <p className="mx-auto mt-4 max-w-2xl font-body text-xl leading-relaxed">Leíste <strong>{num(c.pages)} páginas</strong> en <strong>{plural(c.sessions.length, 'sesión', 'sesiones')}</strong> y terminaste <strong>{plural(c.finished.length, 'libro')}</strong>, {Math.floor((c.finished.length / goal.books) * 100)} % de tu meta de {goal.books}.</p>
        <dl className="mx-auto mt-6 grid max-w-3xl gap-x-10 text-left sm:grid-cols-2">{lines.map(([k, v]) => <div key={k} className="flex justify-between gap-4 border-b border-[#a98452] py-2"><dt className="text-[#5f4528]">{k}</dt><dd className="text-right font-semibold">{v}</dd></div>)}</dl>
      </section>
      {c.finished.length > 0 && <section><h2 className="mb-4 text-xl font-semibold">Libros terminados</h2><ul className="grid grid-cols-3 gap-4 sm:grid-cols-5 md:grid-cols-6">{c.finished.map((f) => <li key={f.reading.id}><Link to={`/biblioteca/${f.book.id}`} className="block hover:text-gold"><BookCover book={f.book} /><p className="mt-2 line-clamp-2 font-body text-sm">{f.book.title}</p><Stars value={f.book.rating} /></Link></li>)}</ul>{rated && <p className="mt-4 font-body text-dust">Tu mejor calificado: «{rated.book.title}».</p>}</section>}
      {prev && <Panel title={`Contra ${year - 1}`}><dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">{([['Páginas', prev.pages, c.pages], ['Libros', prev.finished.length, c.finished.length], ['Días leídos', prev.readDays, c.readDays], ['XP', prev.xp, c.xp]] as const).map(([k, x, y]) => <div key={k}><dt className="text-sm text-dust">{k}</dt><dd className="text-xl font-semibold">{num(y)}</dd><dd className="text-sm text-dust">antes {num(x)}</dd></div>)}</dl></Panel>}
      {favorites.length > 0 && <section><h2 className="mb-4 text-xl font-semibold">Citas favoritas</h2><div className="grid items-start gap-4 md:grid-cols-2">{favorites.map((q) => <QuoteCard key={q.id} quote={q} showBook />)}</div></section>}
    </div>
  )
}
