import { motion } from 'motion/react'
import type { ReactNode } from 'react'
import { REGIONS, type Region } from '../domain/regions'

type Pt = [number, number]
// Cada tramo del camino: curva cúbica desde el punto anterior hasta la región.
const START: Pt = [98, 446]
const SPOTS: Record<string, { at: Pt; c1: Pt; c2: Pt; label: Pt }> = {
  forest: { at: [230, 420], c1: [130, 470], c2: [180, 460], label: [240, 488] },
  mountains: { at: [330, 238], c1: [310, 380], c2: [250, 300], label: [318, 280] },
  city: { at: [530, 400], c1: [420, 210], c2: [420, 400], label: [530, 462] },
  library: { at: [690, 226], c1: [640, 400], c2: [600, 260], label: [690, 268] },
  realm: { at: [846, 410], c1: [780, 210], c2: [760, 400], label: [842, 482] },
}

function legs() {
  let from = START
  return REGIONS.map((r) => {
    const s = SPOTS[r.key]!
    const leg = { region: r, from, ...s, d: `M${from} C${s.c1} ${s.c2} ${s.at}` }
    from = s.at
    return leg
  })
}
const LEGS = legs()

/** Punto del camino según los libros terminados, interpolando entre región y región. */
function travelerAt(books: number): Pt {
  let prev = 0
  for (const l of LEGS) {
    if (books <= l.region.books) {
      const t = (books - prev) / (l.region.books - prev)
      const m = 1 - t
      const f = (i: 0 | 1) => m ** 3 * l.from[i] + 3 * m * m * t * l.c1[i] + 3 * m * t * t * l.c2[i] + t ** 3 * l.at[i]
      return [f(0), f(1)]
    }
    prev = l.region.books
  }
  return LEGS.at(-1)!.at
}

