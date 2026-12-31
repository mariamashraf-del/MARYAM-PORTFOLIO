const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const today = () => iso(new Date())
export function addDays(day: string, n: number) { const d = new Date(`${day}T12:00:00`); d.setDate(d.getDate() + n); return iso(d) }
export const daysAgo = (n: number) => addDays(today(), -n)
export const daysSince = (day: string) => Math.round((Date.parse(`${today()}T12:00:00Z`) - Date.parse(`${day}T12:00:00Z`)) / 86400_000)
export const isSunday = (day: string) => new Date(`${day}T12:00:00`).getDay() === 0
const long = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
const plain = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
export const sayDay = (day: string) => long.format(new Date(`${day}T12:00:00`))
export const sayDate = (day: string) => plain.format(new Date(day.length > 10 ? day : `${day}T12:00:00`))
export function sayListed(day: string) {
  const n = daysSince(day)
  return n <= 0 ? 'Listed today' : n === 1 ? 'Listed yesterday' : n < 14 ? `Listed ${n} days ago` : `Listed ${Math.round(n / 7)} weeks ago`
}
