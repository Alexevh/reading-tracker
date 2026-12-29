import { useLiveQuery } from 'dexie-react-hooks'
import { Download, FileSpreadsheet, Save, Upload } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Button, Field, Modal, num, optionalInt, PageHeader, Panel, plural, Switch, useFeedback } from '../components/ui'
import { saveGoal, saveSettings, UserError } from '../db/actions'
import { applyImport, downloadBackup, downloadCsv, parseBackup, readAll, restoreSnapshot, summarize, takeSnapshot, type BackupData, type ImportSummary } from '../db/backup'
import { db } from '../db/db'
import { dayOf, shortDate } from '../domain/dates'
import type { Goal } from '../domain/schema'
import { useLibrary } from '../state/library'

const when = (iso: string) => new Date(iso).toLocaleString('es-UY', { dateStyle: 'medium', timeStyle: 'short' })

export function SettingsPage() {
  const { settings, goal, year } = useLibrary()
  const { attempt } = useFeedback()
  return (
    <>
      <PageHeader title="Configuración" />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <Goals key={`${year}-${goal.updatedAt}`} goal={goal} />
          <Panel title="Experiencia"><div className="flex items-center justify-between gap-4"><div><p>Animaciones</p><p className="text-sm text-dust">Recompensas, subidas de nivel y recorrido del mapa.</p></div><Switch label="Animaciones" checked={settings.animations} onChange={(v) => void attempt(() => saveSettings({ animations: v }))} /></div></Panel>
          <Panel title="Instalar y usar sin conexión"><p className="font-body text-dust">En Chrome o Edge, abrí el menú del navegador y elegí «Instalar The Library Quest». Después de la primera carga funciona sin internet, instalada o no.</p></Panel>
        </div>
        <div className="space-y-6"><Backup /><Snapshots /></div>
      </div>
    </>
  )
}

function Goals({ goal }: { goal: Goal }) {
  const { attempt } = useFeedback()
  const [f, setF] = useState({ books: String(goal.books), pages: String(goal.pages), monthlyPages: String(goal.monthlyPages), dailyPages: String(goal.dailyPages) })
  const field = (k: keyof typeof f, label: string, hint?: string) => <Field label={label} hint={hint}>{(id) => <input id={id} type="number" inputMode="numeric" min={1} className="field" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />}</Field>
  const submit = (e: FormEvent) => {
    e.preventDefault()
    void attempt(() => saveGoal({ ...goal, books: optionalInt(f.books) ?? 0, pages: optionalInt(f.pages) ?? 0, monthlyPages: optionalInt(f.monthlyPages) ?? 0, dailyPages: optionalInt(f.dailyPages) ?? 0 }), 'Metas guardadas.')
  }
  return (
    <Panel title={`Metas de ${goal.year}`}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <div className="grid grid-cols-2 gap-3">{field('books', 'Libros en el año')}{field('pages', 'Páginas en el año')}{field('monthlyPages', 'Páginas por mes')}{field('dailyPages', 'Páginas por día')}</div>
        <p className="text-sm text-dust">Cada año guarda sus metas y cambiarlas no toca tu historial ni tus XP. La racha siempre pide cinco páginas, sin importar el objetivo diario.</p>
        <Button type="submit" variant="primary">Guardar metas</Button>
      </form>
    </Panel>
  )
}

