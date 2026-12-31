import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import ChartFrame from '../charts/ChartFrame'
import Series from '../charts/Series'
import type { Customer } from '../data/types'
import { sayDay, sayMonth, sayShort, today, toIndex } from '../lib/dates'
import { num, plural, usd, usdShort } from '../lib/format'
import { isPaying, joinedOn, latest, mrrOf, sessionsIn, worth } from '../lib/metrics'
import { useWorkspace } from '../store/workspace'
import CustomerForm from './CustomerForm'
import Dialog, { Confirm } from './Dialog'
import Tag from './Tag'
import s from './Panel.module.css'

export default function CustomerPanel({ customer: c, onClose }: { customer: Customer; onClose: () => void }) {
  const { data, editCustomer, deleteCustomer } = useWorkspace()
  const [mode, setMode] = useState<'edit' | 'end' | 'delete' | null>(null)
  const { prices } = data.settings
  const now = toIndex(today())
  const last = latest(c)
  const paying = isPaying(c)
  const projects = data.projects.filter((p) => p.customer === c.id)
  const weeks = useMemo(() => Array.from({ length: 26 }, (_, k) => now - (25 - k) * 7).filter((i) => i >= toIndex(joinedOn(c)) - 7), [c, now])
  const close = () => setMode(null)

  if (mode === 'edit') return <CustomerForm customer={c} onClose={close} />
  if (mode === 'end') return <Confirm title={`End ${c.name}’s subscription?`} action="End subscription" onClose={close} onConfirm={() => editCustomer(c.id, {}, { plan: last.plan, seats: 0 })}><p>They stop paying {usd(worth(last, prices))} a month from today. Their history stays in every chart, and the loss counts as churn.</p></Confirm>
  if (mode === 'delete') return <Confirm title={`Delete ${c.name}?`} action="Delete customer" onClose={close} onConfirm={() => { deleteCustomer(c.id); onClose() }}><p>This removes them{projects.length > 0 && ` and ${plural(projects.length, 'project')}`} from every page, including past revenue. To record that a customer left, end the subscription instead.</p></Confirm>

  return (
    <Dialog title={c.name} onClose={onClose} side>
      <dl className={s.facts}>
        <div><dt>Monthly revenue</dt><dd className={s.big}>{usd(worth(last, prices))}</dd></div>
        <div><dt>Plan</dt><dd>{paying ? `${last.plan}, ${plural(last.seats, 'seat')}` : <Tag>Left</Tag>}</dd></div>
        <div><dt>Sessions, last 30 days</dt><dd>{num(sessionsIn([c], { from: now - 29, to: now }))}</dd></div>
        <div><dt>Contact</dt><dd>{c.contact}<br /><a href={`mailto:${c.email}`}>{c.email}</a></dd></div>
        <div><dt>Account manager</dt><dd>{data.people.find((p) => p.id === c.owner)?.name ?? 'Nobody'}</dd></div>
        <div><dt>Region and source</dt><dd>{c.region}, {c.channel.toLowerCase()}</dd></div>
      </dl>
      <div className={s.actions}>
        <button className="button primary" onClick={() => setMode('edit')}>Edit</button>
        {paying && <button className="button" onClick={() => setMode('end')}>End subscription</button>}
        <button className="button danger" onClick={() => setMode('delete')}>Delete</button>
      </div>
      <ChartFrame title="Last six months" table={{ head: ['Week to', 'Monthly revenue', 'Sessions'], rows: weeks.map((i) => [sayDay(i), usd(mrrOf(c, i, prices)), num(sessionsIn([c], { from: i - 6, to: i }))]) }}>
        <h3 className={s.small}>Monthly revenue</h3>
        <Series kind="line" area height={170} label={`${c.name}, monthly revenue`} names={weeks.map((i) => sayDay(i))} axis={weeks.map((i) => sayShort(i))} format={usd} tick={usdShort} series={[{ label: 'Monthly revenue', color: 'var(--s1)', values: weeks.map((i) => mrrOf(c, i, prices)) }]} />
        <h3 className={s.small}>Sessions a week</h3>
        <Series kind="columns" height={150} label={`${c.name}, sessions a week`} names={weeks.map((i) => `Week to ${sayDay(i)}`)} axis={weeks.map((i) => sayShort(i))} format={num} series={[{ label: 'Sessions', color: 'var(--s1)', values: weeks.map((i) => sessionsIn([c], { from: i - 6, to: i })) }]} />
      </ChartFrame>
      <h3 className={s.heading}>Subscription history</h3>
      <ul className={s.list}>{[...c.changes].reverse().map((x, i, all) => <li key={x.day}><span>{sayDay(x.day)}</span><span>{x.seats ? `${x.plan}, ${plural(x.seats, 'seat')}` : 'Left'}{i === all.length - 1 && ', joined'}</span><strong>{usd(worth(x, prices))}</strong></li>)}</ul>
      <h3 className={s.heading}>Projects</h3>
      {projects.length ? <ul className={s.list}>{projects.map((p) => <li key={p.id}><Link to={`/projects?q=${encodeURIComponent(`${p.name} ${c.name}`)}`}>{p.name}</Link><Tag>{p.status}</Tag><span>{sayMonth(p.due)}</span></li>)}</ul> : <p className={s.none}>No projects yet.</p>}
    </Dialog>
  )
}
