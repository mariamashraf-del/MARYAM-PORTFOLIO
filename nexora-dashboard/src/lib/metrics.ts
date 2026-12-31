import { plans, type Change, type Customer, type Person, type Plan, type Project } from '../data/types'
import { sayDay, sayMonth, sayShort, toIndex } from './dates'

/** Every figure in Nexora is worked out here, from customers' subscription histories. */
export type Prices = Record<Plan, number>
export interface Range { from: number; to: number }
export const days = (r: Range) => r.to - r.from + 1
/** The same number of days, just before. */
export const previous = (r: Range): Range => ({ from: r.from - days(r), to: r.from - 1 })

export const latest = (c: Customer): Change => c.changes[c.changes.length - 1]
export const isPaying = (c: Customer) => latest(c).seats > 0
export const joinedOn = (c: Customer) => c.changes[0].day

/** What applied at the end of a day, or null before the customer joined. */
export function changeAt(c: Customer, i: number): Change | null {
  for (let k = c.changes.length - 1; k >= 0; k--) if (toIndex(c.changes[k].day) <= i) return c.changes[k]
  return null
}
export const worth = (x: Change | null, prices: Prices) => (x ? x.seats * prices[x.plan] : 0)
export const mrrOf = (c: Customer, i: number, prices: Prices) => worth(changeAt(c, i), prices)
export const mrrAt = (list: Customer[], i: number, prices: Prices) => list.reduce((n, c) => n + mrrOf(c, i, prices), 0)
export const payingAt = (list: Customer[], i: number) => list.filter((c) => (changeAt(c, i)?.seats ?? 0) > 0).length

export function mrrByPlan(list: Customer[], i: number, prices: Prices): Record<Plan, number> {
  const out = Object.fromEntries(plans.map((p) => [p, 0])) as Record<Plan, number>
  for (const c of list) { const x = changeAt(c, i); if (x) out[x.plan] += worth(x, prices) }
  return out
}

export const moves = ['New', 'Expansion', 'Contraction', 'Churn'] as const
export type Move = (typeof moves)[number]
export interface Movement { customer: Customer; day: string; move: Move; amount: number; before: Change | null; after: Change }

export function movements(list: Customer[], r: Range, prices: Prices): Movement[] {
  const out: Movement[] = []
  for (const customer of list) {
    customer.changes.forEach((after, k) => {
      const i = toIndex(after.day)
      if (i < r.from || i > r.to) return
      const before = customer.changes[k - 1] ?? null
      const was = worth(before, prices)
      const amount = worth(after, prices) - was
      if (amount === 0) return
      out.push({ customer, day: after.day, before, after, amount, move: was === 0 ? 'New' : after.seats === 0 ? 'Churn' : amount > 0 ? 'Expansion' : 'Contraction' })
    })
  }
  return out.sort((a, b) => b.day.localeCompare(a.day))
}
export function sumMoves(list: Movement[]): Record<Move, number> {
  const out = { New: 0, Expansion: 0, Contraction: 0, Churn: 0 }
  for (const m of list) out[m.move] += m.amount
  return out
}

/** What customers who were paying before the period pay at its end, as a share. New customers don't count. */
export function netRetention(list: Customer[], r: Range, prices: Prices): number | null {
  const before = list.filter((c) => mrrOf(c, r.from - 1, prices) > 0)
  const start = mrrAt(before, r.from - 1, prices)
  return start ? mrrAt(before, r.to, prices) / start : null
}

const noise = (a: number, b: number) => { let h = Math.imul(a ^ 0x9e3779b9, 2654435761) ^ Math.imul(b, 1597334677); h = Math.imul(h ^ (h >>> 15), 2246822507); return ((h ^ (h >>> 13)) >>> 0) / 2 ** 32 }
const number = (id: string) => { let h = 7; for (let k = 0; k < id.length; k++) h = Math.imul(h, 31) + id.charCodeAt(k); return h | 0 }

