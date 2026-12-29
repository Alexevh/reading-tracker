import type { Book } from '../domain/schema'
import { cx } from './ui'

const LEATHERS = [
  ['#6b2f26', '#d9b36a'], ['#2f4a3a', '#cdb478'], ['#2d3d52', '#d3bd8b'], ['#5a3b1e', '#e0b865'],
  ['#4a2b45', '#d8b98a'], ['#39352e', '#c79a55'], ['#7a4a22', '#f0d79a'], ['#24474a', '#d6b877'],
] as const
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
export const leatherOf = (book: Book) => LEATHERS[hash(book.id) % LEATHERS.length]!

/** Portada cargada o, si no hay, una encuadernación en cuero propia de cada libro. */
export function BookCover({ book, className }: { book: Book; className?: string }) {
  if (book.cover) return <img src={book.cover} alt="" className={cx('aspect-2/3 w-full rounded-sm object-cover shadow-lg', className)} />
  const [leather, gilt] = leatherOf(book)
  // La palabra más larga tiene que entrar entera en el ancho útil de la tapa.
  const longest = Math.max(...book.title.split(/\s+/).map((w) => w.length))
  const size = Math.min(11, 74 / longest)
  return (
    <div aria-hidden className={cx('@container relative aspect-2/3 w-full overflow-hidden rounded-sm shadow-lg', className)}
      style={{ background: `linear-gradient(90deg, #0007 0 4%, #fff2 5%, transparent 9%), radial-gradient(circle at 60% 30%, #fff1, #0005), ${leather}` }}>
      <div className="absolute inset-y-[5%] right-[7%] left-[13%] border" style={{ borderColor: gilt }}>
        <div className="absolute inset-[3%] border opacity-50" style={{ borderColor: gilt }} />
        <div className="flex h-full flex-col items-center justify-between px-[10%] py-[16%] text-center" style={{ color: gilt }}>
          <span className="line-clamp-4 font-display leading-tight font-semibold [overflow-wrap:anywhere]" style={{ fontSize: `min(${size}cqw, 22px)` }}>{book.title}</span>
          <svg viewBox="0 0 24 24" className="w-1/4" fill="none" stroke="currentColor"><path d="M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" /></svg>
          <span className="line-clamp-2 font-body leading-tight" style={{ fontSize: 'min(8cqw, 14px)' }}>{book.author}</span>
        </div>
      </div>
    </div>
  )
}

/** Reduce la imagen antes de guardarla para no llenar el almacenamiento ni los backups. */
export async function shrinkImage(file: File): Promise<string> {
  const bmp = await createImageBitmap(file)
  const scale = Math.min(1, 400 / bmp.width, 640 / bmp.height)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bmp.width * scale))
  canvas.height = Math.max(1, Math.round(bmp.height * scale))
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  bmp.close()
  return canvas.toDataURL('image/jpeg', 0.82)
}
