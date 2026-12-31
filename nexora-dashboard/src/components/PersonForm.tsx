import { useRef, useState, type FormEvent } from 'react'
import type { Person } from '../data/types'
import { plural } from '../lib/format'
import { focusError, isEmail, whole } from '../lib/validate'
import { useWorkspace } from '../store/workspace'
import Dialog from './Dialog'
import Field from './Field'
import s from './Dialog.module.css'

export default function PersonForm({ person, onClose }: { person?: Person; onClose: () => void }) {
  const { data, savePerson, deletePerson } = useWorkspace()
  const others = data.people.filter((p) => p.id !== person?.id)
  const [v, setV] = useState({ name: person?.name ?? '', email: person?.email ?? '', role: person?.role ?? '', capacity: String(person?.capacity ?? 36) })
  const [tried, setTried] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [to, setTo] = useState(others[0]?.id ?? '')
  const form = useRef<HTMLFormElement>(null)
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value })
  const capacity = whole(v.capacity)
  const errors: Partial<Record<keyof typeof v, string>> = {}
  if (!v.name.trim()) errors.name = 'Enter a name.'
  if (!isEmail(v.email)) errors.email = 'Enter an email address, such as name@company.com.'
  else if (others.some((p) => p.email.toLowerCase() === v.email.trim().toLowerCase())) errors.email = 'Someone on the team already uses this email.'
  if (!v.role.trim()) errors.role = 'Enter a role.'
  if (!capacity || capacity > 60) errors.capacity = 'Enter a whole number from 1 to 60.'
  const e = tried ? errors : {}

  if (removing && person) {
    const work = data.projects.filter((p) => p.people.includes(person.id)).length
    const accounts = data.customers.filter((c) => c.owner === person.id).length
    return (
      <Dialog title={`Remove ${person.name}?`} onClose={() => setRemoving(false)}>
        <div className={s.text}>
          <p>{work || accounts ? `They have ${plural(work, 'project')} and ${plural(accounts, 'customer')}. Choose who takes over.` : 'They have no projects or customers.'}</p>
          {(work > 0 || accounts > 0) && <Field label="Hand over to"><select value={to} onChange={(x) => setTo(x.target.value)}>{others.map((p) => <option key={p.id} value={p.id}>{p.name}, {p.role.toLowerCase()}</option>)}</select></Field>}
        </div>
        <div className={s.actions}><button className="button danger" onClick={() => { deletePerson(person.id, to); onClose() }}>Remove person</button><button className="button" onClick={() => setRemoving(false)}>Keep</button></div>
      </Dialog>
    )
  }
  const submit = (ev: FormEvent) => {
    ev.preventDefault()
    setTried(true)
    if (Object.keys(errors).length) return focusError(form.current)
    savePerson({ name: v.name.trim(), email: v.email.trim(), role: v.role.trim(), capacity: capacity! }, person?.id)
    onClose()
  }
  return (
    <Dialog title={person ? 'Edit person' : 'Add person'} onClose={onClose}>
      <form ref={form} className={s.form} onSubmit={submit} noValidate>
        <Field label="Name" error={e.name}><input value={v.name} maxLength={60} onChange={set('name')} /></Field>
        <Field label="Email" error={e.email}><input type="email" value={v.email} maxLength={100} onChange={set('email')} /></Field>
        <Field label="Role" error={e.role}><input value={v.role} maxLength={60} onChange={set('role')} /></Field>
        <Field label="Project hours a week" error={e.capacity}><input inputMode="numeric" value={v.capacity} onChange={set('capacity')} /></Field>
        <div className={`${s.actions} ${s.wide}`}><button className="button primary">{person ? 'Save person' : 'Add person'}</button><button type="button" className="button" onClick={onClose}>Cancel</button>{person && others.length > 0 && <button type="button" className="button danger" onClick={() => setRemoving(true)}>Remove</button>}</div>
      </form>
    </Dialog>
  )
}
