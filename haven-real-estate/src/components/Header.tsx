import { Heart, Menu, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router'
import { useHaven, useHomes } from '../store/haven'
import s from './Header.module.css'

export default function Header() {
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()
  const ids = useHaven((st) => st.saved)
  const homes = useHomes()
  const saved = ids.filter((id) => homes.some((h) => h.id === id)).length
  useEffect(() => setOpen(false), [pathname])
  return (
    <header className={s.header} onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>
      <Link className={s.brand} to="/" aria-label="Haven, home"><svg viewBox="0 0 32 32" width="34" height="34" aria-hidden="true"><path fill="var(--yellow)" d="M0 0h32v32H0z" /><path d="M7 26V13l9-7 9 7v13h-6v-8h-6v8z" fill="var(--ink)" /></svg>Haven</Link>
      <nav id="nav" className={s.nav} data-open={open} aria-label="Main">
        <NavLink to="/homes">Homes</NavLink><NavLink to="/agents">Agents</NavLink><NavLink to="/contact">Contact</NavLink><NavLink to="/office">Office</NavLink>
      </nav>
      <NavLink className={s.saved} to="/saved" aria-label={`Saved homes, ${saved}`}><Heart size={20} fill={saved ? 'var(--heart)' : 'none'} stroke={saved ? 'var(--heart)' : 'currentColor'} aria-hidden="true" /><span>Saved</span>{saved > 0 && <b>{saved}</b>}</NavLink>
      <button className={s.menu} aria-expanded={open} aria-controls="nav" aria-label={open ? 'Close menu' : 'Open menu'} onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</button>
    </header>
  )
}
