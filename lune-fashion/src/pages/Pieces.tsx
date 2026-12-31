import { useSearchParams } from 'react-router'
import PieceCard from '../components/PieceCard'
import { collections } from '../data/collections'
import { categories, pieces } from '../data/pieces'
import { usePageMeta } from '../lib/usePageMeta'
import s from './Pieces.module.css'

/** Filters live in the URL, so a filtered view can be shared and survives the back button. */
export default function Pieces() {
  usePageMeta('Pieces', 'Every current LUNE piece, by type and by collection.')
  const [params, setParams] = useSearchParams()
  const category = params.get('type') ?? ''
  const phase = params.get('collection') ?? ''

  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true, preventScrollReset: true })
  }

  const shown = pieces.filter((p) => (!category || p.category === category) && (!phase || p.collection === phase))

  return (
    <div className="wrap">
      <h1 className={`title-xl ${s.title}`}>Pieces</h1>
      <div className={s.filters}>
        <div role="group" aria-label="Type" className={s.types}>
          {['', ...categories].map((c) => (
            <button key={c} aria-pressed={category === c} onClick={() => set('type', c)}>{c || 'Everything'}</button>
          ))}
        </div>
        <label>
          Collection
          <select value={phase} onChange={(e) => set('collection', e.target.value)}>
            <option value="">All four</option>
            {collections.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
          </select>
        </label>
      </div>
      <p className={s.count} role="status">{shown.length} {shown.length === 1 ? 'piece' : 'pieces'}</p>
      {shown.length > 0 ? (
        <div className={s.grid}>{shown.map((p) => <PieceCard key={p.slug} piece={p} />)}</div>
      ) : (
        <div className={s.empty}>
          <h2 className="title-m">Nothing matches both filters</h2>
          <p>This collection has no {category.toLowerCase()} this year.</p>
          <button className="button" onClick={() => setParams({}, { replace: true })}>Show all pieces</button>
        </div>
      )}
    </div>
  )
}
