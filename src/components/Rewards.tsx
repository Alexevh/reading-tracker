import { AnimatePresence, motion } from 'motion/react'
import { BookCheck, Flame, Map as MapIcon, Sparkles } from 'lucide-react'
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Rewards } from '../db/actions'
import { useLibrary } from '../state/library'
import { Avatar } from './Avatar'
import { Button, Modal, plural } from './ui'

interface Celebration { rewards: Rewards; undo?: () => void; key: number }
const Ctx = createContext<(r: Rewards | undefined, undo?: () => void) => void>(() => {})
/** Muestra lo ganado: discreto para el XP, en primer plano solo para los hitos. */
export const useCelebrate = () => useContext(Ctx)

export function RewardsProvider({ children }: { children: ReactNode }) {
  const { settings } = useLibrary()
  const [item, setItem] = useState<Celebration>()
  const celebrate = useCallback((rewards: Rewards | undefined, undo?: () => void) => {
    if (rewards) setItem({ rewards, undo, key: Date.now() })
  }, [])
  const r = item?.rewards
  const big = !!r && (!!r.levelUp || r.finished.length > 0 || r.regions.length > 0)
  const close = () => setItem(undefined)

  useEffect(() => {
    if (!item || big) return
    const t = setTimeout(() => setItem(undefined), 7000)
    return () => clearTimeout(t)
  }, [item, big])

  const motionProps = settings.animations
    ? { initial: { opacity: 0, y: 24 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: 12 }, transition: { duration: 0.35 } }
    : {}

  return (
    <Ctx.Provider value={celebrate}>
      {children}
      <AnimatePresence>
        {item && r && !big && (
          <motion.div key={item.key} {...motionProps} role="status" className="fixed inset-x-3 bottom-24 z-40 mx-auto max-w-sm rounded-md border border-bronze bg-oak p-4 shadow-2xl lg:right-6 lg:bottom-6 lg:left-auto lg:mx-0 lg:w-96">
            <div className="flex items-baseline justify-between gap-3">
              <p className="font-display text-2xl font-semibold text-gold">{r.xp > 0 ? `+${r.xp} XP` : 'Lectura guardada'}</p>
              <p className="flex items-center gap-1 text-sm text-dust"><Flame size={16} className="text-copper" />{plural(r.streak, 'día')}</p>
            </div>
            <Lines rewards={r} />
            <div className="mt-3 flex justify-end gap-1">
              {item.undo && <Button variant="ghost" onClick={() => { item.undo!(); close() }}>Deshacer</Button>}
              <Button variant="ghost" onClick={close}>Listo</Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {item && r && big && (
        <Modal title={r.levelUp ? 'Subiste de nivel' : r.finished.length ? 'Libro terminado' : 'Región desbloqueada'} onClose={close}>
          <motion.div {...(settings.animations ? { initial: { opacity: 0, scale: 0.94 }, animate: { opacity: 1, scale: 1 }, transition: { duration: 0.45 } } : {})} className="text-center">
            {r.levelUp && (
              <>
                <div className="mx-auto w-44"><Avatar level={r.levelUp.level} /></div>
                <p className="mt-4 text-sm text-dust">Nivel {r.levelUp.level}</p>
                <p className="font-display text-2xl font-semibold text-gold">{r.levelUp.name}</p>
                <p className="mt-1 font-body italic">{r.levelUp.message}</p>
                <p className="mt-2 text-sm text-dust">Desbloqueaste: {r.levelUp.reward}</p>
              </>
            )}
            {r.finished.map((t) => <p key={t} className="mt-4 flex items-center justify-center gap-2 font-body text-lg"><BookCheck className="shrink-0 text-sage" />Terminaste «{t}»</p>)}
            {r.regions.map((t) => <p key={t} className="mt-4 flex items-center justify-center gap-2 font-body text-lg"><MapIcon className="shrink-0 text-gold" />Se abre el camino: {t}</p>)}
          </motion.div>
          {r.xp > 0 && <div className="mt-5 border-t border-grain pt-4"><p className="font-display text-xl font-semibold text-gold">+{r.xp} XP</p><Lines rewards={r} /></div>}
          <div className="mt-5 flex justify-end gap-2">
            {item.undo && <Button variant="ghost" onClick={() => { item.undo!(); close() }}>Deshacer</Button>}
            <Button variant="primary" onClick={close}>Seguir</Button>
          </div>
        </Modal>
      )}
    </Ctx.Provider>
  )
}

function Lines({ rewards }: { rewards: Rewards }) {
  if (!rewards.lines.length) return <p className="mt-1 text-sm text-dust">Llevás {plural(rewards.pagesToday, 'página')} en el día.</p>
  return (
    <ul className="mt-2 space-y-1 text-left text-sm">
      {rewards.lines.map((l) => (
        <li key={l.label} className="flex justify-between gap-3 text-dust">
          <span className="flex items-center gap-1.5"><Sparkles size={13} className="shrink-0 text-bronze" />{l.label}</span>
          <span className="text-parchment tabular-nums">+{l.amount}</span>
        </li>
      ))}
    </ul>
  )
}
