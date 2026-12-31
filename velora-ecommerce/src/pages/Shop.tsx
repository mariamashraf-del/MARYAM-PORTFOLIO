import { useParams, useSearchParams } from 'react-router'
import ProductCard from '../components/ProductCard'
import { categories, getCategory } from '../data/categories'
import { products, skinTypes, type SkinType } from '../data/products'
import { queryProducts, sorts, type Query, type Sort } from '../lib/catalogue'
import { usePageMeta } from '../lib/usePageMeta'
import NotFound from './NotFound'
import s from './Shop.module.css'

/** Serves /shop and /categories/:slug. Every filter lives in the URL. */
export default function Shop() {
  const { slug } = useParams()
  const fixed = getCategory(slug)
  const [params, setParams] = useSearchParams()
  usePageMeta(fixed?.name ?? 'Shop all', fixed?.description ?? 'All Velora skincare. Search and filter by step and skin type.')
  if (slug && !fixed) return <NotFound />

  const skin = params.get('skin') as SkinType
  const sort = params.get('sort') as Sort
  const query: Query = {
    category: fixed?.slug ?? getCategory(params.get('category'))?.slug ?? null,
    skin: skinTypes.includes(skin) ? skin : null,
    inStock: params.get('stock') === 'in',
    search: params.get('q') ?? '',
    sort: sort in sorts ? sort : 'featured',
  }
  const shown = queryProducts(products, query)
  const filtered = !!(query.skin || query.inStock || query.search || (!fixed && query.category))

  const set = (key: string, value: string | null) =>
    setParams((now) => {
      const next = new URLSearchParams(now)
      if (value) next.set(key, value)
      else next.delete(key)
      return next
    }, { replace: true, preventScrollReset: true })

  return (
    <>
      <header className={s.head} style={fixed && { background: `var(--${fixed.slug})` }}>
        <h1 className="t-xl">{fixed?.name ?? 'Shop all'}</h1>
        {fixed && <p>{fixed.description}</p>}
      </header>
      <div className={s.page}>
        <div className={s.filters}>
          <input type="search" aria-label="Search these products" placeholder="Search by name or ingredient" value={query.search} onChange={(e) => set('q', e.target.value)} />
          {!fixed && (
            <label>Step
              <select value={query.category ?? ''} onChange={(e) => set('category', e.target.value)}>
                <option value="">All steps</option>
                {categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
              </select>
            </label>
          )}
          <label>Skin
            <select value={query.skin ?? ''} onChange={(e) => set('skin', e.target.value)}>
              <option value="">All skin</option>
              {skinTypes.map((t) => <option key={t}>{t}</option>)}
            </select>
          </label>
          <label>Sort
            <select value={query.sort} onChange={(e) => set('sort', e.target.value === 'featured' ? null : e.target.value)}>
              {Object.entries(sorts).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          <label className={s.check}><input type="checkbox" checked={query.inStock} onChange={(e) => set('stock', e.target.checked ? 'in' : null)} />In stock only</label>
        </div>
        <p className={s.count}><span role="status">{shown.length} {shown.length === 1 ? 'product' : 'products'}</span>{filtered && <button className="link" onClick={() => setParams({}, { replace: true })}>Clear filters</button>}</p>
        {shown.length > 0
          ? <div className={s.grid}>{shown.map((p) => <ProductCard key={p.slug} product={p} />)}</div>
          : <div className={s.empty}><h2 className="t-l">No products match</h2><p>Try a shorter search, or clear the filters to see everything.</p></div>}
      </div>
    </>
  )
}