function Backup() {
  const { settings } = useLibrary()
  const { attempt, confirm, toast } = useFeedback()
  const input = useRef<HTMLInputElement>(null)
  const [errors, setErrors] = useState<string[]>([])
  const [ready, setReady] = useState<{ data: BackupData; summary: ImportSummary; exportedAt?: string; name: string }>()
  const [persisted, setPersisted] = useState<boolean>()
  useEffect(() => { void navigator.storage?.persisted?.().then(setPersisted) }, [])

  const read = async (file?: File) => {
    if (!file) return
    setErrors([])
    const r = parseBackup(await file.text())
    if (!r.ok) setErrors(r.errors)
    else setReady({ data: r.data, exportedAt: r.exportedAt, name: file.name, summary: summarize(r.data, await readAll()) })
    if (input.current) input.current.value = ''
  }
  const run = async (mode: 'replace' | 'merge') => {
    if (!ready) return
    if (mode === 'replace' && !(await confirm({ title: 'Reemplazar todos los datos', body: 'Lo que hay ahora se cambia por el contenido del archivo. Antes se guarda una copia interna, que podés restaurar desde esta pantalla.', confirm: 'Reemplazar', danger: true }))) return
    if (await attempt(() => applyImport(ready.data, mode))) {
      setReady(undefined)
      toast(mode === 'replace' ? 'Datos reemplazados.' : 'Backup fusionado.')
    }
  }
  const s = ready?.summary
  return (
    <Panel title="Backup">
      <p className="mb-4 font-body text-dust">Todo vive en este navegador. Un archivo guardado aparte te cubre si cambiás de equipo o borrás los datos de navegación. {settings.lastBackupAt ? `Último backup: ${when(settings.lastBackupAt)}.` : 'Todavía no descargaste ninguno.'}</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" onClick={() => void attempt(downloadBackup, 'Backup descargado.')}><Download size={17} />Exportar todo (JSON)</Button>
        <Button onClick={() => void attempt(downloadCsv, 'Sesiones descargadas.')}><FileSpreadsheet size={17} />Sesiones (CSV)</Button>
        <Button onClick={() => input.current?.click()}><Upload size={17} />Importar backup</Button>
        <input ref={input} type="file" accept=".json,application/json" aria-label="Archivo de backup" className="hidden" onChange={(e) => void read(e.target.files?.[0])} />
      </div>
      {persisted === false && <p className="mt-4 text-sm text-dust">El navegador no garantizó el almacenamiento permanente. Instalar la app suele resolverlo; mientras tanto, exportá seguido.</p>}
      {errors.length > 0 && <div role="alert" className="mt-4 rounded border border-ember bg-[#3a1814] p-3 text-sm"><p className="font-semibold">No se importó nada. Tus datos siguen igual.</p><ul className="mt-2 list-disc space-y-1 pl-5">{errors.slice(0, 6).map((e) => <li key={e}>{e}</li>)}</ul>{errors.length > 6 && <p className="mt-2">Y {errors.length - 6} errores más.</p>}</div>}
      {ready && s && (
        <Modal title="Revisar antes de importar" onClose={() => setReady(undefined)}>
          <p className="text-sm break-all text-dust">{ready.name}{ready.exportedAt && `, exportado el ${when(ready.exportedAt)}`}</p>
          <dl className="mt-4 divide-y divide-grain">{[['Libros', num(s.books)], ['Sesiones', num(s.sessions)], ['Páginas', num(s.pages)], ['Entradas del diario', num(s.notes)], ['Citas', num(s.quotes)], ['Período', s.from ? `${shortDate(s.from)} a ${shortDate(s.to!)}` : 'Sin sesiones']].map(([k, v]) => <div key={k} className="flex justify-between py-2"><dt className="text-dust">{k}</dt><dd>{v}</dd></div>)}</dl>
          <p className="mt-4 font-body">Fusionar agregaría {plural(s.newBooks, 'libro')} y {plural(s.newSessions, 'sesión', 'sesiones')}. Lo que ya tenés no se duplica, y si algo difiere queda la versión más reciente.</p>
          <div className="mt-6 flex flex-wrap justify-end gap-2"><Button variant="ghost" onClick={() => setReady(undefined)}>Cancelar</Button><Button onClick={() => void run('replace')}>Reemplazar todo</Button><Button variant="primary" onClick={() => void run('merge')}>Fusionar</Button></div>
        </Modal>
      )}
    </Panel>
  )
}

function Snapshots() {
  const list = useLiveQuery(async () => (await db.snapshots.orderBy('createdAt').reverse().toArray()).map(({ id, createdAt, reason }) => ({ id, createdAt, reason })), [])
  const { confirm, attempt } = useFeedback()
  const restore = async (id: string, createdAt: string) => {
    if (await confirm({ title: 'Restaurar copia', body: `Tus datos vuelven a como estaban el ${when(createdAt)}. El estado actual también se guarda como copia.`, confirm: 'Restaurar' }))
      await attempt(async () => { try { await restoreSnapshot(id) } catch (e) { throw new UserError(e instanceof Error ? e.message : 'No se pudo restaurar.') } }, 'Copia restaurada.')
  }
  return (
    <Panel title="Copias en este navegador" action={<Button onClick={() => void attempt(() => takeSnapshot('Copia manual'), 'Copia guardada.')}><Save size={16} />Guardar copia</Button>}>
      <p className="mb-3 text-sm text-dust">Se guarda una por día de uso y otra antes de cada importación. Quedan las últimas diez.</p>
      {list?.length ? <ul className="divide-y divide-grain">{list.map((s) => <li key={s.id} className="flex items-center justify-between gap-3 py-2"><div><p className="text-sm">{s.reason}</p><p className="text-xs text-dust">{dayOf(new Date(s.createdAt)) === dayOf(new Date()) ? 'Hoy, ' : ''}{when(s.createdAt)}</p></div><Button variant="ghost" onClick={() => void restore(s.id, s.createdAt)}>Restaurar</Button></li>)}</ul> : <p className="font-body text-dust">Todavía no hay copias.</p>}
    </Panel>
  )
}
