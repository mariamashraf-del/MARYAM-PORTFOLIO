import { Link } from 'react-router'
import type { Piece } from '../data/types'
import { formatPrice } from '../lib/format'
import Picture from './Picture'
import s from './PieceCard.module.css'

export default function PieceCard({ piece, sizes = '(max-width: 799px) 50vw, 33vw' }: { piece: Piece; sizes?: string }) {
  return (
    <article className={s.card}>
      <Link to={`/pieces/${piece.slug}`}>
        <Picture className={s.photo} photo={piece.photos[0]} sizes={sizes} />
        <h3>{piece.name}</h3>
        <p><span>{piece.cloth}</span><span>{formatPrice(piece.price)}</span></p>
      </Link>
    </article>
  )
}
