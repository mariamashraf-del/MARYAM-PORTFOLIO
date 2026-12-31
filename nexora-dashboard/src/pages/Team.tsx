import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import Meter from '../components/Meter'
import PersonForm from '../components/PersonForm'
import Tag from '../components/Tag'
import type { Person } from '../data/types'
import { today } from '../lib/dates'
import { plural, usd } from '../lib/format'
import { isPaying, latest, weeklyLoad, worth } from '../lib/metrics'
import { usePageMeta } from '../lib/usePageMeta'
import { useWorkspace } from '../store/workspace'
import s from './pages.module.css'

export default function Team() {
  usePageMeta('Team', 'Who works on what, and who has too much.')
  const { people, projects, customers, settings } = useWorkspace((st) => st.data)
  const [form, setForm] = useState<Person | 'new' | null>(null)
  const [q, setQ] = useState('')
  const now = today()
  const rows = people.map((p) => {
    const accounts = customers.filter((c) => c.owner === p.id && isPaying(c))
    return { p, load: weeklyLoad(p, projects, now), active: projects.filter((x) => x.status === 'Active' && x.people.includes(p.id)).length, accounts: accounts.length, revenue: accounts.reduce((n, c) => n + worth(latest(c), settings.prices), 0) }
  }).filter(({ p }) => `${p.name} ${p.role}`.toLowerCase().includes(q.trim().toLowerCase())).sort((a, b) => b.load / b.p.capacity - a.load / a.p.capacity)

  return (
    <div className="page">
      <div className={s.top}><h1>Team</h1><p className={s.soft}>{plural(people.length, 'person', 'people')}</p><button className="button primary" onClick={() => setForm('new')}><Plus size={18} aria-hidden="true" />Add person</button></div>
      <p className={s.lede}>Hours a week each person needs to finish their active projects on time, against the hours they have. Most loaded first.</p>
      <label className={s.find}><span className="sr">Search people</span><input type="search" placeholder="Search name or role" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      {rows.length === 0 && <p className={s.soft}>Nobody matches “{q}”.</p>}
      <ul className={s.people}>
        {rows.map(({ p, load, active, accounts, revenue }) => (
          <li key={p.id}>
            <div><h2><button className={s.name} onClick={() => setForm(p)}>{p.name}</button></h2><p>{p.role}</p></div>
            <div className={s.load}><p><span><strong>{Math.round(load)}</strong> of {p.capacity} hours a week</span>{load > p.capacity && <Tag>Overloaded</Tag>}</p><Meter value={load} max={p.capacity} label={`${p.name}’s weekly hours`} /></div>
            <p>{active ? <Link to={`/projects?person=${p.id}&status=Active`}>{plural(active, 'active project')}</Link> : <span className={s.soft}>No active projects</span>}</p>
            <p>{accounts ? <Link to={`/customers?owner=${p.id}`}>{plural(accounts, 'customer')}, {usd(revenue)} a month</Link> : <span className={s.soft}>No customers</span>}</p>
          </li>
        ))}
      </ul>
      {form && <PersonForm person={form === 'new' ? undefined : form} onClose={() => setForm(null)} />}
    </div>
  )
}
