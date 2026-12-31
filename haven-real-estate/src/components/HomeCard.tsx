import { Link } from 'react-router'
import type { Home } from '../data/types'
import { num, plural, rand } from '../lib/format'
import Photo from './Photo'
import SaveButton from './SaveButton'
import s from './bits.module.css'

export const facts = (h: Home) => `${plural(h.beds, 'bed')}, ${plural(h.baths, 'bath')}, ${num(h.floor)} m²`

/** The price sits on the photo like an agent's board. */
export default function HomeCard({ home: h, sizes, eager, onPoint, level: Level = 'h3' }: { home: Home; sizes?: string; eager?: boolean; onPoint?: (id: string | null) => void; level?: 'h2' | 'h3' }) {
  return (
    <article className={s.card} onPointerEnter={() => onPoint?.(h.id)} onPointerLeave={() => onPoint?.(null)}>
      <div className={s.photo}><Photo {...h.photos[0]} alt="" sizes={sizes} eager={eager} /><p className={s.board} data-status={h.status}>{h.status !== 'For sale' && <span>{h.status}</span>}{rand(h.price)}</p></div>
      <div className={s.words}><Level><Link to={`/homes/${h.id}`}>{h.name}</Link></Level><p>{h.type} in {h.suburb}</p><p className="soft">{facts(h)}</p></div>
      <SaveButton id={h.id} name={h.name} />
    </article>
  )
}
