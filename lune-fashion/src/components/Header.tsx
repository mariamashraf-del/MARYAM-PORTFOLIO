import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router'
import { collections } from '../data/collections'
import Phase from './Phase'
import Picture from './Picture'
import s from './Header.module.css'

const links = [
  { to: '/pieces', label: 'Pieces' },
  { to: '/story', label: 'Story' },
  { to: '/editorial', label: 'Editorial' },
  { to: '/contact', label: 'Contact' },
]

export default function Header() {
  const location = useLocation()
  const [open, setOpen] = useState<'collections' | 'mobile' | null>(null)
  const [preview, setPreview] = useState(0)
  const root = useRef<HTMLElement>(null)
  const collectionsButton = useRef<HTMLButtonElement>(null)
  const mobileButton = useRef<HTMLButtonElement>(null)

  useEffect(() => setOpen(null), [location])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      ;(open === 'mobile' ? mobileButton : collectionsButton).current?.focus()
      setOpen(null)
    }
    const onPointer = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(null)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointer)
    if (open === 'mobile') document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointer)
      document.body.style.overflow = ''
    }
  }, [open])

  // The mobile menu does not exist on wide screens, so close it when the window grows.
  useEffect(() => {
    const wide = window.matchMedia('(min-width: 800px)')
    const close = () => setOpen(null)
    wide.addEventListener('change', close)
    return () => wide.removeEventListener('change', close)
  }, [])

  const toggle = (menu: 'collections' | 'mobile') => setOpen((now) => (now === menu ? null : menu))

  return (
    <header ref={root} className={s.header} data-open={open ?? undefined}>
      <div className={s.bar}>
        <Link to="/" className={s.logo} aria-label="LUNE, home">LUNE</Link>

        <nav className={s.nav} aria-label="Main">
          <button
            ref={collectionsButton}
            aria-expanded={open === 'collections'}
            aria-controls="collections-menu"
            onClick={() => toggle('collections')}
          >
            Collections
          </button>
          {links.map((l) => <NavLink key={l.to} to={l.to}>{l.label}</NavLink>)}
        </nav>

        <button
          ref={mobileButton}
          className={s.menuButton}
          aria-expanded={open === 'mobile'}
          aria-controls="mobile-menu"
          onClick={() => toggle('mobile')}
        >
          {open === 'mobile' ? 'Close' : 'Menu'}
        </button>
      </div>

      {open === 'collections' && (
        <div id="collections-menu" className={s.panel}>
          <ul className={s.phases}>
            {collections.map((c, i) => (
              <li key={c.slug}>
                <Link to={`/collections/${c.slug}`} onMouseEnter={() => setPreview(i)} onFocus={() => setPreview(i)}>
                  <Phase phase={c.slug} size={26} />
                  <span>{c.name}</span>
                  <small>{c.tone}</small>
                </Link>
              </li>
            ))}
            <li><Link className={s.all} to="/collections">See all four together</Link></li>
          </ul>
          <Picture key={preview} className={s.preview} photo={collections[preview].photo} sizes="30vw" decorative />
        </div>
      )}

      {open === 'mobile' && (
        <nav id="mobile-menu" className={s.mobile} aria-label="Main">
          <ul>
            <li><Link to="/collections">Collections</Link></li>
            {links.map((l) => <li key={l.to}><Link to={l.to}>{l.label}</Link></li>)}
          </ul>
          <ul className={s.mobilePhases}>
            {collections.map((c) => (
              <li key={c.slug}><Link to={`/collections/${c.slug}`}><Phase phase={c.slug} />{c.name}</Link></li>
            ))}
          </ul>
        </nav>
      )}
    </header>
  )
}
