import { Plus } from 'lucide-react'
import { useState } from 'react'
import DataTable, { useQuery, type Column } from '../components/DataTable'
import Meter from '../components/Meter'
import ProjectForm from '../components/ProjectForm'
import Tag from '../components/Tag'
import Timeline from '../components/Timeline'
import { projectStatuses, type Project } from '../data/types'
import { sayAgo, sayDay, today } from '../lib/dates'
import { plural } from '../lib/format'
import { isLate } from '../lib/metrics'
import { usePageMeta } from '../lib/usePageMeta'
import { useWorkspace } from '../store/workspace'
import s from './pages.module.css'

export default function Projects() {
  usePageMeta('Projects', 'Customer projects with their people, hours and due dates.')
  const { projects, customers, people } = useWorkspace((st) => st.data)
  const query = useQuery()
  const [form, setForm] = useState<Project | 'new' | null>(null)
  const now = today()
  const [status, person] = ['status', 'person'].map(query.get)
  const timeline = query.get('view') === 'timeline'
  const customerOf = (p: Project) => customers.find((c) => c.id === p.customer)?.name ?? 'Deleted customer'
  const nameOf = (id: string) => people.find((p) => p.id === id)?.name ?? 'Nobody'
  // A search is a request to find something, so it also looks at finished projects.
  const shown = projects.filter((p) => (!person || p.people.includes(person)) && (status === 'all' || (status === 'Late' ? isLate(p, now) : status ? p.status === status : p.status !== 'Done' || !!query.get('q'))))
  const hours = shown.reduce((n, p) => n + p.logged, 0)

  const columns: Column<Project>[] = [
    { key: 'name', label: 'Project', sort: (p) => p.name, cell: (p) => <button className={s.name} onClick={() => setForm(p)}>{p.name}</button> },
    { key: 'customer', label: 'Customer', sort: customerOf, cell: customerOf },
    { key: 'status', label: 'Status', sort: (p) => projectStatuses.indexOf(p.status), cell: (p) => <span className={s.tags}><Tag>{p.status}</Tag>{isLate(p, now) && <Tag>Late</Tag>}</span> },
    { key: 'lead', label: 'Lead', sort: (p) => nameOf(p.lead), cell: (p) => <>{nameOf(p.lead)}{p.people.length > 1 && <span className={s.soft}> and {p.people.length - 1} more</span>}</> },
    { key: 'hours', label: 'Hours used', sort: (p) => p.logged / p.hours, end: true, cell: (p) => <span className={s.hours}>{p.logged} of {p.hours}<Meter value={p.logged} max={p.hours} label={`Hours used on ${p.name}`} /></span> },
    { key: 'due', label: 'Due', date: true, sort: (p) => p.due, cell: (p) => <>{sayDay(p.due)} <span className={s.soft}>{p.status !== 'Done' && sayAgo(p.due, now)}</span></> },
  ]
  const filters = (
    <>
      <select aria-label="Status" value={status} onChange={(e) => query.set({ status: e.target.value })}><option value="">Open projects</option><option value="Late">Late</option>{projectStatuses.map((p) => <option key={p}>{p}</option>)}<option value="all">All projects</option></select>
      <select aria-label="Person" value={person} onChange={(e) => query.set({ person: e.target.value })}><option value="">Everyone</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
    </>
  )

  return (
    <div className="page">
      <div className={s.top}>
        <h1>Projects</h1><p className={s.soft}>{plural(hours, 'hour')} logged on {plural(shown.length, 'project')}</p>
        <div className={s.toggle} role="group" aria-label="View"><button aria-pressed={!timeline} onClick={() => query.set({ view: '' })}>List</button><button aria-pressed={timeline} onClick={() => query.set({ view: 'timeline' })}>Timeline</button></div>
        <button className="button primary" onClick={() => setForm('new')}><Plus size={18} aria-hidden="true" />Add project</button>
      </div>
      {timeline ? <><div className={s.filters}>{filters}</div><Timeline projects={shown} customerOf={customerOf} onOpen={setForm} /></> : (
        <DataTable rows={shown} columns={columns} id={(p) => p.id} text={(p) => `${p.name} ${customerOf(p)} ${p.people.map(nameOf).join(' ')}`} search="Search project, customer or person" noun="project" sorted="due">{filters}</DataTable>
      )}
      {form && <ProjectForm project={form === 'new' ? undefined : form} onClose={() => setForm(null)} />}
    </div>
  )
}
