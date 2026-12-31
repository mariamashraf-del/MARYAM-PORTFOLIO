import { Bell, Menu, Moon, Settings, Sun, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router'
import { getAlerts } from '../lib/alerts'
import { today } from '../lib/dates'
import { useScopedPath } from '../lib/useScope'
import { useWorkspace } from '../store/workspace'
import s from './Header.module.css'

const pages = [['/', 'Overview'], ['/analytics', 'Analytics'], ['/reports', 'Reports'], ['/customers', 'Customers'], ['/projects', 'Projects'], ['/team', 'Team']] as const
const scoped = ['/', '/analytics', '/reports']

export default function Header() {
  const data = useWorkspace((st) => st.data)
  const theme = useWorkspace((st) => st.theme)
  const setTheme = useWorkspace((st) => st.setTheme)
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()
  const keep = useScopedPath()
  const unread = useMemo(() => getAlerts(data, today()).filter((a) => !data.read.includes(a.id)).length, [data])
  const dark = theme === 'dark' || (theme === 'system' && document.documentElement.dataset.theme === 'dark')
  useEffect(() => setOpen(false), [pathname])

  return (
    <header className={`app ${s.header}`} onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>
      <Link className={s.brand} to={keep('/')} aria-label="Nexora, overview">
        <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true"><path fill="var(--fill)" d="M0 0h32v32H0z" /><path d="M7 25V12h5v13zM14 25V16h5v9zM21 25V7h5v18z" fill="var(--on-fill)" /></svg>
        Nexora
      </Link>
      <nav id="nav" className={s.nav} data-open={open} aria-label="Main">
        {pages.map(([to, label]) => <NavLink key={to} to={scoped.includes(to) ? keep(to) : to} end={to === '/'}>{label}</NavLink>)}
      </nav>
      <div className={s.tools}>
        <span className={s.space}>{data.settings.workspace}</span>
        <button className={s.icon} aria-label={dark ? 'Use light theme' : 'Use dark theme'} onClick={() => setTheme(dark ? 'light' : 'dark')}>{dark ? <Sun size={20} /> : <Moon size={20} />}</button>
        <NavLink className={s.icon} to="/notifications" aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}><Bell size={20} />{unread > 0 && <b>{unread}</b>}</NavLink>
        <NavLink className={s.icon} to="/settings" aria-label="Settings"><Settings size={20} /></NavLink>
        <button className={`${s.icon} ${s.menu}`} aria-expanded={open} aria-controls="nav" aria-label={open ? 'Close menu' : 'Open menu'} onClick={() => setOpen(!open)}>{open ? <X size={22} /> : <Menu size={22} />}</button>
      </div>
    </header>
  )
}
