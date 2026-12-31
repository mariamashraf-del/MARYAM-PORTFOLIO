import type { AlertKind, Data } from '../data/types'
import { sayDay, toIndex, type Day } from './dates'
import { pct, usd } from './format'
import { hoursLeft, isLate, movements, usageChange, weeklyLoad } from './metrics'

export interface Alert { id: string; kind: AlertKind; tone: 'good' | 'warn' | 'bad' | 'info'; day: Day; title: string; detail: string; to: string }

const WINDOW = 45

/** Notifications are worked out from the data, so they can't disagree with the charts. */
export function getAlerts(data: Data, now: Day): Alert[] {
  const { customers, projects, people, settings } = data
  const i = toIndex(now)
  const list: Alert[] = []
  for (const m of movements(customers, { from: i - WINDOW, to: i }, settings.prices)) {
    const base = { day: m.day, to: `/customers?open=${m.customer.id}` }
    const id = `${m.customer.id}:${m.day}`
    const size = `${m.after.seats} seats on ${m.after.plan}`
    if (m.move === 'New') list.push({ ...base, id: `joined:${id}`, kind: 'joined', tone: 'good', title: `${m.customer.name} joined`, detail: `${size}, ${usd(m.amount)} a month` })
    else if (m.move === 'Churn') list.push({ ...base, id: `left:${id}`, kind: 'left', tone: 'bad', title: `${m.customer.name} cancelled`, detail: `${usd(-m.amount)} a month lost` })
    else list.push({ ...base, id: `seats:${id}:${m.after.seats}`, kind: 'seats', tone: m.amount > 0 ? 'good' : 'warn', title: `${m.customer.name} ${m.amount > 0 ? 'grew' : 'cut back'}`, detail: `Now ${size}, ${usd(Math.abs(m.amount))} a month ${m.amount > 0 ? 'more' : 'less'}` })
  }
  for (const c of customers) {
    const change = usageChange(c, i)
    if (change !== null && change < -0.2) list.push({ id: `usage:${c.id}`, kind: 'usage', tone: 'warn', day: now, title: `${c.name} is using Nexora less`, detail: `Sessions fell ${pct(-change, 0)} in two weeks`, to: `/customers?open=${c.id}` })
  }
  for (const p of projects) {
    const customer = customers.find((c) => c.id === p.customer)?.name ?? 'a deleted customer'
    const to = `/projects?q=${encodeURIComponent(`${p.name} ${customer}`)}`
    if (isLate(p, now)) list.push({ id: `late:${p.id}:${p.due}`, kind: 'project', tone: 'bad', day: p.due, title: `${p.name} for ${customer} is late`, detail: `Was due ${sayDay(p.due)}, ${Math.round(hoursLeft(p))} hours left`, to })
    else if (p.status === 'Active' && toIndex(p.due) - i <= 10) list.push({ id: `due:${p.id}:${p.due}`, kind: 'project', tone: 'info', day: now, title: `${p.name} for ${customer} is due soon`, detail: `Due ${sayDay(p.due)}, ${Math.round(hoursLeft(p))} hours left`, to })
  }
  for (const p of people) {
    const load = weeklyLoad(p, projects, now)
    if (load > p.capacity) list.push({ id: `workload:${p.id}`, kind: 'workload', tone: 'warn', day: now, title: `${p.name} has too much work`, detail: `Needs ${Math.round(load)} hours a week, has ${p.capacity}`, to: '/team' })
  }
  return list.filter((a) => settings.alerts[a.kind]).sort((a, b) => b.day.localeCompare(a.day))
}
