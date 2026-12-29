import { useEffect } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { mutate } from '../db/actions'
import { dailySnapshot } from '../db/backup'
import { useLibrary } from '../state/library'
import { useFeedback } from './ui'

/** Tareas al abrir y al cambiar de día: almacenamiento persistente, conciliación, copia diaria y actualizaciones. */
export function Startup() {
  const { toast } = useFeedback()
  const { today } = useLibrary()
  const { needRefresh: [needRefresh], updateServiceWorker } = useRegisterSW()

  useEffect(() => {
    void navigator.storage?.persist?.()
  }, [])
  useEffect(() => {
    void mutate(async () => {}).then(dailySnapshot).catch((e: unknown) => console.error(e))
  }, [today])
  useEffect(() => {
    if (needRefresh) toast('Hay una versión nueva de la aplicación.', { action: { label: 'Actualizar', run: () => void updateServiceWorker(true) } })
  }, [needRefresh, toast, updateServiceWorker])
  return null
}
