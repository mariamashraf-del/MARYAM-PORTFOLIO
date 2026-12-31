import { Link } from 'react-router'
import type { Line } from '../lib/pricing'
import { money } from '../lib/pricing'
import { useShop } from '../store/shop'
import Quantity from './Quantity'
import Shot from './Shot'
import s from './CartLines.module.css'

export default function CartLines({ lines }: { lines: Line[] }) {
  const setQuantity = useShop((x) => x.setQuantity)
  const remove = useShop((x) => x.remove)
  return (
    <ul className={s.lines}>
      {lines.map(({ product: p, quantity, total }) => (
        <li key={p.slug}>
          <Link to={`/product/${p.slug}`} tabIndex={-1} aria-hidden="true"><Shot name={p.slug} alt="" sizes="112px" /></Link>
          <div>
            <div className={s.top}><h3><Link to={`/product/${p.slug}`}>{p.name}</Link></h3><strong>{money(total)}</strong></div>
            <p className="soft">{p.size}{quantity > 1 && `, ${money(p.price)} each`}</p>
            <div className={s.controls}>
              <Quantity value={quantity} max={p.stock} label={p.name} onChange={(n) => setQuantity(p.slug, n)} />
              <button className="link" aria-label={`Remove ${p.name}`} onClick={() => remove(p.slug)}>Remove</button>
            </div>
            {quantity >= p.stock && <p className={s.limit}>That is all we have in stock.</p>}
          </div>
        </li>
      ))}
    </ul>
  )
}
