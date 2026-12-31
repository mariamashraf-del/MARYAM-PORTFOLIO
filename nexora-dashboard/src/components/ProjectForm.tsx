import { useRef, useState, type FormEvent } from 'react'
import { projectStatuses, type Project, type ProjectStatus } from '../data/types'
import { isDay, shift, today } from '../lib/dates'
import { focusError, whole } from '../lib/validate'
import { useWorkspace } from '../store/workspace'
import Dialog, { Confirm } from './Dialog'
import Field from './Field'
import s from './Dialog.module.css'

export default function ProjectForm({ project, onClose }: { project?: Project; onClose: () => void }) {
  const { data, saveProject, deleteProject } = useWorkspace()
  const customers = [...data.customers].sort((a, b) => a.name.localeCompare(b.name))
  const [v, setV] = useState({ name: project?.name ?? '', customer: project?.customer ?? '', lead: project?.lead ?? data.people[0].id, status: project?.status ?? ('Planned' as ProjectStatus), start: project?.start ?? today(), due: project?.due ?? shift(today(), 30), hours: String(project?.hours ?? 40), logged: String(project?.logged ?? 0) })
  const [team, setTeam] = useState(project?.people ?? [])
  const [tried, setTried] = useState(false)
  const [asking, setAsking] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value })
  const hours = whole(v.hours)
  const logged = whole(v.logged)
  const errors: Partial<Record<keyof typeof v, string>> = {}
  if (!v.name.trim()) errors.name = 'Enter a project name.'
  if (!v.customer) errors.customer = 'Choose a customer.'
  if (!isDay(v.start)) errors.start = 'Choose a start date.'
  if (!isDay(v.due)) errors.due = 'Choose a due date.'
  else if (v.due < v.start) errors.due = 'The due date must be after the start.'
  if (!hours || hours > 10_000) errors.hours = 'Enter a whole number from 1 to 10,000.'
  if (logged === null || logged > 20_000) errors.logged = 'Enter a whole number, or 0.'
  const e = tried ? errors : {}

  if (asking) return <Confirm title={`Delete ${project!.name}?`} action="Delete project" onClose={() => setAsking(false)} onConfirm={() => { deleteProject(project!.id); onClose() }}><p>It disappears from the list, the timeline, reports and everyone’s workload.</p></Confirm>

  const submit = (ev: FormEvent) => {
    ev.preventDefault()
    setTried(true)
    if (Object.keys(errors).length) return focusError(form.current)
    saveProject({ ...v, name: v.name.trim(), hours: hours!, logged: logged!, people: [...new Set([v.lead, ...team])], finished: v.status === 'Done' ? (project?.finished ?? today()) : null }, project?.id)
    onClose()
  }
  return (
    <Dialog title={project ? 'Edit project' : 'Add project'} onClose={onClose}>
      <form ref={form} className={s.form} onSubmit={submit} noValidate>
        <Field label="Project" error={e.name} wide><input value={v.name} maxLength={60} onChange={set('name')} /></Field>
        <Field label="Customer" error={e.customer}><select value={v.customer} onChange={set('customer')}><option value="">Choose</option>{customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
        <Field label="Status"><select value={v.status} onChange={set('status')}>{projectStatuses.map((p) => <option key={p}>{p}</option>)}</select></Field>
        <Field label="Start" error={e.start}><input type="date" value={v.start} onChange={set('start')} /></Field>
        <Field label="Due" error={e.due}><input type="date" value={v.due} onChange={set('due')} /></Field>
        <Field label="Planned hours" error={e.hours}><input inputMode="numeric" value={v.hours} onChange={set('hours')} /></Field>
        <Field label="Hours logged" error={e.logged}><input inputMode="numeric" value={v.logged} onChange={set('logged')} /></Field>
        <Field label="Lead" wide><select value={v.lead} onChange={set('lead')}>{data.people.map((p) => <option key={p.id} value={p.id}>{p.name}, {p.role.toLowerCase()}</option>)}</select></Field>
        <fieldset><legend>Also working on it</legend><div className={s.checks}>{data.people.filter((p) => p.id !== v.lead).map((p) => <label key={p.id}><input type="checkbox" checked={team.includes(p.id)} onChange={() => setTeam(team.includes(p.id) ? team.filter((x) => x !== p.id) : [...team, p.id])} />{p.name}</label>)}</div></fieldset>
        <div className={`${s.actions} ${s.wide}`}><button className="button primary">{project ? 'Save project' : 'Add project'}</button><button type="button" className="button" onClick={onClose}>Cancel</button>{project && <button type="button" className="button danger" onClick={() => setAsking(true)}>Delete</button>}</div>
      </form>
    </Dialog>
  )
}
