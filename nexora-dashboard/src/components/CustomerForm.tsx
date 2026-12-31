import { useRef, useState, type FormEvent } from 'react'
import { channels, plans, regions, type Channel, type Customer, type Plan, type Region } from '../data/types'
import { usd } from '../lib/format'
import { isPaying, latest } from '../lib/metrics'
import { useWorkspace } from '../store/workspace'
import Dialog from './Dialog'
import Field from './Field'
import s from './Dialog.module.css'
import { focusError, isEmail, whole } from '../lib/validate'

export default function CustomerForm({ customer, onClose }: { customer?: Customer; onClose: () => void }) {
  const { data, addCustomer, editCustomer } = useWorkspace()
  const last = customer && latest(customer)
  const [v, setV] = useState({ name: customer?.name ?? '', contact: customer?.contact ?? '', email: customer?.email ?? '', region: customer?.region ?? regions[0], channel: customer?.channel ?? channels[0], owner: customer?.owner ?? data.people[0].id, plan: last?.plan ?? ('Team' as Plan), seats: String(last?.seats ?? 10) })
  const [tried, setTried] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  const least = customer && !isPaying(customer) ? 0 : 1
  const seats = whole(v.seats)
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value })
  const errors: Partial<Record<keyof typeof v, string>> = {}
  if (!v.name.trim()) errors.name = 'Enter the company name.'
  else if (data.customers.some((c) => c.id !== customer?.id && c.name.toLowerCase() === v.name.trim().toLowerCase())) errors.name = 'There is already a customer with this name.'
  if (!v.contact.trim()) errors.contact = 'Enter a contact person.'
  if (!isEmail(v.email)) errors.email = 'Enter an email address, such as name@company.com.'
  if (seats === null || seats < least || seats > 5000) errors.seats = `Enter a whole number from ${least} to 5,000.`
  const e = tried ? errors : {}

  const submit = (ev: FormEvent) => {
    ev.preventDefault()
    setTried(true)
    if (Object.keys(errors).length) return focusError(form.current)
    const { plan, seats: _, ...rest } = v
    const info = { ...rest, name: v.name.trim(), contact: v.contact.trim(), email: v.email.trim(), region: v.region as Region, channel: v.channel as Channel }
    if (customer) editCustomer(customer.id, info, { plan, seats: seats! })
    else addCustomer(info, { plan, seats: seats! })
    onClose()
  }
  const price = data.settings.prices[v.plan] * (seats ?? 0)
  return (
    <Dialog title={customer ? 'Edit customer' : 'Add customer'} onClose={onClose}>
      <form ref={form} className={s.form} onSubmit={submit} noValidate>
        <Field label="Company" error={e.name} wide><input value={v.name} maxLength={60} onChange={set('name')} /></Field>
        <Field label="Contact" error={e.contact}><input value={v.contact} maxLength={60} onChange={set('contact')} /></Field>
        <Field label="Email" error={e.email}><input type="email" value={v.email} maxLength={100} onChange={set('email')} /></Field>
        <Field label="Plan"><select value={v.plan} onChange={set('plan')}>{plans.map((p) => <option key={p} value={p}>{p}, {usd(data.settings.prices[p])} a seat</option>)}</select></Field>
        <Field label="Seats" error={e.seats} hint={`${usd(price)} a month from today`}><input inputMode="numeric" value={v.seats} onChange={set('seats')} /></Field>
        <Field label="Region"><select value={v.region} onChange={set('region')}>{regions.map((p) => <option key={p}>{p}</option>)}</select></Field>
        <Field label="Found us through"><select value={v.channel} onChange={set('channel')}>{channels.map((p) => <option key={p}>{p}</option>)}</select></Field>
        <Field label="Account manager" wide><select value={v.owner} onChange={set('owner')}>{data.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
        <div className={`${s.actions} ${s.wide}`}><button className="button primary">{customer ? 'Save customer' : 'Add customer'}</button><button type="button" className="button" onClick={onClose}>Cancel</button></div>
      </form>
    </Dialog>
  )
}
