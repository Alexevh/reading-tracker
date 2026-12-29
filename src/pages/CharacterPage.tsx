import { useLiveQuery } from 'dexie-react-hooks'
import { Award, Check, Lock, Pencil } from 'lucide-react'
import { useState } from 'react'
import { Avatar } from '../components/Avatar'
import { Bar, Button, cx, Field, Modal, num, PageHeader, Panel, plural, useFeedback } from '../components/ui'
import { saveProfile, UserError } from '../db/actions'
import { db } from '../db/db'
import { shortDate } from '../domain/dates'
import { ACHIEVEMENTS, ATTRIBUTES, type Attributes } from '../domain/engine'
import { AVATAR_STAGES, avatarStage, LEVELS } from '../domain/levels'
import type { XpKind } from '../domain/schema'
import { useLibrary } from '../state/library'

const KIND: Record<XpKind, string> = { daily: 'Lectura diaria', finish: 'Libro terminado', backlog: 'Libro pendiente', streak: 'Racha', mission: 'Misión' }

export function CharacterPage() {
  const { chronicle: c, profile, year, engine } = useLibrary()
  const { attempt } = useFeedback()
  const [name, setName] = useState<string>()
  const level = c.level.current
  const unlocked = new Map(c.achievements.map((a) => [a.key, a.unlockedOn]))
  return (
    <>
      <PageHeader title="Mi personaje" lead={`Tu historia en ${year}. Cada año empieza de nuevo como Aprendiz.`} />
      <div className="grid items-start gap-6 lg:grid-cols-[20rem_1fr]">
        <div className="text-center">
          <Avatar level={level.level} className="mx-auto w-60 lg:w-72" />
          <p className="mt-4 inline-flex items-center font-body text-lg">{profile.name}<button type="button" aria-label="Cambiar nombre" title="Cambiar nombre" className="grid size-11 place-items-center text-dust hover:text-parchment" onClick={() => setName(profile.name)}><Pencil size={15} /></button></p>
          <p className="font-display text-2xl font-semibold text-gold">{level.name}</p>
          <p className="mt-1 text-sm text-dust">Nivel {level.level}, {num(c.xp)} XP</p>
          <Bar value={c.level.percent} label="Progreso al próximo nivel" tone="bg-gold" className="mt-3" />
          {c.level.next && <p className="mt-1.5 text-sm text-dust">{num(c.level.missing)} XP para {c.level.next.name}</p>}
        </div>
        <div className="min-w-0 space-y-6">
          <Panel title="Atributos">
            <div className="grid items-center gap-6 md:grid-cols-[15rem_1fr]">
              <Radar values={c.attributes} />
              <ul className="space-y-4">{ATTRIBUTES.map((a) => <li key={a.key}><p className="flex justify-between"><span className="font-display">{a.name}</span><span className="tabular-nums">{c.attributes[a.key]}</span></p><Bar value={c.attributes[a.key]} label={a.name} className="my-1.5" /><p className="text-xs text-dust">{a.about} {a.how}</p></li>)}</ul>
            </div>
          </Panel>
          <Panel title="Rachas"><dl className="grid grid-cols-3 gap-4">{[['Actual', engine.streak.current], [`Mejor de ${year}`, c.bestStreak], ['Mejor histórica', engine.streak.best]].map(([k, v]) => <div key={k}><dt className="text-sm text-dust">{k}</dt><dd className="text-xl font-semibold">{plural(Number(v), 'día')}</dd></div>)}</dl></Panel>
        </div>
      </div>

      <h2 className="mt-10 mb-4 text-xl font-semibold">Etapas</h2>
      <ol className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5">{AVATAR_STAGES.map((s) => { const on = avatarStage(level.level) >= s.stage; return <li key={s.stage} className="text-center"><div className={cx(!on && 'opacity-35 grayscale')}><Avatar level={s.from} /></div><p className="mt-2 font-display text-sm">{s.name}</p><p className="text-xs text-dust">{on ? 'Desbloqueada' : `Desde el nivel ${s.from}`}</p></li> })}</ol>

      <div className="mt-10 grid items-start gap-6 lg:grid-cols-2">
        <Panel title="Niveles">
          <ol className="divide-y divide-grain">{LEVELS.map((l) => { const on = level.level >= l.level; return <li key={l.level} aria-current={l.level === level.level || undefined} className={cx('flex items-center gap-3 py-2.5', !on && 'text-dust')}><span className={cx('grid size-8 shrink-0 place-items-center rounded-full border text-sm', on ? 'border-gold text-gold' : 'border-grain')}>{l.level}</span><div className="min-w-0 flex-1"><p className={cx('font-display', l.level === level.level && 'text-gold')}>{l.name}</p><p className="text-xs text-dust">{l.reward}</p></div><span className="text-sm tabular-nums">{num(l.xp)} XP</span>{on ? <Check size={16} className="text-sage" aria-label="Alcanzado" /> : <Lock size={14} aria-label="Bloqueado" />}</li> })}</ol>
        </Panel>
        <Panel title="Logros" action={<span className="text-sm text-dust">{unlocked.size} de {ACHIEVEMENTS.length}</span>}>
          <ul className="space-y-3">{ACHIEVEMENTS.map((a) => { const on = unlocked.get(a.key); return <li key={a.key} className={cx('flex gap-3', !on && 'opacity-65')}><Award className={cx('mt-0.5 shrink-0', on ? 'text-gold' : 'text-dust')} size={20} /><div><p className="font-body font-medium">{a.name}</p><p className="text-sm text-dust">{a.description}{on && ` ${shortDate(on)}.`}</p></div></li> })}</ul>
        </Panel>
      </div>
      <div className="mt-6"><XpHistory year={year} /></div>

      {name !== undefined && (
        <Modal title="Nombre del personaje" onClose={() => setName(undefined)}>
          <form onSubmit={(e) => { e.preventDefault(); void attempt(async () => { if (!name.trim()) throw new UserError('Escribí un nombre.'); await saveProfile({ name: name.trim() }); setName(undefined) }) }}>
            <Field label="Nombre">{(id) => <input id={id} className="field" autoFocus maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
            <div className="mt-5 flex justify-end gap-2"><Button onClick={() => setName(undefined)}>Cancelar</Button><Button type="submit" variant="primary">Guardar</Button></div>
          </form>
        </Modal>
      )}
    </>
  )
}

function Radar({ values }: { values: Attributes }) {
  const at = (i: number, r: number) => { const a = (i / 5) * 2 * Math.PI - Math.PI / 2; return [130 + Math.cos(a) * r, 120 + Math.sin(a) * r] as const }
  const ring = (r: number) => ATTRIBUTES.map((_, i) => at(i, r).join(',')).join(' ')
  return (
    <svg viewBox="0 0 260 240" className="mx-auto w-full max-w-64" role="img" aria-label={ATTRIBUTES.map((a) => `${a.name} ${values[a.key]}`).join(', ')}>
      {[20, 40, 60, 80].map((r) => <polygon key={r} points={ring(r)} fill="none" stroke="#4b3927" />)}
      {ATTRIBUTES.map((a, i) => { const [x, y] = at(i, 80); const [tx, ty] = at(i, 98); return <g key={a.key}><path d={`M130 120L${x} ${y}`} stroke="#4b3927" /><text x={tx} y={ty + 4} textAnchor={Math.abs(tx - 130) < 8 ? 'middle' : tx > 130 ? (i === 1 ? 'end' : 'middle') : i === 4 ? 'start' : 'middle'} dx={i === 1 ? 36 : i === 4 ? -36 : 0} dy={i === 1 || i === 4 ? -8 : 0} fontSize="11" fill="#b9a688">{a.name}</text></g> })}
      <polygon points={ATTRIBUTES.map((a, i) => at(i, Math.max(2, values[a.key] * 0.8)).join(',')).join(' ')} fill="#d3a550" fillOpacity=".25" stroke="#d3a550" strokeWidth="2" strokeLinejoin="round" />
      {ATTRIBUTES.map((a, i) => { const [x, y] = at(i, Math.max(2, values[a.key] * 0.8)); return <circle key={a.key} cx={x} cy={y} r="4" fill="#d3a550" stroke="#211912" strokeWidth="2" /> })}
    </svg>
  )
}

/** Libro de movimientos tal como está guardado, con correcciones incluidas. */
function XpHistory({ year }: { year: number }) {
  const rows = useLiveQuery(() => db.xpTransactions.where('year').equals(year).toArray(), [year]) ?? []
  const [kind, setKind] = useState<XpKind | ''>('')
  const [limit, setLimit] = useState(15)
  const list = rows.filter((r) => !kind || r.kind === kind).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))
  return (
    <Panel title="Historial de XP" action={<select aria-label="Origen de los XP" className="field w-auto" value={kind} onChange={(e) => setKind(e.target.value as XpKind | '')}><option value="">Todos los orígenes</option>{Object.entries(KIND).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>}>
      {!list.length ? <p className="font-body text-dust">Todavía no hay movimientos.</p> : (
        <>
          <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="text-dust"><tr><th className="py-2 pr-4 font-normal">Fecha</th><th className="pr-4 font-normal">Origen</th><th className="pr-4 font-normal">Detalle</th><th className="text-right font-normal">XP</th></tr></thead>
            <tbody className="divide-y divide-grain">{list.slice(0, limit).map((t) => <tr key={t.id}><td className="py-2 pr-4 whitespace-nowrap">{shortDate(t.date)}</td><td className="pr-4 whitespace-nowrap">{KIND[t.kind]}</td><td className="pr-4">{t.description}{t.updatedAt !== t.createdAt && <span className="ml-2 text-xs text-dust">(recalculado)</span>}</td><td className="text-right tabular-nums">+{t.amount}</td></tr>)}</tbody>
          </table></div>
          <div className="mt-3 flex items-center justify-between text-sm text-dust"><span>Total: {num(list.reduce((s, t) => s + t.amount, 0))} XP</span>{list.length > limit && <Button variant="ghost" onClick={() => setLimit(limit + 50)}>Ver más</Button>}</div>
        </>
      )}
    </Panel>
  )
}
