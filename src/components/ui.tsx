import { X } from 'lucide-react'
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { UserError } from '../db/actions'

const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ')
export { cx }

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-gold text-[#201408] font-semibold hover:bg-[#e2b866]',
  secondary: 'border border-[#6a5238] bg-oak text-parchment hover:border-gold',
  ghost: 'text-dust hover:text-parchment hover:bg-oak',
  danger: 'bg-blood text-parchment font-semibold hover:bg-[#a63e36]',
}
export function Button({ variant = 'secondary', className, type = 'button', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type={type}
      className={cx('inline-flex min-h-11 items-center justify-center gap-2 rounded px-4 py-2 text-sm transition-colors disabled:opacity-50', VARIANTS[variant], className)}
      {...p}
    />
  )
}

export function IconButton({ label, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button type="button" aria-label={label} title={label} className={cx('inline-grid size-11 shrink-0 place-items-center rounded text-dust transition-colors hover:bg-oak hover:text-parchment', className)} {...p} />
  )
}

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: (id: string) => ReactNode; className?: string }) {
  const id = useId()
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm text-dust">{label}</label>
      {children(id)}
      {hint && <p className="mt-1 text-xs text-dust">{hint}</p>}
    </div>
  )
}

export function PageHeader({ title, lead, actions }: { title: string; lead?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold sm:text-3xl">{title}</h1>
        {lead && <p className="mt-1 max-w-[60ch] font-body text-dust">{lead}</p>}
      </div>
      {actions && <div className="flex max-w-full flex-wrap gap-2">{actions}</div>}
    </header>
  )
}

export function Panel({ title, action, children, className }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx('panel min-w-0 p-4 sm:p-5', className)}>
      {title && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

export function Bar({ value, label, tone = 'bg-sage', className }: { value: number; label: string; tone?: string; className?: string }) {
  const v = Math.max(0, Math.min(100, value))
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100} className={cx('h-2 overflow-hidden rounded-full bg-[#0f0b08] ring-1 ring-grain', className)}>
      <div className={cx('h-full rounded-full transition-[width] duration-700', tone)} style={{ width: `${v}%` }} />
    </div>
  )
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-md border border-dashed border-[#6a5238] px-6 py-10 text-center">
      <p className="font-display text-lg">{title}</p>
      {children && <p className="mx-auto mt-2 max-w-[48ch] font-body text-dust">{children}</p>}
      {action && <div className="mt-5 flex justify-center gap-2">{action}</div>}
    </div>
  )
}

export function Tabs<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label: string }) {
  return (
    <div role="group" aria-label={label} className="flex w-fit max-w-full overflow-x-auto rounded border border-grain bg-ink p-1">
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}
          className={cx('min-h-9 whitespace-nowrap rounded-sm px-3 text-sm transition-colors', value === o.value ? 'bg-grain text-parchment' : 'text-dust hover:text-parchment')}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)} className="grid h-11 w-14 shrink-0 place-items-center">
      <span className={cx('flex h-6 w-11 items-center rounded-full p-0.5 transition-colors', checked ? 'bg-sage' : 'bg-grain')}>
        <span className={cx('size-5 rounded-full bg-parchment transition-transform', checked && 'translate-x-5')} />
      </span>
    </button>
  )
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
    return () => d?.close()
  }, [])
  return (
    <dialog ref={ref} aria-labelledby={titleId}
      onCancel={(e) => { if (e.target === ref.current) { e.preventDefault(); onClose() } }}
      className={cx('panel m-auto max-h-[92dvh] w-[calc(100%-1.5rem)] overflow-y-auto p-0 text-parchment shadow-2xl', wide ? 'max-w-3xl' : 'max-w-lg')}>
      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-grain bg-wood py-2 pr-2 pl-5">
        <h2 id={titleId} className="text-lg font-semibold">{title}</h2>
        <IconButton label="Cerrar" onClick={onClose}><X size={20} /></IconButton>
      </div>
      <div className="p-5">{children}</div>
    </dialog>
  )
}

// ── Confirmaciones y avisos ───────────────────────────────────────────────

interface ConfirmOptions { title: string; body: ReactNode; confirm: string; danger?: boolean }
interface Toast { id: number; text: string; tone: 'ok' | 'error'; action?: { label: string; run: () => void } }
interface Feedback {
  confirm: (o: ConfirmOptions) => Promise<boolean>
  toast: (text: string, opts?: { tone?: Toast['tone']; action?: Toast['action'] }) => void
  /** Ejecuta una operación y muestra el error si falla. Devuelve si salió bien. */
  attempt: (work: () => Promise<unknown>, done?: string) => Promise<boolean>
}
const FeedbackCtx = createContext<Feedback | null>(null)
export const useFeedback = () => useContext(FeedbackCtx)!

export function messageOf(e: unknown): string {
  if (e instanceof UserError) return e.message
  console.error(e)
  if (e instanceof Error && (e.name === 'QuotaExceededError' || /quota/i.test(e.message)))
    return 'El navegador se quedó sin espacio. Exportá un backup y quitá algunas portadas.'
  return 'No se pudo guardar. Tus datos anteriores siguen intactos; probá de nuevo.'
}

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [ask, setAsk] = useState<ConfirmOptions & { resolve: (v: boolean) => void }>()
  const [toasts, setToasts] = useState<Toast[]>([])
  const seq = useRef(0)

  const confirm = useCallback((o: ConfirmOptions) => new Promise<boolean>((resolve) => setAsk({ ...o, resolve })), [])
  const toast = useCallback<Feedback['toast']>((text, opts) => {
    const id = ++seq.current
    setToasts((t) => [...t.slice(-2), { id, text, tone: opts?.tone ?? 'ok', action: opts?.action }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), opts?.action || opts?.tone === 'error' ? 8000 : 4000)
  }, [])
  const attempt = useCallback<Feedback['attempt']>(async (work, done) => {
    try {
      await work()
      if (done) toast(done)
      return true
    } catch (e) {
      toast(messageOf(e), { tone: 'error' })
      return false
    }
  }, [toast])
  const answer = (v: boolean) => { ask?.resolve(v); setAsk(undefined) }

  return (
    <FeedbackCtx.Provider value={{ confirm, toast, attempt }}>
      {children}
      {ask && (
        <Modal title={ask.title} onClose={() => answer(false)}>
          <div className="font-body text-dust">{ask.body}</div>
          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <Button onClick={() => answer(false)}>Cancelar</Button>
            <Button variant={ask.danger ? 'danger' : 'primary'} onClick={() => answer(true)}>{ask.confirm}</Button>
          </div>
        </Modal>
      )}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-4 z-50 flex flex-col items-center gap-2 px-4">
        {toasts.map((t) => (
          <div key={t.id} className={cx('pointer-events-auto flex max-w-md items-center gap-3 rounded border px-4 py-3 text-sm shadow-xl', t.tone === 'error' ? 'border-ember bg-[#3a1814]' : 'border-bronze bg-oak')}>
            <span>{t.text}</span>
            {t.action && <button type="button" className="min-h-8 shrink-0 font-semibold text-gold underline" onClick={() => { t.action!.run(); setToasts((x) => x.filter((y) => y.id !== t.id)) }}>{t.action.label}</button>}
          </div>
        ))}
      </div>
    </FeedbackCtx.Provider>
  )
}

export const num = (n: number) => n.toLocaleString('es-UY')
export const plural = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`
export const duration = (min: number) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}`)
export const optionalInt = (s: string) => (s.trim() === '' ? undefined : Number(s))
