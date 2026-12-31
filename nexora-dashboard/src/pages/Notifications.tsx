import { Mail, MailOpen } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router'
import AlertList from '../components/AlertList'
import { useQuery } from '../components/DataTable'
import { alertKinds, type AlertKind } from '../data/types'
import { getAlerts, type Alert } from '../lib/alerts'
import { sayAgo, sayDay, today, toIndex } from '../lib/dates'
import { usePageMeta } from '../lib/usePageMeta'
import { useWorkspace } from '../store/workspace'
import s from './pages.module.css'

export default function Notifications() {
  usePageMeta('Notifications', 'What changed and what needs a look.')
  const data = useWorkspace((st) => st.data)
  const setRead = useWorkspace((st) => st.setRead)
  const query = useQuery()
  const now = today()
  const all = useMemo(() => getAlerts(data, now), [data, now])
  const isUnread = (a: Alert) => !data.read.includes(a.id)
  const unread = all.filter(isUnread)
  const kind = query.get('kind') as AlertKind | ''
  const only = query.get('show') === 'unread'
  const list = all.filter((a) => (!kind || a.kind === kind) && (!only || isUnread(a)))
  const groups = [...new Set(list.map((a) => a.day))].map((day) => ({ day, list: list.filter((a) => a.day === day) }))

  return (
    <div className="page">
      <div className={s.top}><h1>Notifications</h1><p className={s.soft}>{unread.length ? `${unread.length} unread` : 'All read'}</p>{unread.length > 0 && <button className="button" onClick={() => setRead(unread.map((a) => a.id), true)}>Mark all as read</button>}</div>
      <div className={s.filters}>
        <div className={s.toggle} role="group" aria-label="Show"><button aria-pressed={!only} onClick={() => query.set({ show: '' })}>All</button><button aria-pressed={only} onClick={() => query.set({ show: 'unread' })}>Unread</button></div>
        <select aria-label="Kind" value={kind} onChange={(e) => query.set({ kind: e.target.value })}><option value="">Every kind</option>{Object.entries(alertKinds).map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select>
        <Link to="/settings#alerts">Choose what to be told about</Link>
      </div>
      <div className={s.days}>
        {groups.length === 0 && <p className={s.soft}>{only ? 'Nothing unread here.' : 'No notifications of this kind in the last 45 days.'}</p>}
        {groups.map((g) => (
          <section key={g.day}>
            <h2>{sayAgo(g.day, now)}{toIndex(now) - toIndex(g.day) > 1 && <span>{sayDay(g.day)}</span>}</h2>
            <AlertList list={g.list} unread={isUnread} action={(a) => { const u = isUnread(a); return <button className={s.read} aria-label={`Mark as ${u ? 'read' : 'unread'}: ${a.title}`} title={`Mark as ${u ? 'read' : 'unread'}`} onClick={() => setRead([a.id], u)}>{u ? <Mail size={19} /> : <MailOpen size={19} />}</button> }} />
          </section>
        ))}
      </div>
    </div>
  )
}
