import { Menu, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router'
import { bySlot, hasStarted } from '../lib/schedule'
import { useBookings } from '../store/bookings'
import s from './Header.module.css'

export default function Header() {
  const location = useLocation()
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const { bookings, now } = useBookings()
  const mine = bookings.filter((b) => b.source === 'online' && b.status !== 'cancelled' && !hasStarted(b, now)).sort(bySlot).length

  useEffect(() => setOpen(false), [location])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); button.current?.focus() } }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <header className={s.header}>
      <Link className={s.logo} to="/">
        <svg viewBox="0 0 30 20" width="30" height="20" aria-hidden="true"><path d="M0 4h8v12H0zM22 4h8v12h-8z" fill="var(--mint)" /><path d="M10 0h10v20H10z" fill="var(--green)" /></svg>
        Clinova
      </Link>
      <button ref={button} className={s.toggle} aria-label="Menu" aria-expanded={open} aria-controls="menu" onClick={() => setOpen(!open)}>{open ? <X aria-hidden /> : <Menu aria-hidden />}</button>
      <nav id="menu" aria-label="Main" data-open={open || undefined}>
        <NavLink to="/doctors">Doctors</NavLink>
        <NavLink to="/visit">Your visit</NavLink>
        <NavLink to="/appointments">My appointments{mine > 0 && <span className={s.count}>{mine}</span>}</NavLink>
        <NavLink to="/admin">Clinic desk</NavLink>
      </nav>
    </header>
  )
}
