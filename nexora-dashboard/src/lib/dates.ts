/** Days are 'YYYY-MM-DD' in the data and whole numbers (days since 1970) in calculations. */
export type Day = string

const cache = new Map<Day, number>()
export function toIndex(day: Day): number {
  let i = cache.get(day)
  if (i === undefined) { i = Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10)) / 86400_000; cache.set(day, i) }
  return i
}
export const fromIndex = (i: number): Day => new Date(i * 86400_000).toISOString().slice(0, 10)
export const shift = (day: Day, n: number): Day => fromIndex(toIndex(day) + n)
export const isDay = (v: unknown): v is Day => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(toIndex(v)) && fromIndex(toIndex(v)) === v
export function today(): Day {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const format = (options: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' })
  return (day: Day | number) => f.format((typeof day === 'number' ? day : toIndex(day)) * 86400_000)
}
export const sayDay = format({ day: 'numeric', month: 'short', year: 'numeric' })
export const sayShort = format({ day: 'numeric', month: 'short' })
export const sayMonth = format({ month: 'short', year: 'numeric' })
export function sayAgo(day: Day, now = today()) {
  const n = toIndex(now) - toIndex(day)
  return n === 0 ? 'Today' : n === 1 ? 'Yesterday' : n > 0 ? `${n} days ago` : n === -1 ? 'Tomorrow' : `In ${-n} days`
}
