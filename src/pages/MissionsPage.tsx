import { Check } from 'lucide-react'
import { Bar, cx, num, PageHeader, Panel, Switch, useFeedback } from '../components/ui'
import { toggleMission } from '../db/actions'
import { shortDate } from '../domain/dates'
import { CADENCE_LABEL, isEnabledOn, MISSIONS, periodOf, type Cadence, type MissionDef } from '../domain/missions'
import { useLibrary } from '../state/library'

export interface MissionItem { mission: MissionDef; value: number; done: boolean; enabled: boolean }

/** Estado de cada misión en el período en curso. */
export function useMissions(): MissionItem[] {
  const { engine, facts, today } = useLibrary()
  return MISSIONS.map((mission) => {
    const period = periodOf(mission.cadence, today)
    const p = engine.missions.find((x) => x.mission.id === mission.id && x.period === period)
    const pref = facts.missions.find((m) => m.id === mission.id)
    // El último cambio es la elección actual, aunque rija desde mañana.
    const last = pref?.changes.at(-1)
    return { mission, value: p?.value ?? 0, done: !!p?.completedOn && isEnabledOn(pref, p.completedOn), enabled: last?.enabled ?? true }
  })
}

export function MissionRow({ item, onToggle }: { item: MissionItem; onToggle?: (v: boolean) => void }) {
  const { mission: m, done, enabled } = item
  const value = Math.min(item.value, m.target)
  return (
    <li className={cx('flex items-center gap-3', !enabled && !done && 'opacity-60')}>
      <span aria-hidden className={cx('grid size-9 shrink-0 rotate-45 place-items-center border', done ? 'border-gold bg-gold text-ink' : 'border-[#6a5238]')}><span className="-rotate-45">{done ? <Check size={18} /> : <span className="text-xs text-dust">{m.cadence === 'daily' ? 'D' : m.cadence === 'weekly' ? 'S' : 'M'}</span>}</span></span>
      <div className="ml-1 min-w-0 flex-1">
        <p className="flex justify-between gap-3"><span className="font-body font-medium">{m.title}</span><span className="shrink-0 text-sm text-gold">{done ? 'Cumplida' : `+${m.xp} XP`}</span></p>
        <p className="text-sm text-dust">{m.description}</p>
        {!done && enabled && <div className="mt-2 flex items-center gap-3"><Bar value={(value / m.target) * 100} label={m.title} className="flex-1" /><span className="text-xs text-dust tabular-nums">{value} / {m.target} {m.unit}</span></div>}
      </div>
      {onToggle && <Switch checked={enabled} label={`Activar «${m.title}»`} onChange={onToggle} />}
    </li>
  )
}

export function MissionsPage() {
  const items = useMissions()
  const { chronicle, year } = useLibrary()
  const { attempt } = useFeedback()
  const won = chronicle.transactions.filter((t) => t.kind === 'mission')
  return (
    <>
      <PageHeader title="Misiones" lead="Pequeños desafíos opcionales. No cumplirlos no quita nada, y apagar uno conserva lo que ya te dio." />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        {(Object.keys(CADENCE_LABEL) as Cadence[]).map((c) => (
          <Panel key={c} title={CADENCE_LABEL[c]}>
            <ul className="space-y-5">{items.filter((i) => i.mission.cadence === c).map((i) => <MissionRow key={i.mission.id} item={i} onToggle={(v) => void attempt(() => toggleMission(i.mission.id, v))} />)}</ul>
          </Panel>
        ))}
        <Panel title={`Cumplidas en ${year}`} action={won.length > 0 && <span className="text-sm text-dust">{won.length} misiones, {num(won.reduce((t, x) => t + x.amount, 0))} XP</span>}>
          {won.length ? (
            <ul className="divide-y divide-grain text-sm">{won.slice(-12).reverse().map((t) => <li key={t.id} className="flex justify-between gap-3 py-2"><span>{t.description.replace('Misión: ', '')}</span><span className="shrink-0 text-dust">{shortDate(t.date)} · +{t.amount}</span></li>)}</ul>
          ) : <p className="font-body text-dust">Las misiones se marcan solas cuando registrás una lectura.</p>}
        </Panel>
      </div>
    </>
  )
}
