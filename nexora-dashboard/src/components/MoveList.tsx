import { Link } from 'react-router'
import { sayShort } from '../lib/dates'
import { signed, usd } from '../lib/format'
import type { Movement } from '../lib/metrics'
import s from './lists.module.css'

const say = (m: Movement) =>
  m.move === 'New' ? `Joined on ${m.after.plan}, ${m.after.seats} seats` : m.move === 'Churn' ? `Left ${m.after.plan}` : m.before!.plan !== m.after.plan ? `${m.before!.plan} to ${m.after.plan}, ${m.after.seats} seats` : `${m.before!.seats} to ${m.after.seats} seats`

export default function MoveList({ list }: { list: Movement[] }) {
  if (!list.length) return <p className={s.none}>No revenue changes in this period.</p>
  return <ul className={s.moves}>{list.map((m) => <li key={`${m.customer.id}${m.day}`}><i style={{ background: `var(--m-${m.move.toLowerCase()})` }} aria-hidden="true" /><div><Link to={`/customers?open=${m.customer.id}`}>{m.customer.name}</Link><p>{say(m)}, {sayShort(m.day)}</p></div><strong>{signed(m.amount, usd)}</strong></li>)}</ul>
}
