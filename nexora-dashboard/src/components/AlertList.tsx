import { AlertTriangle, CalendarClock, CircleAlert, TrendingUp } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { Alert } from '../lib/alerts'
import { useWorkspace } from '../store/workspace'
import s from './lists.module.css'

const icons = { good: TrendingUp, warn: AlertTriangle, bad: CircleAlert, info: CalendarClock }

export default function AlertList({ list, unread, action }: { list: Alert[]; unread?: (a: Alert) => boolean; action?: (a: Alert) => ReactNode }) {
  const setRead = useWorkspace((st) => st.setRead)
  return (
    <ul className={s.alerts}>
      {list.map((a) => {
        const Icon = icons[a.tone]
        return <li key={a.id} data-unread={unread?.(a) || undefined}><Icon size={20} data-tone={a.tone} aria-hidden="true" /><div><Link to={a.to} onClick={() => setRead([a.id], true)}>{a.title}</Link><p>{a.detail}</p></div>{action?.(a)}</li>
      })}
    </ul>
  )
}
