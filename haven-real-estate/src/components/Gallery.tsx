import { ChevronLeft, ChevronRight, Images, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Picture } from '../data/types'
import Photo from './Photo'
import bits from './bits.module.css'
import s from './Gallery.module.css'

export default function Gallery({ photos }: { photos: Picture[] }) {
  const [at, setAt] = useState<number | null>(null)
  const ref = useRef<HTMLDialogElement>(null)
  const open = at !== null
  useEffect(() => {
    const d = ref.current
    if (!open || !d) return
    d.showModal()
    document.documentElement.style.overflow = 'hidden'
    return () => { d.close(); document.documentElement.style.overflow = '' }
  }, [open])
  const move = (n: number) => setAt((i) => ((i ?? 0) + n + photos.length) % photos.length)
  return (
    <>
      <div className={s.grid} data-count={Math.min(photos.length, 4)}>
        {photos.slice(0, 4).map((p, i) => <button key={p.src} aria-label={`Open photo: ${p.alt}`} onClick={() => setAt(i)}><Photo {...p} eager={i === 0} sizes={i === 0 ? '(max-width: 767px) 100vw, 66vw' : '(max-width: 767px) 33vw, 33vw'} /></button>)}
        <button className={`button ${s.all}`} onClick={() => setAt(0)}><Images size={18} aria-hidden="true" />All {photos.length} photos</button>
      </div>
      {open && (
        <dialog ref={ref} className={bits.dialog} aria-label="Photos" onCancel={(e) => { e.preventDefault(); setAt(null) }} onKeyDown={(e) => { if (e.key === 'ArrowRight') move(1); if (e.key === 'ArrowLeft') move(-1) }}>
          <div className={bits.viewer}>
            <div className={bits.bar}><span>{at + 1} of {photos.length}</span><button onClick={() => setAt(null)}><X size={20} aria-hidden="true" />Close</button></div>
            <Photo key={at} {...photos[at]} eager />
            <div className={bits.bar}><button onClick={() => move(-1)}><ChevronLeft size={20} aria-hidden="true" />Previous</button><p>{photos[at].alt}</p><button onClick={() => move(1)}>Next<ChevronRight size={20} aria-hidden="true" /></button></div>
          </div>
        </dialog>
      )}
    </>
  )
}
