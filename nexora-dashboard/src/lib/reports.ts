import { plans, regions, type Data, type Customer } from '../data/types'
import { sayDay, toIndex } from './dates'
import { num, pct, signed, usd } from './format'
import { buckets, changeAt, days, movements, mrrAt, mrrOf, payingAt, sessionsIn, sumMoves, type Range } from './metrics'

type Cell = string | number
export interface Report { title: string; about: string; head: string[]; format: (((n: number) => string) | null)[]; rows: Cell[][]; total?: Cell[] }
export const reports = { revenue: 'Revenue', customers: 'Customers', segments: 'Plans and regions', projects: 'Project hours' } as const
export type ReportKey = keyof typeof reports

const change = (n: number) => signed(n, usd)
const add = (rows: Cell[][], i: number) => rows.reduce((n, r) => n + (r[i] as number), 0)

export function buildReport(key: ReportKey, data: Data, list: Customer[], range: Range): Report {
  const { prices } = data.settings
  if (key === 'revenue') {
    const parts = buckets(range, days(range) <= 100 ? 'week' : 'month')
    const rows = parts.map((b) => { const m = sumMoves(movements(list, b, prices)); return [b.label, mrrAt(list, b.from - 1, prices), m.New, m.Expansion, m.Contraction, m.Churn, mrrAt(list, b.to, prices), payingAt(list, b.to)] })
    return {
      title: 'Revenue', about: 'Monthly recurring revenue at the start, everything that moved it, and where it ended.',
      head: ['Period', 'Start', 'New', 'Expansion', 'Contraction', 'Churn', 'End', 'Customers'], format: [null, usd, change, change, change, change, usd, num], rows,
      total: ['Whole period', rows[0][1], add(rows, 2), add(rows, 3), add(rows, 4), add(rows, 5), rows.at(-1)![6], rows.at(-1)![7]],
    }
  }
  if (key === 'customers') {
    const rows = list.filter((c) => mrrOf(c, range.from - 1, prices) > 0 || mrrOf(c, range.to, prices) > 0 || movements([c], range, prices).length > 0).map((c) => {
      const x = changeAt(c, range.to)!
      const end = mrrOf(c, range.to, prices)
      const start = mrrOf(c, range.from - 1, prices)
      return [c.name, x.plan, c.region, x.seats, start, end, end - start, sessionsIn([c], range)]
    }).sort((a, b) => (b[5] as number) - (a[5] as number))
    return { title: 'Customers', about: 'Every customer who paid at some point in the period, largest first.', head: ['Customer', 'Plan', 'Region', 'Seats', 'Start', 'End', 'Change', 'Sessions'], format: [null, null, null, num, usd, usd, change, num], rows, total: ['All', '', '', add(rows, 3), add(rows, 4), add(rows, 5), add(rows, 6), add(rows, 7)] }
  }
  if (key === 'segments') {
    const all = mrrAt(list, range.to, prices)
    const rows = plans.flatMap((p) => regions.map((r) => {
      const group = list.filter((c) => c.region === r && changeAt(c, range.to)?.plan === p)
      const value = mrrAt(group, range.to, prices)
      return [p, r, payingAt(group, range.to), value, all ? value / all : 0] as Cell[]
    })).filter((r) => (r[2] as number) > 0)
    return { title: 'Plans and regions', about: 'Revenue on the last day of the period, by plan and region.', head: ['Plan', 'Region', 'Customers', 'Monthly revenue', 'Share'], format: [null, null, num, usd, (n) => pct(n)], rows, total: ['All', '', add(rows, 2), add(rows, 3), all ? 1 : 0] }
  }
  const ids = new Set(list.map((c) => c.id))
  const rows: Cell[][] = data.projects.filter((p) => ids.has(p.customer) && toIndex(p.start) <= range.to && toIndex(p.finished ?? p.due) >= range.from)
    .sort((a, b) => a.due.localeCompare(b.due))
    .map((p) => [p.name, data.customers.find((c) => c.id === p.customer)!.name, p.status, sayDay(p.due), p.hours, p.logged, p.logged / p.hours])
  const planned = add(rows, 4)
  return { title: 'Project hours', about: 'Projects that were running or planned in the period. Hours are project totals to date.', head: ['Project', 'Customer', 'Status', 'Due', 'Planned', 'Logged', 'Used'], format: [null, null, null, null, num, num, (n) => pct(n, 0)], rows, total: ['All', '', '', '', planned, add(rows, 5), planned ? add(rows, 5) / planned : 0] }
}
