import { useState } from 'react'
import { Link, useParams } from 'react-router'
import ProductCard from '../components/ProductCard'
import Quantity from '../components/Quantity'
import Shot from '../components/Shot'
import WishButton from '../components/WishButton'
import { categories, getCategory } from '../data/categories'
import { getProduct, products, type Product } from '../data/products'
import { money } from '../lib/pricing'
import { usePageMeta } from '../lib/usePageMeta'
import { useShop } from '../store/shop'
import NotFound from './NotFound'
import s from './ProductPage.module.css'

/** One in-stock product from each of the other face steps that shares a skin type: the rest of the routine. */
function goesWith(p: Product) {
  return categories
    .filter((c) => c.slug !== p.category)
    .flatMap((c) => products.filter((x) => x.category === c.slug && x.stock > 0 && x.skin.some((t) => p.skin.includes(t)))
      .sort((a, b) => (a.bestseller ?? 99) - (b.bestseller ?? 99)).slice(0, 1))
}

function Detail({ product: p }: { product: Product }) {
  usePageMeta(p.name, p.description)
  const category = getCategory(p.category)!
  const inCart = useShop((x) => x.cart[p.slug] ?? 0)
  const add = useShop((x) => x.add)
  const setDrawer = useShop((x) => x.setDrawer)
  const [wanted, setWanted] = useState(1)
  const left = p.stock - inCart
  const quantity = Math.min(wanted, Math.max(1, left))
  const stockLine = p.stock === 0 ? 'Sold out. Save it to your wishlist to find it again.' : left <= 0 ? 'Everything we have is already in your bag.' : p.stock <= 6 ? `Only ${p.stock} in stock` : 'In stock'

  return (
    <>
      <div className={s.layout} style={{ background: `var(--${p.category})` }}>
        <div className={s.photos}>
          <Shot name={p.slug} alt={`${p.name}, ${p.size}`} sizes="(max-width: 899px) 86vw, 30vw" priority />
          <Shot name={`${p.category}-${p.texture}`} alt={`${p.texture === 'cream' ? 'Creamy' : 'Clear gel'} texture`} sizes="(max-width: 899px) 86vw, 30vw" />
        </div>
        <div className={s.info}>
          <nav aria-label="Breadcrumb"><Link to="/shop">Shop</Link> / <Link to={`/categories/${category.slug}`}>{category.name}</Link></nav>
          <h1 className="t-l">{p.name}</h1>
          <p className={s.price}>{money(p.price)} <span>for {p.size}</span></p>
          <p>{p.description}</p>
          <p className={s.skin}>Good for {new Intl.ListFormat('en').format(p.skin.map((x) => x.toLowerCase()))} skin</p>
          <div className={s.buy}>
            <Quantity value={quantity} max={Math.max(1, left)} label={p.name} onChange={setWanted} />
            <button className="button" disabled={left <= 0} onClick={() => { add(p.slug, quantity); setWanted(1); setDrawer(true) }}>
              {p.stock === 0 ? 'Sold out' : left <= 0 ? 'All in your bag' : `Add to bag, ${money(p.price * quantity)}`}
            </button>
          </div>
          <p role="status">{stockLine}{inCart > 0 && left > 0 && `, ${inCart} in your bag`}</p>
          <WishButton product={p} labelled />
          <dl>
            <div><dt>How to use</dt><dd>{p.use}</dd></div>
            <div><dt>Key ingredients</dt><dd>{p.ingredients}</dd></div>
          </dl>
        </div>
      </div>
      <section className={s.more} aria-labelledby="more">
        <h2 id="more" className="t-l">Build the rest of the routine</h2>
        <div>{goesWith(p).map((x) => <ProductCard key={x.slug} product={x} />)}</div>
      </section>
    </>
  )
}

export default function ProductPage() {
  const product = getProduct(useParams().slug)
  return product ? <Detail key={product.slug} product={product} /> : <NotFound />
}
