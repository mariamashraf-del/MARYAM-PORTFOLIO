import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import Phase from '../components/Phase'
import Picture from '../components/Picture'
import PieceCard from '../components/PieceCard'
import { getCollection } from '../data/collections'
import { getPiece, pieces } from '../data/pieces'
import type { Piece } from '../data/types'
import { formatPrice } from '../lib/format'
import { usePageMeta } from '../lib/usePageMeta'
import NotFound from './NotFound'
import s from './PiecePage.module.css'

function Detail({ piece }: { piece: Piece }) {
  usePageMeta(piece.name, piece.description)
  const navigate = useNavigate()
  const single = piece.sizes.length === 1
  const [size, setSize] = useState(single ? piece.sizes[0] : '')
  const [missing, setMissing] = useState(false)
  const collection = getCollection(piece.collection)!
  const siblings = pieces.filter((p) => p.collection === piece.collection && p !== piece).slice(0, 3)

  const ask = () => {
    if (!size) {
      setMissing(true)
      document.getElementById('size-0')?.focus()
      return
    }
    navigate(`/contact?${new URLSearchParams({ topic: 'piece', piece: piece.slug, size })}`)
  }

  return (
    <>
      <div className={s.layout}>
        <div className={s.photos}>
          {piece.photos.map((p, i) => <Picture key={p.name} photo={{ ...p, focus: undefined }} sizes="(max-width: 799px) 100vw, 58vw" priority={i === 0} />)}
        </div>
        <div className={s.info}>
          <Link className={s.phase} to={`/collections/${collection.slug}`}><Phase phase={collection.slug} size={18} />{collection.name}</Link>
          <h1 className="title-l">{piece.name}</h1>
          <p className={s.price}>{formatPrice(piece.price)}</p>
          <p>{piece.description}</p>

          <fieldset className={s.sizes} aria-describedby={missing ? 'size-error' : undefined}>
            <legend>Size</legend>
            {piece.sizes.map((value, i) => (
              <label key={value}>
                <input id={`size-${i}`} type="radio" name="size" value={value} checked={size === value} onChange={() => { setSize(value); setMissing(false) }} />
                <span>{value}</span>
              </label>
            ))}
          </fieldset>
          {missing && <p id="size-error" className={s.error} role="alert">Choose a size so we can check it for you.</p>}

          <button className="button" onClick={ask}>Ask about this piece</button>
          <p className="muted">We reply with availability and hold the piece for three days.</p>

          <dl className={s.facts}>
            <div><dt>Cloth</dt><dd>{piece.cloth}</dd></div>
            <div><dt>Cut</dt><dd>{piece.cut}</dd></div>
            <div><dt>Care</dt><dd>{piece.care}</dd></div>
          </dl>
        </div>
      </div>
      <section className={s.more} aria-labelledby="more-title">
        <h2 id="more-title" className="title-l">Also in {collection.name}</h2>
        <div>{siblings.map((p) => <PieceCard key={p.slug} piece={p} />)}</div>
      </section>
    </>
  )
}

export default function PiecePage() {
  const piece = getPiece(useParams().slug)
  return piece ? <Detail key={piece.slug} piece={piece} /> : <NotFound />
}
