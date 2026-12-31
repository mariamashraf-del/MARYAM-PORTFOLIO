import { Link } from 'react-router'
import type { Product } from '../data/products'
import { money } from '../lib/pricing'
import { useShop } from '../store/shop'
import Shot from './Shot'
import WishButton from './WishButton'
import s from './ProductCard.module.css'

export default function ProductCard({ product: p }: { product: Product }) {
  const inCart = useShop((x) => x.cart[p.slug] ?? 0)
  const add = useShop((x) => x.add)
  const setDrawer = useShop((x) => x.setDrawer)
  const soldOut = p.stock === 0
  const full = !soldOut && inCart >= p.stock

  return (
    <article className={s.card}>
      <Link className={s.photo} to={`/product/${p.slug}`} tabIndex={-1} aria-hidden="true">
        <Shot name={p.slug} alt="" sizes="(max-width: 699px) 50vw, 25vw" />
        <Shot className={s.texture} name={`${p.category}-${p.texture}`} alt="" sizes="(max-width: 699px) 50vw, 25vw" />
        {(p.isNew || soldOut) && <span className={s.tag}>{soldOut ? 'Sold out' : 'New'}</span>}
      </Link>
      <div className={s.wish}><WishButton product={p} /></div>
      <h3><Link to={`/product/${p.slug}`}>{p.name}</Link></h3>
      <p className={s.short}>{p.short}</p>
      <div className={s.foot}>
        <span>{money(p.price)}</span>
        <button disabled={soldOut || full} aria-label={`Add ${p.name} to bag`} onClick={() => { add(p.slug); setDrawer(true) }}>
          {soldOut ? 'Sold out' : full ? 'All in bag' : 'Add to bag'}
        </button>
      </div>
    </article>
  )
}
