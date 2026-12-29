import { useEffect } from 'react'
import { downloadBackup } from '../db/backup'
import { goalFor } from '../db/db'
import { FIRST_YEAR, yearOf } from '../domain/dates'
import { useLibrary } from '../state/library'
import { offerHubBackup, publishHubBackup, scheduleHubSync } from './hub-client'
import { HUB_APP_ID, hubSummary } from './summary'

/** Mantiene al día el resumen en Personal Hub. Si el hub no está, no pasa nada. */
export function HubSync() {
  const { facts, goals, today, settings } = useLibrary()
  const last = settings.lastBackupAt

  useEffect(() => {
    scheduleHubSync(() => hubSummary(facts, today, goalFor(goals, Math.max(FIRST_YEAR, yearOf(today)))))
  }, [facts, goals, today])
  useEffect(() => {
    if (last) void publishHubBackup(HUB_APP_ID, { id: last, date: last, format: 'library-quest-json', formatVersion: '1' })
  }, [last])
  useEffect(() => offerHubBackup(HUB_APP_ID, () => void downloadBackup().catch((e: unknown) => console.error(e))), [])
  return null
}
