import { Link } from 'react-router'
import ProductCard from '../components/ProductCard'
import { getProduct } from '../data/products'
import { usePageMeta } from '../lib/usePageMeta'
import { useShop } from '../store/shop'
import s from './Bag.module.css'

export default function Wishlist() {
  usePageMeta('Wishlist')
  const saved = useShop((x) => x.wishlist).map((slug) => getProduct(slug)!)
  return (
    <div className={s.page}>
      <h1 className="t-xl">Wishlist</h1>
      {saved.length > 0 ? <div className={s.grid}>{saved.map((p) => <ProductCard key={p.slug} product={p} />)}</div> : (
        <div className={s.empty}><p>Nothing saved yet. Tap the heart on any product and it will wait for you here.</p><Link className="button" to="/shop">Shop all products</Link></div>
      )}
    </div>
  )
}
