import { Heart, Menu, Search, ShoppingBag, X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router'
import { categories } from '../data/categories'
import { products } from '../data/products'
import { searchProducts } from '../lib/catalogue'
import { FREE_DELIVERY_FROM, getTotals, money } from '../lib/pricing'
import { useShop } from '../store/shop'
import Shot from './Shot'
import s from './Header.module.css'

export default function Header() {
  const location = useLocation()
  const navigate = useNavigate()
  const [panel, setPanel] = useState<'search' | 'menu' | null>(null)
  const [text, setText] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const searchButton = useRef<HTMLButtonElement>(null)
  const menuButton = useRef<HTMLButtonElement>(null)
  const count = useShop((x) => getTotals(x.cart, null).count)
  const saved = useShop((x) => x.wishlist.length)
  const setDrawer = useShop((x) => x.setDrawer)

  useEffect(() => { setPanel(null); setText('') }, [location])
  useEffect(() => {
    if (panel === 'search') input.current?.focus()
    if (!panel) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setPanel(null)
      ;(panel === 'search' ? searchButton : menuButton).current?.focus()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [panel])

  const found = text.trim() ? searchProducts(products, text) : []
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (text.trim()) navigate(`/shop?${new URLSearchParams({ q: text.trim() })}`)
  }

  return (
    <header className={s.header}>
      <p className={s.notice}>Free delivery from {money(FREE_DELIVERY_FROM)}</p>
      <div className={s.bar}>
        <button ref={menuButton} className={s.menuButton} aria-label="Menu" aria-expanded={panel === 'menu'} aria-controls="menu" onClick={() => setPanel(panel === 'menu' ? null : 'menu')}>
          {panel === 'menu' ? <X aria-hidden /> : <Menu aria-hidden />}
        </button>
        <Link className={s.logo} to="/">Velora</Link>
        <nav id="menu" className={s.nav} data-open={panel === 'menu' || undefined} aria-label="Shop">
          <NavLink to="/shop">Shop all</NavLink>
          {categories.map((c) => <NavLink key={c.slug} to={`/categories/${c.slug}`}>{c.name}</NavLink>)}
        </nav>
        <div className={s.tools}>
          <button ref={searchButton} aria-label="Search" aria-expanded={panel === 'search'} aria-controls="search" onClick={() => setPanel(panel === 'search' ? null : 'search')}><Search aria-hidden /></button>
          <Link to="/wishlist" aria-label={`Wishlist, ${saved} saved`}><Heart aria-hidden />{saved > 0 && <span>{saved}</span>}</Link>
          <button aria-label={`Bag, ${count} ${count === 1 ? 'item' : 'items'}`} onClick={() => setDrawer(true)}><ShoppingBag aria-hidden />{count > 0 && <span>{count}</span>}</button>
        </div>
      </div>
      {panel === 'search' && (
        <div id="search" className={s.search}>
          <form role="search" onSubmit={submit}>
            <input ref={input} type="search" aria-label="Search products" placeholder="Try “vitamin c” or “sensitive”" value={text} onChange={(e) => setText(e.target.value)} />
            <button className="button">Search</button>
          </form>
          {text.trim() && (
            <div role="status" className={s.results}>
              {found.length === 0 && <p>No products match “{text.trim()}”.</p>}
              <ul>
                {found.slice(0, 4).map((p) => (
                  <li key={p.slug}><Link to={`/product/${p.slug}`}><Shot name={p.slug} alt="" sizes="72px" /><span>{p.name}<small>{money(p.price)}</small></span></Link></li>
                ))}
              </ul>
              {found.length > 4 && <Link className="link" to={`/shop?${new URLSearchParams({ q: text.trim() })}`}>See all {found.length} results</Link>}
            </div>
          )}
        </div>
      )}
    </header>
  )
}
