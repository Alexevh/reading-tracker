import { useId } from 'react'
import { AVATAR_STAGES, avatarStage } from '../domain/levels'

const FRAME = (level: number) => (level >= 9 ? ['#f0cd7c', '#a87a2c'] : level >= 7 ? ['#d9d6cd', '#7d7a73'] : level >= 4 ? ['#d08a5e', '#7a4226'] : level >= 2 ? ['#b98850', '#5f4222'] : ['#6d5436', '#3a2b1a'])

const ROBES = [
  { main: '#8b7350', dark: '#665238', trim: '#4e3d28', under: '#cdbb94' },
  { main: '#46563f', dark: '#2f3c2b', trim: '#8a6534', under: '#a48c62' },
  { main: '#6a3029', dark: '#48201b', trim: '#c79a4e', under: '#d9c8a0' },
  { main: '#2e4153', dark: '#1d2b39', trim: '#d6ab58', under: '#8f7b58' },
  { main: '#2c2336', dark: '#1a1422', trim: '#efc86f', under: '#7a3029' },
] as const

/** Lector que baja la vista al libro. La ropa, el entorno y los objetos cambian con el nivel. */
export function Avatar({ level, className }: { level: number; className?: string }) {
  const uid = useId()
  const stage = avatarStage(level)
  const r = ROBES[stage - 1]!
  const [f1, f2] = FRAME(level) as [string, string]
  const u = (n: string) => `url(#${uid}${n})`
  const hair = stage >= 5 ? '#d9d3c6' : stage === 4 ? '#8d857a' : '#3b2618'
  const arch = 'M20 290V110a100 96 0 0 1 200 0v180z'
  return (
    <svg viewBox="0 0 240 300" className={className} role="img" aria-label={`Personaje en etapa ${AVATAR_STAGES[stage - 1]!.name}, nivel ${level}`}>
      <defs>
        <radialGradient id={`${uid}glow`} cx=".5" cy=".62" r=".62">
          <stop offset="0" stopColor={stage === 5 ? '#c98f3a' : '#9a6428'} /><stop offset=".55" stopColor="#4a2f17" /><stop offset="1" stopColor="#17100a" />
        </radialGradient>
        <linearGradient id={`${uid}frame`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={f1} /><stop offset=".5" stopColor={f2} /><stop offset="1" stopColor={f1} /></linearGradient>
        <linearGradient id={`${uid}robe`} x1="0" x2="1"><stop offset="0" stopColor={r.main} /><stop offset="1" stopColor={r.dark} /></linearGradient>
        <linearGradient id={`${uid}skin`} x1="0" x2="1"><stop offset="0" stopColor="#dba97d" /><stop offset="1" stopColor="#9d6a45" /></linearGradient>
        <radialGradient id={`${uid}light`}><stop offset="0" stopColor="#ffe2a0" stopOpacity=".95" /><stop offset="1" stopColor="#ffb54d" stopOpacity="0" /></radialGradient>
        <clipPath id={`${uid}clip`}><path d={arch} /></clipPath>
      </defs>
      <g clipPath={u('clip')}>
        <rect width="240" height="300" fill={u('glow')} />
        {stage >= 3 && <Shelves rich={stage >= 4} />}
        {stage === 2 && <path d="M0 175l40-46 26 30 34-52 40 58 28-32 52 60v110H0z" fill="#1c140d" opacity=".65" />}
        {stage === 5 && (
          <g fill="none" stroke="#efc86f">
            <circle cx="120" cy="96" r="58" strokeWidth="1.5" opacity=".7" /><circle cx="120" cy="96" r="65" strokeWidth=".8" strokeDasharray="3 7" opacity=".9" />
            {level >= 10 && Array.from({ length: 16 }, (_, i) => <path key={i} d="M120 25v-13" strokeWidth="2" transform={`rotate(${i * 22.5} 120 96)`} opacity=".85" />)}
          </g>
        )}

        {/* Detrás del cuerpo */}
        {stage === 1 && <path d="M66 176q54-34 108 0l8 74H58z" fill="#5c3f22" />}
        {stage >= 4 && <path d="M88 140C44 152 26 214 14 300h212c-12-86-30-148-74-160z" fill={r.dark} stroke={r.trim} strokeWidth="2.5" />}
        {stage === 5 && <path d="M82 158q-14-40 10-58l16 48zM158 158q14-40-10-58l-16 48z" fill={r.main} stroke={r.trim} strokeWidth="2" />}

        {/* Cuerpo */}
        <path d="M107 128h26v30h-26z" fill="#a8744c" />
        <path d="M107 138q13 9 26 0v-4h-26z" fill="#7b5032" opacity=".6" />
        <path d="M46 300c2-78 18-128 62-146q12 10 24 0c44 18 60 68 62 146z" fill={u('robe')} />
        <path d="M106 154q14 12 28 0l-14 50z" fill={r.under} />
        <path d="M106 154l14 50 14-50" fill="none" stroke={r.trim} strokeWidth={stage >= 3 ? 4 : 2.5} strokeLinejoin="round" />
        <path d="M70 216q-6 40-8 84M170 216q6 40 8 84M120 206v90" stroke="#0005" strokeWidth="2" fill="none" />

        {stage === 1 && <path d="M82 166l10 134M158 166l-10 134" stroke="#4a3019" strokeWidth="8" />}
        {stage === 2 && (
          <>
            <path d="M74 176c8-24 26-32 46-22 20-10 38-2 46 22-14 16-30 14-46 4-16 10-32 12-46-4z" fill="#38462f" stroke="#26311f" strokeWidth="1.5" />
            <circle cx="120" cy="178" r="6.5" fill="#c79a4e" stroke="#6b4a1e" strokeWidth="1.5" />
          </>
        )}
        {stage === 3 && <path d="M88 162q-10 60-8 138h14q-2-80 8-142zM152 162q10 60 8 138h-14q2-80-8-142z" fill="#8a4a35" stroke={r.trim} strokeWidth="1.5" />}
        {stage >= 4 && (
          <>
            <path d="M88 158q32 60 64 0" fill="none" stroke={r.trim} strokeWidth="2.5" />
            <path d="M120 180l7 9-7 10-7-10z" fill={stage === 5 ? '#b9413a' : '#7fa3a0'} stroke={r.trim} strokeWidth="2" />
          </>
        )}
        {stage === 5 && [0, 1, 2].map((i) => <path key={i} d={`M${62 + i * 3} ${216 + i * 16}l9-5M${178 - i * 3} ${216 + i * 16}l-9-5`} stroke={r.trim} strokeWidth="3" strokeLinecap="round" />)}

        {/* Cabeza */}
        <path d={stage >= 4 ? 'M88 100q-8 44 6 58l14-20h24l14 20q14-14 6-58z' : 'M90 96q-5 26 6 36h48q11-10 6-36z'} fill={hair} />
        <path d="M95 92c0-24 50-24 50 0v18c0 18-14 31-25 31s-25-13-25-31z" fill={u('skin')} />
        <path d="M120 141c11 0 25-13 25-31V92c0-10-9-15-17-17 5 22 4 44-8 66z" fill="#7a4d30" opacity=".28" />
        <path d="M102 107q6 5 12 0M126 107q6 5 12 0" stroke="#3a2216" strokeWidth="2" fill="none" strokeLinecap="round" />
        <path d="M101 99q6-4 13-1M126 98q7-3 13 1" stroke={hair} strokeWidth="2.6" fill="none" strokeLinecap="round" />
        <path d="M120 105q-1 9-4 12 3 2 6 1" stroke="#7a4d30" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        <path d="M113 127q7 3 14 0" stroke="#7a3f2c" strokeWidth="2" fill="none" strokeLinecap="round" />
        <path d={stage >= 4 ? 'M91 104c-6-46 64-46 58 0-4-18-14-24-29-24s-25 6-29 24z' : 'M91 102c-5-42 63-46 58 0-3-12-8-19-16-21-12 7-28 6-36 4-3 4-5 10-6 17z'} fill={hair} />
        {stage === 3 && <path d="M88 82q32-16 64 0l-3-16q-29-15-58 0z" fill="#48201b" stroke="#c79a4e" strokeWidth="1.8" />}
        {stage === 3 && <path d="M146 96c12-14 18-32 16-44-10 8-18 24-19 40z" fill="#e8dcc0" stroke="#8d7a55" />}
        {stage === 4 && <path d="M91 91q29-13 58 0" stroke="#d6ab58" strokeWidth="3" fill="none" />}
        {stage === 5 && <path d="M90 90q30-13 60 0l1-13-10 5-6-12-9 9-6-15-6 15-9-9-6 12-10-5z" fill="#efc86f" stroke="#91651f" strokeWidth="1.5" strokeLinejoin="round" />}

        {/* Objetos */}
        {stage === 2 && (
          <g>
            <circle cx="50" cy="216" r="46" fill={u('light')} />
            <path d="M50 178v14" stroke="#c79a4e" strokeWidth="2.5" /><path d="M39 194h22l4 8v28H35v-28z" fill="#ffd98a" stroke="#6b4a1e" strokeWidth="3" /><path d="M50 210q6 8 0 14-6-6 0-14z" fill="#d9702c" /><path d="M36 194q14-14 28 0z" fill="#6b4a1e" />
          </g>
        )}
        {stage === 3 && (
          <g stroke="#1a0f08" strokeWidth="1">
            <path d="M22 262h44v12H22z" fill="#2f4a3a" /><path d="M26 250h40v12H26z" fill="#7a4a22" /><path d="M23 239h38v11H23z" fill="#2d3d52" />
            <path d="M190 252h20l4 22h-28z" fill="#14202b" /><path d="M203 252c-3-24 4-42 14-54 3 20-2 40-11 54z" fill="#eadfc4" />
          </g>
        )}
        {stage === 5 && (
          <g>
            <circle cx="201" cy="112" r="38" fill={u('light')} />
            <path d="M201 122v178" stroke="#5b3d22" strokeWidth="7" /><path d="M201 122v178" stroke="#a9743c" strokeWidth="2" />
            <path d="M186 124q-6-26 15-38 21 12 15 38-6-10-15-10t-15 10z" fill="none" stroke="#efc86f" strokeWidth="4" />
            <path d="M201 94l8 12-8 13-8-13z" fill="#fff0c4" stroke="#c98f3a" />
            <path d="M30 120l14-7 5 13-14 6zM44 74l11 3-3 13-12-3zM182 58l12-6 5 11-12 6z" fill="#ecdfbf" opacity=".9" />
          </g>
        )}

        {/* Libro y manos */}
        <ellipse cx="120" cy="240" rx="62" ry="30" fill={u('light')} opacity=".55" />
        <path d="M68 238q28-14 52 4 24-18 52-4v42q-28-12-52 4-24-16-52-4z" fill={stage >= 4 ? '#7a2f28' : '#5a3b1e'} stroke="#1a0f08" strokeWidth="1.5" />
        <path d="M73 234q26-11 47 6v40q-23-14-47-5zM167 234q-26-11-47 6v40q23-14 47-5z" fill="#efe2c0" />
        <path d="M81 244q16-5 31 4M81 253q16-5 31 4M81 262q16-5 31 4M159 244q-16-5-31 4M159 253q-16-5-31 4M159 262q-16-5-31 4" stroke="#8d7a55" strokeWidth="1.4" fill="none" />
        <path d="M46 270c2-14 12-22 22-22l10 4q4 6-2 9l-6 2 2 16-20 10zM194 270c-2-14-12-22-22-22l-10 4q-4 6 2 9l6 2-2 16 20 10z" fill={u('skin')} />
        <path d="M34 300q2-28 18-38l20 26-4 12zM206 300q-2-28-18-38l-20 26 4 12z" fill={r.main} stroke={r.trim} strokeWidth="2" />
      </g>
      <path d={arch} fill="none" stroke={u('frame')} strokeWidth="8" />
      <path d="M27 283V110a93 89 0 0 1 186 0v173z" fill="none" stroke={f1} strokeWidth="1" opacity=".6" />
      {level >= 4 && <path d="M120 4l7 10-7 10-7-10z" fill={f1} stroke={f2} strokeWidth="1.5" />}
      {level >= 9 && <path d="M20 290l-9-9 9-9 9 9zM220 290l-9-9 9-9 9 9z" fill={f1} stroke={f2} strokeWidth="1.5" />}
    </svg>
  )
}

function Shelves({ rich }: { rich: boolean }) {
  const colors = ['#5a2a22', '#2c4034', '#5a3f22', '#28364a', '#6b4a26', '#43283d']
  return (
    <g opacity={rich ? 0.95 : 0.6}>
      {[62, 112, 162, 212].map((y, row) => (
        <g key={y}>
          {Array.from({ length: 24 }, (_, i) => {
            const h = 24 + ((i * 7 + row * 5) % 12)
            return <rect key={i} x={i * 10} y={y - h} width={8.6} height={h} fill={colors[(i * 5 + row * 3) % 6]} />
          })}
          <rect y={y} width="240" height="5" fill="#2b1b0e" />
        </g>
      ))}
      <rect width="240" height="300" fill="#120b06" opacity={rich ? 0.35 : 0.5} />
    </g>
  )
}