const INK = '#4a3320'
const Tree = ({ x, y, s = 1 }: { x: number; y: number; s?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`} stroke={INK} strokeWidth="1.4">
    <path d="M0 0v-12" strokeWidth="3" /><path d="M-14-10L0-34l14 24z" fill="#6f8552" /><path d="M-11-22L0-44l11 22z" fill="#7f9660" /><path d="M0-44l11 22H2z" fill="#4c6039" stroke="none" opacity=".55" />
  </g>
)
const Peak = ({ x, y, w, h }: { x: number; y: number; w: number; h: number }) => (
  <g transform={`translate(${x} ${y})`} stroke={INK} strokeWidth="1.6" strokeLinejoin="round">
    <path d={`M${-w / 2} 0L0 ${-h}L${w / 2} 0z`} fill="#b39a74" /><path d={`M0 ${-h}L${w / 2} 0H${w * 0.06}L${-w * 0.05} ${-h * 0.45}z`} fill="#7d6547" stroke="none" />
    <path d={`M0 ${-h}l${w * 0.15} ${h * 0.3}l${-w * 0.08} ${-h * 0.05}l${-w * 0.07} ${h * 0.09}l${-w * 0.07} ${-h * 0.08}l${-w * 0.08} ${h * 0.04}z`} fill="#f7efdc" strokeWidth="1" />
  </g>
)
const House = ({ x, y, w = 24, h = 20, roof = '#96493a' }: { x: number; y: number; w?: number; h?: number; roof?: string }) => (
  <g transform={`translate(${x} ${y})`} stroke={INK} strokeWidth="1.4" strokeLinejoin="round">
    <path d={`M0 0v${-h}h${w}V0z`} fill="#e3cfa2" /><path d={`M-3 ${-h}L${w / 2} ${-h - w * 0.62}L${w + 3} ${-h}z`} fill={roof} /><path d={`M${w / 2 - 3} 0v-8h6v8z`} fill={INK} stroke="none" />
  </g>
)
const Tower = ({ x, y, w = 18, h = 60, roof = '#4b6170' }: { x: number; y: number; w?: number; h?: number; roof?: string }) => (
  <g transform={`translate(${x} ${y})`} stroke={INK} strokeWidth="1.5" strokeLinejoin="round">
    <path d={`M0 0v${-h}h${w}V0z`} fill="#d8c295" /><path d={`M${w * 0.6} 0v${-h}h${w * 0.4}V0z`} fill="#a88c60" stroke="none" /><path d={`M-4 ${-h}L${w / 2} ${-h - w * 1.5}L${w + 4} ${-h}z`} fill={roof} />
    <path d={`M${w / 2} ${-h * 0.72}v8`} strokeWidth="3" />
  </g>
)

const ART: Record<string, ReactNode> = {
  forest: (
    <>
      {([[166, 398, 0.9], [196, 384, 1.05], [262, 386, 1], [290, 402, 0.9], [150, 426, 1], [180, 420, 1.15], [280, 432, 1.15], [306, 436, 0.85], [252, 456, 1], [210, 370, 0.8], [240, 368, 0.85]] as const).map(([x, y, s]) => <Tree key={`${x}`} x={x} y={y} s={s} />)}
    </>
  ),
  mountains: (
    <>
      <Peak x={262} y={196} w={86} h={74} /><Peak x={400} y={200} w={92} h={84} /><Peak x={330} y={204} w={124} h={124} /><Peak x={290} y={222} w={74} h={54} /><Peak x={376} y={226} w={80} h={56} />
    </>
  ),
  city: (
    <>
      <House x={468} y={372} /><House x={578} y={368} roof="#7b5a36" /><Tower x={522} y={376} h={66} /><House x={494} y={384} w={28} h={24} roof="#7b5a36" /><House x={546} y={384} w={30} h={26} />
      <House x={450} y={398} w={22} h={18} /><House x={590} y={400} w={26} h={20} />
      <path d="M440 420q90 26 184 0v-14q-92 24-184 0z" fill="#c4ab7c" stroke={INK} strokeWidth="1.6" />{Array.from({ length: 10 }, (_, i) => <path key={i} d={`M${448 + i * 18} ${405 + Math.sin((i / 9) * Math.PI) * 12}v-6h8v7`} fill="#c4ab7c" stroke={INK} />)}
    </>
  ),
  library: (
    <g stroke={INK} strokeWidth="1.6" strokeLinejoin="round">
      <Tower x={620} y={204} h={74} w={20} roof="#6c3a4c" /><Tower x={742} y={204} h={74} w={20} roof="#6c3a4c" />
      <path d="M644 204v-58h94v58z" fill="#e3cfa2" /><path d="M636 146l55-36 55 36z" fill="#d8c295" />
      {[652, 668, 706, 722].map((x) => <path key={x} d={`M${x} 204v-54h9v54z`} fill="#f3e7c8" />)}
      <path d="M684 204v-34a7 7 0 0 1 14 0v34z" fill={INK} /><path d="M680 134q6-5 11 0 5-5 11 0v-10q-6-5-11 0-5-5-11 0z" fill="#f7efdc" strokeWidth="1.2" />
      <path d="M636 204h110v6H636zM628 210h126v6H628z" fill="#c4ab7c" /><path d="M668 110a23 23 0 0 1 46 0z" transform="translate(0 6)" fill="#6c3a4c" />
    </g>
  ),
  realm: (
    <g strokeLinejoin="round">
      <path d="M752 424q94-46 188 0z" fill="#a9ad76" stroke={INK} strokeWidth="1.5" />
      <Tower x={776} y={402} h={66} w={20} roof="#a9743c" /><Tower x={896} y={402} h={66} w={20} roof="#a9743c" /><Tower x={806} y={396} h={92} w={20} roof="#96493a" /><Tower x={866} y={396} h={92} w={20} roof="#96493a" />
      <path d="M792 402v-40h108v40z" fill="#d8c295" stroke={INK} strokeWidth="1.6" /><Tower x={832} y={366} h={90} w={28} roof="#96493a" />
      <path d="M834 402v-22a12 12 0 0 1 24 0v22z" fill={INK} /><path d="M846 234v-22l20 7-20 7" fill="#8f332c" stroke={INK} strokeWidth="1.5" />
    </g>
  ),
}

export function AdventureMap({ books, selected, onSelect, animate }: { books: number; selected?: string; onSelect?: (r: Region) => void; animate?: boolean }) {
  const [tx, ty] = travelerAt(books)
  return (
    <svg viewBox="0 0 1000 600" className="block h-auto w-full" role="group" aria-label="Mapa de la aventura del año">
      <defs>
        <radialGradient id="map-paper" cx=".5" cy=".45" r=".75"><stop offset="0" stopColor="#ecdcb4" /><stop offset=".7" stopColor="#dcc391" /><stop offset="1" stopColor="#a98452" /></radialGradient>
        <linearGradient id="map-land" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#dfd0a0" /><stop offset="1" stopColor="#c9ba85" /></linearGradient>
        <pattern id="map-waves" width="44" height="22" patternUnits="userSpaceOnUse"><path d="M4 11q6-6 12 0t12 0" fill="none" stroke="#6d7d78" strokeWidth="1.1" opacity=".45" /></pattern>
        <filter id="map-fog" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="13" /></filter>
        <filter id="map-gray"><feColorMatrix type="saturate" values=".12" /></filter>
      </defs>
      <rect width="1000" height="600" fill="url(#map-paper)" />
      <rect width="1000" height="600" fill="url(#map-waves)" />
      <path d="M58 470c-26-60 20-108 60-140 20-60-10-120 60-170 80-66 200-84 300-62 70 14 110-28 190-32 110-6 200 34 232 110 24 58 0 96 26 150 34 72 14 150-60 186-90 40-170 12-250 24-90 14-150 40-250 26-80-12-120 12-190 2-60-8-100-44-118-94z"
        fill="url(#map-land)" stroke="#7f9490" strokeWidth="16" strokeOpacity=".35" />
      <path d="M58 470c-26-60 20-108 60-140 20-60-10-120 60-170 80-66 200-84 300-62 70 14 110-28 190-32 110-6 200 34 232 110 24 58 0 96 26 150 34 72 14 150-60 186-90 40-170 12-250 24-90 14-150 40-250 26-80-12-120 12-190 2-60-8-100-44-118-94z"
        fill="none" stroke={INK} strokeWidth="2.4" />
      <path d="M398 206c26 70-30 120 6 190 20 40 4 90 12 152" fill="none" stroke="#7f9a9a" strokeWidth="8" strokeLinecap="round" /><path d="M398 206c26 70-30 120 6 190 20 40 4 90 12 152" fill="none" stroke="#c3d0c4" strokeWidth="3" strokeLinecap="round" />

      {LEGS.map((l) => (
        <path key={l.region.key} d={l.d} fill="none" stroke={books >= l.region.books ? '#8f332c' : '#7a6243'} strokeWidth={books >= l.region.books ? 5 : 3.5} strokeDasharray="2 12" strokeLinecap="round" opacity={books >= l.region.books ? 1 : 0.65} />
      ))}
      <g transform={`translate(${START})`} stroke={INK} strokeWidth="1.6" strokeLinejoin="round"><path d="M-20 4L0-26 20 4z" fill="#b98a55" /><path d="M-6 4L0-14 6 4z" fill={INK} /></g>

      {LEGS.map((l) => {
        const open = books >= l.region.books
        const [x, y] = l.at
        const act = () => onSelect?.(l.region)
        return (
          <g key={l.region.key} role={onSelect ? 'button' : undefined} tabIndex={onSelect ? 0 : undefined} aria-pressed={onSelect ? selected === l.region.key : undefined}
            aria-label={`${l.region.name}: ${open ? 'desbloqueada' : `bloqueada, requiere ${l.region.books} libros`}`}
            onClick={act} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act() } }} className={onSelect ? 'cursor-pointer outline-offset-4' : undefined}>
            <g filter={open ? undefined : 'url(#map-gray)'} opacity={open ? 1 : 0.42}>{ART[l.region.key]}</g>
            {!open && <g filter="url(#map-fog)" fill="#efe4c6" opacity=".8"><ellipse cx={x - 28} cy={y - 34} rx="56" ry="20" /><ellipse cx={x + 38} cy={y - 62} rx="50" ry="17" /></g>}
            <g transform={`translate(${l.label})`}>
              {/* Cinta con el nombre */}
              <path d={`M${-l.region.name.length * 4.9 - 16} -16h${l.region.name.length * 9.8 + 32}l-9 15 9 15H${-l.region.name.length * 4.9 - 16}l9-15z`} fill={open ? '#8f332c' : '#6b5940'} stroke={selected === l.region.key ? '#fff3cf' : INK} strokeWidth={selected === l.region.key ? 3 : 1.5} />
              <text textAnchor="middle" y="5" fontSize="15" fontWeight="600" fill="#f7ecd0" style={{ fontFamily: 'var(--font-display)' }}>{l.region.name}</text>
            </g>
            {!open && (
              <g transform={`translate(${x} ${y - 46})`}><circle r="17" fill="#3a2a1b" stroke="#d8c295" strokeWidth="1.5" /><path d="M-6-1v-4a6 6 0 0 1 12 0v4" fill="none" stroke="#ecdcb4" strokeWidth="2.4" /><rect x="-8" y="-1" width="16" height="11" rx="1.5" fill="#ecdcb4" /></g>
            )}
          </g>
        )
      })}

      <g transform="translate(905 108)" stroke={INK} strokeWidth="1.3"><circle r="36" fill="#e6d5aa" /><circle r="30" fill="none" />
        <path d="M0-44L8-8 44 0 8 8 0 44-8 8-44 0-8-8z" fill="#c4a469" /><path d="M0-44L8-8 0 0zM44 0L8 8 0 0zM0 44L-8 8 0 0zM-44 0l36-8 8 8z" fill={INK} /><text y="-50" textAnchor="middle" fontSize="16" stroke="none" fill={INK} style={{ fontFamily: 'var(--font-display)' }}>N</text></g>

      <motion.g initial={false} animate={{ x: tx, y: ty }} transition={{ duration: animate ? 1.2 : 0 }}>
        <ellipse cy="2" rx="13" ry="4" fill="#0004" />
        <path d="M0 0c-16-18-17-24-17-29a17 17 0 0 1 34 0c0 5-1 11-17 29z" fill="#d3a550" stroke="#3a2411" strokeWidth="2.2" />
        <path d="M-9-33q5-3 9 1 4-4 9-1v10q-5-3-9 1-4-4-9-1z" fill="#fbf2da" stroke="#3a2411" strokeWidth="1.4" />
      </motion.g>
      <rect x="7" y="7" width="986" height="586" fill="none" stroke={INK} strokeWidth="2.5" /><rect x="14" y="14" width="972" height="572" fill="none" stroke={INK} strokeWidth="1" />
    </svg>
  )
}
