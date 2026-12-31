import { Link } from 'react-router'
import Shot from '../components/Shot'
import { categories } from '../data/categories'
import { products } from '../data/products'
import { usePageMeta } from '../lib/usePageMeta'
import s from './Categories.module.css'

export default function Categories() {
  usePageMeta('Categories', 'Cleanse, treat, moisturise, protect and body: the five Velora categories.')
  return (
    <>
      <h1 className={`t-xl ${s.title}`}>Five steps, in order</h1>
      <ol className={s.list}>
        {categories.map((c) => {
          const items = products.filter((p) => p.category === c.slug)
          return (
            <li key={c.slug} style={{ background: `var(--${c.slug})` }}>
              <div>
                <h2 className="t-l"><Link to={`/categories/${c.slug}`}>{c.name}</Link></h2>
                <p>{c.description}</p>
                <Link className="button" to={`/categories/${c.slug}`}>Shop {items.length} products<span className="hidden"> in {c.name}</span></Link>
              </div>
              <div className={s.items}>
                {items.slice(0, 3).map((p) => <Link key={p.slug} to={`/product/${p.slug}`} aria-label={p.name}><Shot name={p.slug} alt="" sizes="(max-width: 699px) 33vw, 20vw" /></Link>)}
              </div>
            </li>
          )
        })}
      </ol>
    </>
  )
}