/** Sessions on one day: seats times habit, quieter at weekends, fading if the customer is drifting away. */
export function sessionsOf(c: Customer, i: number): number {
  const seats = changeAt(c, i)?.seats ?? 0
  if (!seats) return 0
  const weekday = (i + 4) % 7 // day 0 was a Thursday
  const rest = weekday === 0 || weekday === 6 ? 0.18 : 1
  const fade = c.fading && i > toIndex(c.fading) ? Math.max(0.12, 1 - (i - toIndex(c.fading)) * 0.03) : 1
  return Math.round(seats * c.habit * rest * fade * (0.86 + noise(number(c.id), i) * 0.28))
}
export function sessionsIn(list: Customer[], r: Range): number {
  let n = 0
  for (const c of list) for (let i = r.from; i <= r.to; i++) n += sessionsOf(c, i)
  return n
}

export interface Bucket extends Range { label: string; short: string }
export type Grain = 'day' | 'week' | 'month'
export const grainFor = (r: Range): Grain => (days(r) <= 45 ? 'day' : days(r) <= 200 ? 'week' : 'month')
export function buckets(r: Range, grain: Grain = grainFor(r)): Bucket[] {
  const out: Bucket[] = []
  const odd = days(r) % 7
  for (let from = r.from; from <= r.to; ) {
    let to = from
    // Weeks are counted back from the last day, so the newest one is always whole.
    if (grain === 'week') to = from + (from === r.from && odd ? odd : 7) - 1
    if (grain === 'month') { const d = new Date(from * 86400_000); to = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0) / 86400_000 }
    to = Math.min(to, r.to)
    out.push({ from, to, short: grain === 'month' ? sayMonth(from) : sayShort(from), label: grain === 'day' ? sayDay(from) : grain === 'month' ? sayMonth(from) : `${sayShort(from)} to ${sayShort(to)}` })
    from = to + 1
  }
  return out
}

const quarter = (i: number) => { const d = new Date(i * 86400_000); return d.getUTCFullYear() * 4 + Math.floor(d.getUTCMonth() / 3) }
const quarterEnd = (q: number) => Date.UTC(Math.floor(q / 4), (q % 4) * 3 + 3, 0) / 86400_000
export interface Cohort { label: string; size: number; kept: number[] }
/** Of the customers who joined in each quarter, the share still paying at the end of every quarter since. */
export function cohorts(list: Customer[], to: number, count = 8): Cohort[] {
  const last = quarter(to)
  return Array.from({ length: count }, (_, k) => last - count + 1 + k).map((q) => {
    const group = list.filter((c) => quarter(toIndex(joinedOn(c))) === q && toIndex(joinedOn(c)) <= to)
    const kept = group.length === 0 ? [] : Array.from({ length: last - q + 1 }, (_, k) => payingAt(group, Math.min(to, quarterEnd(q + k))) / group.length)
    return { label: `Q${(q % 4) + 1} ${Math.floor(q / 4)}`, size: group.length, kept }
  }).filter((c) => c.size > 0)
}

/** Use in the last two weeks against the two weeks before. Null when there is too little to compare. */
export function usageChange(c: Customer, to: number): number | null {
  if (!changeAt(c, to)?.seats || toIndex(joinedOn(c)) > to - 27) return null
  const before = sessionsIn([c], { from: to - 27, to: to - 14 })
  return before ? sessionsIn([c], { from: to - 13, to }) / before - 1 : null
}

export const isLate = (p: Project, now: string) => p.status !== 'Done' && p.due < now
export const hoursLeft = (p: Project) => (p.status === 'Done' ? 0 : Math.max(0, p.hours - p.logged))
/** Hours a week a person needs, if each active project's remaining hours are shared evenly until it is due. */
export function weeklyLoad(person: Person, projects: Project[], now: string): number {
  return projects.filter((p) => p.status === 'Active' && p.people.includes(person.id))
    .reduce((n, p) => n + hoursLeft(p) / p.people.length / Math.max(1, (toIndex(p.due) - toIndex(now)) / 7), 0)
}
