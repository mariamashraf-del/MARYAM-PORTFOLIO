import { useState } from 'react'
import { Link } from 'react-router'
import ProductCard from '../components/ProductCard'
import Shot from '../components/Shot'
import { categories, getCategory } from '../data/categories'
import { getProduct, products, routines } from '../data/products'
import { queryProducts } from '../lib/catalogue'
import { money } from '../lib/pricing'
import { usePageMeta } from '../lib/usePageMeta'
import { useShop } from '../store/shop'
import s from './Home.module.css'

const images = `${import.meta.env.BASE_URL}images/`

function RoutineFinder() {
  const [index, setIndex] = useState(2)
  const add = useShop((x) => x.add)
  const setDrawer = useShop((x) => x.setDrawer)
  const routine = routines[index]
  const steps = routine.steps.map((slug) => getProduct(slug)!)

  return (
    <section className={s.finder}>
      <div className={s.ask}>
        <h1 className="t-xl">How does your skin feel today?</h1>
        <div className={s.feelings} role="group" aria-label="My skin feels">
          {routines.map((r, i) => <button key={r.feeling} aria-pressed={i === index} onClick={() => setIndex(i)}>{r.feeling}</button>)}
        </div>
        <div className={s.answer} aria-live="polite">
          <p>{routine.answer}</p>
          <button className="button" onClick={() => { steps.forEach((p) => add(p.slug)); setDrawer(true) }}>
            Add all three, {money(steps.reduce((n, p) => n + p.price, 0))}
          </button>
          <Link className="link" to={`/shop?${new URLSearchParams({ skin: routine.skin })}`}>More for {routine.skin.toLowerCase()} skin</Link>
        </div>
      </div>
      <ol className={s.steps}>
        {steps.map((p) => (
          <li key={p.category} style={{ background: `var(--${p.category})` }}>
            <Link to={`/product/${p.slug}`}>
              <picture key={p.slug}>
                <source media="(min-width: 900px)" srcSet={`${images}${p.slug}-tall-700.webp`} width={700} height={1540} />
                <Shot name={p.slug} alt="" sizes="62vw" priority />
              </picture>
              <span className={s.caption}><small>{getCategory(p.category)!.name}</small>{p.name}</span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  )
}

const loved = queryProducts(products, { category: null, skin: null, inStock: true, search: '', sort: 'featured' }).slice(0, 4)
const campaign = `${images}campaign`

export default function Home() {
  usePageMeta('Velora', 'Velora makes skincare in five simple steps. Find a routine for how your skin feels today.')
  return (
    <>
      <RoutineFinder />

      <section className={s.loved} aria-labelledby="loved">
        <div className={s.head}><h2 id="loved" className="t-l">Where most people start</h2><Link className="link" to="/shop">Shop all {products.length} products</Link></div>
        <div className={s.grid}>{loved.map((p) => <ProductCard key={p.slug} product={p} />)}</div>
      </section>

      <section className={s.campaign}>
        <img src={`${campaign}-2000.webp`} srcSet={`${campaign}-1000.webp 1000w, ${campaign}-2000.webp 2000w`} sizes="100vw" width={2000} height={1200} loading="lazy" alt="Velora bottles, jars and tubes in lilac, apricot, rose, yellow and green, all with plum caps" />
        <div>
          <h2 className="t-l">Colour tells you the step</h2>
          <p>Lilac washes, apricot treats, rose moisturises, yellow protects. Line them up by colour and the order takes care of itself.</p>
        </div>
      </section>

      <section className={s.categories} aria-labelledby="categories">
        <h2 id="categories" className="t-l">Shop by step</h2>
        <ul>
          {categories.map((c) => (
            <li key={c.slug}>
              <Link to={`/categories/${c.slug}`} style={{ background: `var(--${c.slug})` }}>
                <Shot name={`${c.slug}-${c.slug === 'treat' ? 'gel' : 'cream'}`} alt="" sizes="(max-width: 899px) 45vw, 19vw" />
                <strong>{c.name}</strong><span>{c.line}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className={s.promises} aria-label="How we work">
        <div><h2 className="t-m">One main active per serum</h2><p>So you always know what is working, and what to stop if your skin objects.</p></div>
        <div><h2 className="t-m">We tell you the strength</h2><p>If we say vitamin C, we say how much. You will find the percentage on the product page.</p></div>
        <div><h2 className="t-m">Thirty days to change your mind</h2><p>Opened or not, send it back. <Link className="link" to="/help">Read about returns</Link></p></div>
      </section>
    </>
  )
}
