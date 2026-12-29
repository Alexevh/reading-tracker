import { ArrowRight, Check, Flame, Shield } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { AdventureMap } from '../components/AdventureMap'
import { Avatar } from '../components/Avatar'
import { BookCover } from '../components/BookCover'
import { Calendar } from '../components/Calendar'
import { SessionForm } from '../components/SessionForm'
import { Bar, cx, num, Panel, plural } from '../components/ui'
import { diffDays, FIRST_YEAR } from '../domain/dates'
import { REGIONS } from '../domain/regions'
import { useLibrary } from '../state/library'
import { nextTier } from '../domain/xp'
import { ProgressLine } from './LibraryPage'
import { MissionRow, useMissions } from './MissionsPage'

const More = ({ to, children }: { to: string; children: ReactNode }) => (
  <Link to={to} className="inline-flex min-h-9 items-center gap-1 text-sm text-gold hover:underline">{children}<ArrowRight size={14} /></Link>
)

export function DashboardPage() {
  const lib = useLibrary()
  const { chronicle: c, engine, goal, mainBook, today, year, isCurrentYear } = lib
  const pagesToday = engine.today === today ? lib.facts.sessions.filter((s) => s.date === today).reduce((t, s) => t + s.pages, 0) : 0
  const missions = useMissions().filter((m) => m.enabled && !m.done)
  const nextRegion = REGIONS.find((r) => r.books > c.finished.length)
  const done = pagesToday >= goal.dailyPages
  const next = nextTier(pagesToday)
  const waiting = diffDays(`${FIRST_YEAR}-01-01`, today)

  return (
    <>
      <h1 className="sr-only">Dashboard</h1>
      {waiting > 0 && (
        <p className="mb-6 rounded border border-bronze bg-oak px-4 py-3 font-body">
          La crónica de {FIRST_YEAR} empieza en {plural(waiting, 'día')}. Mientras tanto podés armar tu biblioteca; lo que registres antes va a su propio año.
        </p>
      )}
      <section aria-label="Tu personaje" className="mb-6 grid items-center gap-x-6 gap-y-4 sm:grid-cols-[8.5rem_1fr]">
        <Link to="/personaje" aria-label="Ver mi personaje" className="mx-auto w-32 sm:w-full"><Avatar level={c.level.current.level} /></Link>
        <div className="min-w-0">
          <p className="text-center font-body text-dust sm:text-left">{lib.profile.name}, nivel {c.level.current.level}</p>
          <p className="text-center font-display text-3xl font-semibold sm:text-left">{c.level.current.name}</p>
          <Bar value={c.level.percent} label="Progreso al próximo nivel" tone="bg-gold" className="mt-3 h-3" />
          <p className="mt-1.5 flex flex-wrap justify-between gap-x-4 text-sm text-dust"><span className="text-parchment tabular-nums">{num(c.xp)} XP</span><span>{c.level.next ? `Faltan ${num(c.level.missing)} para ${c.level.next.name}` : 'Alcanzaste el nivel más alto del año'}</span></p>
          <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-grain pt-3">
            {[
              ['Racha actual', plural(engine.streak.current, 'día')],
              [`Páginas en ${year}`, num(c.pages)],
              [`Libros en ${year}`, `${c.finished.length} de ${goal.books}`],
            ].map(([k, v]) => <div key={k}><dt className="text-xs text-dust sm:text-sm">{k}</dt><dd className="font-ui text-lg font-semibold sm:text-xl">{v}</dd></div>)}
          </dl>
        </div>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-[1.15fr_1fr]">
        <div className="min-w-0 space-y-6">
          {isCurrentYear && (
            <section className="panel overflow-hidden border-bronze">
              <div className="flex items-center gap-4 border-b border-grain bg-oak px-4 py-3 sm:px-5">
                <span className={cx('grid size-12 shrink-0 place-items-center rounded-full border-2', done ? 'border-sage bg-[#5c7345]' : 'border-bronze')}>{done ? <Check /> : <Flame className="text-copper" />}</span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{done ? 'Objetivo de hoy cumplido' : `Hoy: ${pagesToday} de ${goal.dailyPages} páginas`}</p>
                  <p className="text-sm text-dust">{done ? `${plural(pagesToday, 'página')} leídas.${next ? ` A las ${next.pages}, el día suma ${next.xp} XP.` : ''}` : pagesToday ? 'Falta poco.' : 'Con cinco páginas mantenés la racha.'}</p>
                  {!done && <Bar value={(pagesToday / goal.dailyPages) * 100} label="Objetivo diario" className="mt-2" />}
                </div>
                {!engine.streak.shieldAvailable && <Shield size={18} className="text-dust opacity-50" aria-label="Protección semanal usada" />}
              </div>
              <div className="p-4 sm:p-5">
                {mainBook ? (
                  <div className="grid gap-5 sm:grid-cols-[7rem_1fr]">
                    <Link to={`/biblioteca/${mainBook.book.id}`} className="flex gap-4 sm:block">
                      <BookCover book={mainBook.book} className="w-20! shrink-0 sm:w-full!" />
                      <span className="min-w-0 sm:hidden"><span className="block text-xs text-dust">Lectura principal</span><span className="block font-body text-lg font-medium">{mainBook.book.title}</span></span>
                    </Link>
                    <div className="min-w-0">
                      <div className="mb-4"><div className="hidden sm:block"><p className="text-xs text-dust">Lectura principal</p><p className="truncate font-body text-lg font-medium">{mainBook.book.title}</p></div><ProgressLine info={mainBook} /></div>
                      <SessionForm key={mainBook.book.id} bookId={mainBook.book.id} compact />
                      <div className="mt-2 text-center"><More to="/registrar">Registrar otro libro</More></div>
                    </div>
                  </div>
                ) : (
                  <div className="py-4 text-center">
                    <p className="font-display text-lg">{lib.facts.books.length ? '¿Qué vas a leer hoy?' : 'Elegí tu primer libro'}</p>
                    <p className="mx-auto mt-1 mb-4 max-w-sm font-body text-dust">{lib.facts.books.length ? 'Registrá una lectura de cualquier libro y va a aparecer acá.' : 'Agregalo a la biblioteca y registrá tu avance con un solo número.'}</p>
                    <Link to={lib.facts.books.length ? '/registrar' : '/biblioteca?nuevo'} className="inline-flex min-h-11 items-center rounded bg-gold px-5 text-sm font-semibold text-ink hover:bg-[#e2b866]">{lib.facts.books.length ? 'Registrar lectura' : 'Agregar un libro'}</Link>
                  </div>
                )}
              </div>
            </section>
          )}
          <Panel title="Camino recorrido" action={<More to="/mapa">Ver el mapa</More>}>
            <div className="overflow-hidden rounded-sm"><AdventureMap books={c.finished.length} compact /></div>
            <p className="mt-3 font-body text-sm text-dust">{nextRegion ? `${plural(nextRegion.books - c.finished.length, 'libro')} más para llegar a ${nextRegion.name}.` : 'Recorriste todas las regiones del año.'}</p>
          </Panel>
          <Panel title={`Metas de ${year}`} action={<More to="/estadisticas">Estadísticas</More>}>
            <GoalBars />
          </Panel>
        </div>
        <div className="min-w-0 space-y-6">
          {isCurrentYear && (
            <Panel title="Próximas misiones" action={<More to="/misiones">Todas</More>}>
              {missions.length ? <ul className="space-y-4">{missions.slice(0, 4).map((m) => <MissionRow key={m.mission.id} item={m} />)}</ul> : <p className="font-body text-dust">No queda ninguna misión abierta. Disfrutá la lectura.</p>}
            </Panel>
          )}
          <Panel title="Calendario"><Calendar /></Panel>
        </div>
      </div>
    </>
  )
}

export function GoalBars() {
  const { chronicle: c, goal, today } = useLibrary()
  const month = c.months.find((m) => m.month === today.slice(0, 7))
  const rows: [string, number, number, string][] = [['Libros terminados', c.finished.length, goal.books, 'libros'], ['Páginas del año', c.pages, goal.pages, 'páginas']]
  if (month) rows.push(['Páginas del mes', month.pages, goal.monthlyPages, 'páginas'])
  return (
    <ul className="space-y-4">
      {rows.map(([label, v, target]) => (
        <li key={label}>
          <p className="mb-1.5 flex justify-between gap-3 text-sm"><span>{label}</span><span className="text-dust tabular-nums">{num(v)} / {num(target)} · {Math.floor((v / target) * 100)} %</span></p>
          <Bar value={(v / target) * 100} label={label} />
        </li>
      ))}
    </ul>
  )
}
