import { motion } from 'motion/react'
import { useId } from 'react'
import dayUrl from '../assets/mapa/dia.webp'
import isla from '../assets/mapa/isla.json'
import nightUrl from '../assets/mapa/noche.webp'
import { splitPath, type Point as Pt } from '../domain/path'
import { REGIONS, type Region } from '../domain/regions'

const W = 1000
const H = 560
const LEGS = isla.legs as unknown as Record<string, Pt[]>
const CENTERS = isla.centers as unknown as Record<string, Pt>
/** Lugar del rótulo y radio de tierra que se ilumina al desbloquear cada región. */
const LOOK: Record<string, { label: Pt; light: number }> = {
  forest: { label: [262, 428], light: 165 },
  mountains: { label: [322, 58], light: 190 },
  city: { label: [548, 374], light: 170 },
  library: { label: [709, 84], light: 175 },
  realm: { label: [858, 356], light: 190 },
}

const line = (pts: Pt[]) => `M${pts.map((p) => p.join(' ')).join('L')}`

interface Props {
  books: number
  selected?: string
  onSelect?: (r: Region) => void
  animate?: boolean
  /** Sin rótulos, para verlo en chico. */
  compact?: boolean
}

export function AdventureMap({ books, selected, onSelect, animate, compact }: Props) {
  const uid = useId()
  const url = (n: string) => `url(#${uid}${n})`
  const { done, rest, here } = splitPath(LEGS, books)
  const complete = books >= REGIONS.at(-1)!.books
  const t = { duration: animate ? 1.2 : 0 }

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full bg-[#071420]" role="group" aria-label="Mapa de la aventura del año">
      <defs>
        <radialGradient id={`${uid}light`}><stop offset="0" stopColor="#fff" /><stop offset=".55" stopColor="#fff" stopOpacity=".95" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></radialGradient>
        <radialGradient id={`${uid}mist`}><stop offset="0" stopColor="#a9bccb" stopOpacity=".5" /><stop offset=".5" stopColor="#8fa5b7" stopOpacity=".26" /><stop offset="1" stopColor="#8fa5b7" stopOpacity="0" /></radialGradient>
        <radialGradient id={`${uid}edge`} cx=".5" cy=".5" r=".72"><stop offset=".66" stopColor="#0a0604" stopOpacity="0" /><stop offset="1" stopColor="#0a0604" stopOpacity=".72" /></radialGradient>
        <linearGradient id={`${uid}gold`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f3d58c" /><stop offset="1" stopColor="#b5803a" /></linearGradient>
        <mask id={`${uid}lit`} maskUnits="userSpaceOnUse" x="0" y="0" width={W} height={H}>
          {complete ? <rect width={W} height={H} fill="#fff" /> : (
            <>
              {REGIONS.filter((r) => books >= r.books).map((r) => {
                const [x, y] = CENTERS[r.key]!
                const rad = LOOK[r.key]!.light
                return <motion.ellipse key={r.key} cx={x} cy={y + 14} rx={rad} ry={rad * 0.8} fill={url('light')} initial={animate ? { opacity: 0 } : false} animate={{ opacity: 1 }} transition={t} />
              })}
              <motion.g initial={false} animate={{ x: here[0], y: here[1] }} transition={t}><ellipse rx="82" ry="62" fill={url('light')} /></motion.g>
            </>
          )}
        </mask>
      </defs>

      <image href={nightUrl} width={W} height={H} preserveAspectRatio="xMidYMid slice" />
      <image href={dayUrl} width={W} height={H} preserveAspectRatio="xMidYMid slice" mask={url('lit')} />

      {/* Niebla sobre lo que falta descubrir */}
      {REGIONS.filter((r) => books < r.books).map((r, i) => {
        const [x, y] = CENTERS[r.key]!
        return (
          <motion.g key={r.key} aria-hidden animate={animate ? { x: [0, i % 2 ? -14 : 14, 0] } : undefined} transition={{ duration: 18 + i * 3, repeat: Infinity, ease: 'easeInOut' }}>
            <ellipse cx={x - 34} cy={y + 22} rx="92" ry="25" fill={url('mist')} /><ellipse cx={x + 40} cy={y - 6} rx="84" ry="21" fill={url('mist')} /><ellipse cx={x + 4} cy={y + 44} rx="112" ry="22" fill={url('mist')} />
          </motion.g>
        )
      })}
      <rect width={W} height={H} fill={url('edge')} pointerEvents="none" />

      <g fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {rest.length > 1 && <path d={line(rest)} stroke="#f1e6cd" strokeWidth="2.6" strokeDasharray=".1 8" opacity=".6" />}
        <path d={line(done)} stroke="#2a1508" strokeWidth="7" strokeDasharray=".1 9.5" opacity=".75" />
        <path d={line(done)} stroke="#ffd166" strokeWidth="4.4" strokeDasharray=".1 9.5" />
      </g>

      {REGIONS.map((r) => {
        const open = books >= r.books
        const [x, y] = CENTERS[r.key]!
        const { label, light } = LOOK[r.key]!
        const w = r.name.length * 4.9 + 15
        const on = selected === r.key
        return (
          <g key={r.key} role={onSelect ? 'button' : undefined} tabIndex={onSelect ? 0 : undefined} aria-pressed={onSelect ? on : undefined}
            aria-label={`${r.name}: ${open ? 'desbloqueada' : `bloqueada, requiere ${r.books} libros`}`} onClick={() => onSelect?.(r)}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect?.(r) } }} className={onSelect ? 'group cursor-pointer outline-none' : undefined}>
            <ellipse cx={x} cy={y + 10} rx={light * 0.5} ry={light * 0.42} fill="transparent" />
            {!open && (
              <g transform={`translate(${x} ${y + 6})${compact ? ' scale(1.7)' : ''}`}>
                <circle r="15" fill="#1a120c" fillOpacity=".88" stroke={url('gold')} strokeWidth="1.6" /><path d="M-4.6-1v-3a4.6 4.6 0 0 1 9.2 0v3" fill="none" stroke="#f0cd7c" strokeWidth="2" /><rect x="-6.4" y="-1" width="12.8" height="8.8" rx="1.4" fill="#f0cd7c" />
              </g>
            )}
            {!compact && (
              <g transform={`translate(${label})`}>
                <path d={`M${-w - 11} -9h16v23h-16l6-11.500zM${w + 11} -9h-16v23h16l-6-11.500z`} fill={open ? '#5c1f1a' : '#1e1711'} />
                <rect x={-w} y="-14" width={w * 2} height="24" rx="2" fill={open ? '#8f332c' : '#33281d'} stroke={on ? '#fff0c4' : open ? '#e0b45c' : '#8a6f48'} strokeWidth={on ? 2.4 : 1.2} className="group-focus-visible:stroke-white group-focus-visible:stroke-3" />
                <text textAnchor="middle" y="3" fontSize="14" fontWeight="600" fill={open ? '#fdf1d3' : '#d9c7a4'} style={{ fontFamily: 'var(--font-display)' }}>{r.name}</text>
              </g>
            )}
          </g>
        )
      })}

      <motion.g initial={false} animate={{ x: here[0], y: here[1] }} transition={t} pointerEvents="none">
        <g transform={compact ? 'scale(1.6)' : undefined}>
          <ellipse cy="1" rx="10" ry="3.4" fill="#000" opacity=".45" />
          <path d="M0 0c-13-15-15-20-15-25a15 15 0 0 1 30 0c0 5-2 10-15 25z" fill={url('gold')} stroke="#2a1508" strokeWidth="1.8" />
          <path d="M-8.500-30q4.500-2.500 8.500 1 4-3.500 8.500-1v9.500q-4.500-2.500-8.500 1-4-3.500-8.500-1z" fill="#fbf2da" stroke="#2a1508" strokeWidth="1.2" /><path d="M0-29v9.500" stroke="#2a1508" strokeWidth="1" />
        </g>
      </motion.g>

      {!compact && (
        <g transform="translate(66 74)" aria-hidden stroke="#e0b45c" strokeWidth="1" opacity=".9">
          <circle r="27" fill="#0b1a26" fillOpacity=".55" /><circle r="22.500" fill="none" opacity=".6" />
          <path d="M0-36L6-6 36 0 6 6 0 36-6 6-36 0-6-6z" fill="#8a6428" /><path d="M0-36L6-6 0 0zM36 0L6 6 0 0zM0 36L-6 6 0 0zM-36 0L-6-6 0 0z" fill="#f3d58c" stroke="none" />
          <text y="-41" textAnchor="middle" fontSize="13" stroke="none" fill="#f3d58c" style={{ fontFamily: 'var(--font-display)' }}>N</text>
        </g>
      )}
      <rect x="6" y="6" width={W - 12} height={H - 12} fill="none" stroke="#d3a550" strokeOpacity=".55" strokeWidth="1.4" />
    </svg>
  )
}
