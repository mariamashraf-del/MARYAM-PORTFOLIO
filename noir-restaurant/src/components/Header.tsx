import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router'
import { formatDay, useBooking } from '../lib/booking'
import s from './Header.module.css'

const links = [
  { to: '/menu', label: 'Menu' },
  { to: '/about', label: 'About' },
  { to: '/gallery', label: 'Gallery' },
  { to: '/visit', label: 'Visit' },
]

export default function Header() {
  const location = useLocation()
  const booking = useBooking()
  const [open, setOpen] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)

  useEffect(() => setOpen(false), [location])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      toggle.current?.focus()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  const table = booking ? `Your table: ${formatDay(booking.date, { weekday: 'short' })} ${booking.time}` : 'Reserve'

  return (
    <header className={s.header}>
      <Link className={s.logo} to="/" aria-label="NOIR, home">NOIR</Link>
      <button ref={toggle} className={s.toggle} aria-expanded={open} aria-controls="site-nav" onClick={() => setOpen(!open)}>
        {open ? 'Close' : 'More'}
      </button>
      <nav id="site-nav" className={s.nav} data-open={open || undefined} aria-label="Main">
        {links.map((l) => <NavLink key={l.to} to={l.to}>{l.label}</NavLink>)}
        <NavLink className={s.reserve} to="/reserve">{table}</NavLink>
      </nav>
    </header>
  )
}
