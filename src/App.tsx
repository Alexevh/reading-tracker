import { BarChart3, BookOpen, Feather, Flame, LayoutDashboard, Library, Map as MapIcon, Menu, ScrollText, Settings, Swords, UserRound, type LucideIcon } from 'lucide-react'
import { lazy, Suspense, useEffect, useState } from 'react'
import { NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { RewardsProvider } from './components/Rewards'
import { cx, Modal } from './components/ui'
import { BookPage } from './pages/BookPage'
import { CharacterPage } from './pages/CharacterPage'
import { DashboardPage } from './pages/DashboardPage'
import { JournalPage } from './pages/JournalPage'
import { LibraryPage } from './pages/LibraryPage'
import { LogPage } from './pages/LogPage'
import { MapPage } from './pages/MapPage'
import { MissionsPage } from './pages/MissionsPage'
import { SettingsPage } from './pages/SettingsPage'
import { useLibrary } from './state/library'

const StatsPage = lazy(() => import('./pages/StatsPage'))

const NAV: { to: string; label: string; short: string; icon: LucideIcon }[] = [
  { to: '/', label: 'Dashboard', short: 'Inicio', icon: LayoutDashboard },
  { to: '/biblioteca', label: 'Mi biblioteca', short: 'Biblioteca', icon: Library },
  { to: '/registrar', label: 'Registrar lectura', short: 'Registrar', icon: Feather },
  { to: '/diario', label: 'Diario', short: 'Diario', icon: ScrollText },
  { to: '/misiones', label: 'Misiones', short: 'Misiones', icon: Swords },
  { to: '/mapa', label: 'Mapa de aventura', short: 'Mapa', icon: MapIcon },
  { to: '/estadisticas', label: 'Estadísticas', short: 'Datos', icon: BarChart3 },
  { to: '/personaje', label: 'Mi personaje', short: 'Personaje', icon: UserRound },
  { to: '/configuracion', label: 'Configuración', short: 'Ajustes', icon: Settings },
]
const MOBILE = ['/', '/biblioteca', '/registrar', '/misiones']

function YearPicker({ className }: { className?: string }) {
  const { years, year, setYear } = useLibrary()
  if (years.length < 2) return <span className={cx('font-display text-gold', className)}>{year}</span>
  return (
    <select aria-label="Año" value={year} onChange={(e) => setYear(Number(e.target.value))} className={cx('min-h-11 rounded border border-grain bg-ink px-3 font-display text-gold', className)}>
      {years.map((y) => <option key={y} value={y}>{y}</option>)}
    </select>
  )
}

export function App() {
  const { pathname } = useLocation()
  const { engine, isCurrentYear, year, years, setYear } = useLibrary()
  const [more, setMore] = useState(false)
  useEffect(() => {
    window.scrollTo(0, 0)
    setMore(false)
  }, [pathname])

  return (
    <RewardsProvider>
      <a href="#contenido" onClick={(e) => { e.preventDefault(); document.getElementById('contenido')?.focus() }} className="sr-only z-50 rounded bg-gold px-4 py-2 text-ink focus:not-sr-only focus:fixed focus:top-2 focus:left-2">Ir al contenido</a>
      <div className="lg:grid lg:grid-cols-[15rem_1fr]">
        <aside className="sticky top-0 hidden h-dvh flex-col overflow-y-auto border-r border-grain bg-[#19130d] p-4 lg:flex">
          <div className="flex items-center gap-3 px-2 py-3">
            <BookOpen className="shrink-0 text-gold" /><p className="font-display leading-tight font-semibold">The Library<br />Quest</p>
          </div>
          <div className="my-3 flex items-center justify-between gap-2 border-y border-grain px-2 py-3">
            <YearPicker />
            <span className="flex items-center gap-1 text-sm text-dust" title="Racha actual"><Flame size={16} className="text-copper" />{engine.streak.current}<span className="sr-only"> días de racha</span></span>
          </div>
          <nav aria-label="Principal" className="space-y-1">
            {NAV.map(({ to, label, icon: Icon }) => (
              <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => cx('flex min-h-11 items-center gap-3 rounded px-3 text-sm transition-colors', isActive ? 'bg-oak text-gold' : 'text-dust hover:bg-oak hover:text-parchment')}>
                <Icon size={18} />{label}
              </NavLink>
            ))}
          </nav>
        </aside>

        <div className="min-w-0">
          <div className="flex items-center justify-between border-b border-grain px-4 py-2 lg:hidden">
            <p className="flex items-center gap-2 font-display font-semibold"><BookOpen size={20} className="text-gold" />Library Quest</p>
            <div className="flex items-center gap-3"><span className="flex items-center gap-1 text-sm text-dust"><Flame size={16} className="text-copper" />{engine.streak.current}<span className="sr-only"> días de racha</span></span><YearPicker /></div>
          </div>
          {!isCurrentYear && (
            <div className="flex flex-wrap items-center justify-center gap-x-3 border-b border-bronze bg-oak px-4 py-1 text-sm">
              Estás mirando la crónica de {year}.
              <button type="button" className="min-h-10 text-gold underline" onClick={() => setYear(Math.max(...years))}>Volver a {Math.max(...years)}</button>
            </div>
          )}
          <main id="contenido" tabIndex={-1} className="mx-auto max-w-6xl px-4 pt-6 pb-28 outline-none sm:px-6 lg:px-8 lg:pt-8 lg:pb-12">
            <Suspense fallback={<p className="py-20 text-center text-dust">Abriendo los registros…</p>}>
              <Routes>
                <Route path="/" element={<DashboardPage />} />
                <Route path="/biblioteca" element={<LibraryPage />} />
                <Route path="/biblioteca/:id" element={<BookPage />} />
                <Route path="/registrar" element={<LogPage />} />
                <Route path="/diario" element={<JournalPage />} />
                <Route path="/misiones" element={<MissionsPage />} />
                <Route path="/mapa" element={<MapPage />} />
                <Route path="/estadisticas" element={<StatsPage />} />
                <Route path="/personaje" element={<CharacterPage />} />
                <Route path="/configuracion" element={<SettingsPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </main>
        </div>
      </div>

      <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-grain bg-[#19130d] pb-[env(safe-area-inset-bottom)] lg:hidden">
        {NAV.filter((n) => MOBILE.includes(n.to)).map(({ to, short, icon: Icon }) => (
          <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => cx('flex min-h-16 flex-col items-center justify-center gap-1 text-xs', isActive ? 'text-gold' : 'text-dust')}>
            {to === '/registrar' ? <span className="-mt-6 grid size-12 place-items-center rounded-full bg-gold text-ink shadow-lg"><Icon size={22} /></span> : <Icon size={21} />}{short}
          </NavLink>
        ))}
        <button type="button" onClick={() => setMore(true)} className="flex min-h-16 flex-col items-center justify-center gap-1 text-xs text-dust"><Menu size={21} />Más</button>
      </nav>
      {more && (
        <Modal title="Ir a" onClose={() => setMore(false)}>
          <nav aria-label="Más secciones" className="grid grid-cols-2 gap-2">
            {NAV.filter((n) => !MOBILE.includes(n.to)).map(({ to, label, icon: Icon }) => (
              <NavLink key={to} to={to} onClick={() => setMore(false)} className={({ isActive }) => cx('flex min-h-14 items-center gap-3 rounded border border-grain px-3 text-sm', isActive && 'text-gold')}><Icon size={18} className="shrink-0" />{label}</NavLink>
            ))}
          </nav>
        </Modal>
      )}
    </RewardsProvider>
  )
}
