import { useEffect, useRef, useState } from 'react'
import Picture from '../components/Picture'
import { gallery, scenes, type Scene } from '../data/gallery'
import { usePageMeta } from '../lib/usePageMeta'
import s from './Gallery.module.css'

type Item = (typeof gallery)[number]

function Lightbox({ items, index, onIndex, onClose }: { items: Item[]; index: number; onIndex: (i: number) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const item = items[index]
  const move = (step: number) => onIndex((index + step + items.length) % items.length)
  useEffect(() => { if (!ref.current!.open) ref.current!.showModal() }, [])
  return (
    <dialog
      ref={ref}
      className={s.lightbox}
      aria-label={`${item.caption}, photo ${index + 1} of ${items.length}`}
      onClose={onClose}
      onKeyDown={(e) => { if (e.key === 'ArrowRight') move(1); if (e.key === 'ArrowLeft') move(-1) }}
    >
      <Picture key={item.photo.name} className="blinds" photo={item.photo} sizes="100vw" priority />
      <div className={s.bar}>
        <p>{item.caption}<span>{index + 1} of {items.length}</span></p>
        <button onClick={() => move(-1)}>Previous</button>
        <button onClick={() => move(1)}>Next</button>
        <button onClick={() => ref.current?.close()}>Close</button>
      </div>
    </dialog>
  )
}

export default function Gallery() {
  usePageMeta('Gallery', 'Photos of the NOIR dining room, kitchen and plates.')
  const [scene, setScene] = useState<Scene | null>(null)
  const [open, setOpen] = useState<number | null>(null)
  const items = gallery.filter((g) => !scene || g.scene === scene)
  return (
    <div className={s.page}>
      <div className={s.head}>
        <h1 className="display-xl">Gallery</h1>
        <div role="group" aria-label="Show">
          {[null, ...scenes].map((v) => <button key={v ?? 'all'} aria-pressed={scene === v} onClick={() => setScene(v)}>{v ?? 'All'}</button>)}
        </div>
      </div>
      <ul className={s.wall}>
        {items.map((g, i) => (
          <li key={g.photo.name}>
            <button aria-haspopup="dialog" onClick={() => setOpen(i)}>
              <Picture photo={g.photo} sizes="(max-width: 799px) 50vw, 33vw" />
              <span>{g.caption}</span>
            </button>
          </li>
        ))}
      </ul>
      {open !== null && <Lightbox items={items} index={open} onIndex={setOpen} onClose={() => setOpen(null)} />}
    </div>
  )
}
