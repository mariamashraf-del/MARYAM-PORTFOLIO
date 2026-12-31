import { shift, today as getToday, type Day } from '../lib/dates'
import { channels, plans, regions, type Change, type Customer, type Data, type Person, type Plan, type Project } from './types'

/** How far back the ledger goes: a little over two years. */
export const HISTORY = 760

function random(seed: number) {
  let a = seed
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32 }
}

const people: Person[] = [
  ['Mona Farid', 'Head of customers', 32], ['Theo Lindqvist', 'Account manager', 36], ['Ines Carvalho', 'Account manager', 36], ['Rafael Osei', 'Account manager', 30],
  ['Yuna Park', 'Implementation lead', 34], ['Karim Naguib', 'Integration engineer', 36], ['Bea Whitlock', 'Integration engineer', 28], ['Jonas Meyer', 'Data specialist', 36], ['Lila Haddad', 'Trainer', 24],
].map(([name, role, capacity], i) => ({ id: `p${i + 1}`, name: name as string, role: role as string, capacity: capacity as number, email: `${(name as string).split(' ')[0].toLowerCase()}@nexora.example` }))

const companies = ['Alder and Finch', 'Brightwater Logistics', 'Cobalt Kitchens', 'Dunmore Legal', 'Eastgate Dental', 'Fieldnote Studio', 'Granite Bay Hotels', 'Harbour Books', 'Indigo Freight', 'Juniper Labs', 'Kestrel Insurance', 'Lantern Schools', 'Marlow Interiors', 'Northwick Energy', 'Oakline Homes', 'Parcelwise', 'Quarry Street Clinic', 'Redfern Travel', 'Saltmarsh Foods', 'Tidewell Pharmacy', 'Umber Coffee', 'Vantage Cycles', 'Westbrook Tax', 'Yarrow Gardens', 'Zephyr Air Parts', 'Atlas Bakery', 'Birchwood Vets', 'Cedar Point Media', 'Driftwood Rentals', 'Ember Fitness', 'Foxglove Beauty', 'Goldcrest Tools', 'Hollis Printing', 'Ironbridge Steel', 'Jasper Security', 'Kingsway Motors', 'Larkfield Care', 'Millrace Water', 'Nettle Skincare', 'Orchard Lane Toys', 'Pinecrest Outdoor', 'Quill Translations', 'Rookery Games', 'Silverbirch Law', 'Thornbury Wines', 'Upland Farms', 'Violet Events', 'Wrenfield Optics', 'Yellowhammer Post', 'Ashdown Software', 'Bluebell Nurseries', 'Copperfield Audio']
const firstNames = ['Amal', 'Bruno', 'Clara', 'Dev', 'Erin', 'Faris', 'Greta', 'Hugo', 'Iris', 'Jamal', 'Katya', 'Leo', 'Maha', 'Nils', 'Olive', 'Paolo', 'Rosa', 'Sami', 'Tara', 'Victor']
const lastNames = ['Adler', 'Boyd', 'Castro', 'Doyle', 'Emara', 'Fischer', 'Gill', 'Hoang', 'Ito', 'Jansen', 'Kamal', 'Lowe', 'Moretti', 'Nasser', 'Ortega', 'Price', 'Quinn', 'Rossi', 'Shah', 'Tran']
const work = ['Onboarding', 'Data migration', 'Single sign-on', 'Custom reports', 'Billing integration', 'Team training', 'Warehouse sync', 'Second site rollout']

const seatRange: Record<Plan, [number, number]> = { Starter: [3, 14], Team: [12, 60], Scale: [55, 170] }
/** A few fixed moments, in days ago, so that the last month always has something to look at. */
const joinedRecently = [3, 12, 21, 38, 52]
const leftRecently: Record<number, number> = { 9: 6, 22: 33, 30: 71 }
const changedRecently: Record<number, [number, number]> = { 4: [2, 1.35], 13: [9, 1.2], 17: [16, 0.7], 26: [24, 1.5], 33: [44, 0.8] }

export function createSeed(today: Day = getToday()): Data {
  const r = random(20)
  const pick = <T,>(list: readonly T[]) => list[Math.floor(r() * list.length)]
  const between = (a: number, b: number) => Math.round(a + r() * (b - a))
  const ago = (n: number) => shift(today, -n)

  const customers: Customer[] = companies.map((name, i) => {
    const recent = joinedRecently[companies.length - 1 - i]
    const joined = recent ?? (i < 15 ? between(HISTORY + 5, HISTORY + 200) : Math.round(HISTORY - 20 - ((i - 15) / 32) * 640 + between(-14, 14)))
    let plan: Plan = plans[r() < 0.32 ? 0 : r() < 0.68 ? 1 : 2]
    let seats = between(...seatRange[plan])
    const changes: Change[] = [{ day: ago(joined), plan, seats }]
    let at = joined
    for (;;) {
      at -= between(90, 330)
      if (at < 80) break
      if (r() < 0.16 && plan !== 'Scale') { plan = plans[plans.indexOf(plan) + 1]; seats = Math.max(seats + 4, seatRange[plan][0]) }
      else seats = Math.max(2, Math.round(seats * (r() < 0.74 ? 1.08 + r() * 0.3 : 0.68 + r() * 0.24)))
      changes.push({ day: ago(at), plan, seats })
      if (r() < 0.07) { changes.push({ day: ago(Math.max(76, at - between(30, 120))), plan, seats: 0 }); break }
    }
    const gone = changes.at(-1)!.seats === 0
    if (!gone && changedRecently[i]) { const [d, f] = changedRecently[i]; changes.push({ day: ago(d), plan, seats: Math.max(2, Math.round(seats * f)) }) }
    if (!gone && leftRecently[i]) changes.push({ day: ago(leftRecently[i]), plan, seats: 0 })
    const contact = `${pick(firstNames)} ${pick(lastNames)}`
    const left = changes.at(-1)!.seats === 0 ? changes.at(-1)!.day : null
    return {
      id: `c${i + 1}`, name, contact, email: `${contact.toLowerCase().replace(' ', '.')}@${name.toLowerCase().replace(/[^a-z]/g, '')}.example`,
      region: pick(regions), channel: pick(channels), owner: people[i % 4].id, changes, habit: 0.7 + r() * 1.1,
      fading: left ? shift(left, -45) : [7, 19, 36].includes(i) ? ago(between(18, 26)) : null,
    }
  })

  const active = customers.filter((c) => c.changes.at(-1)!.seats > 0)
  // [start, due] in days from today, share of hours used, status
  const plan: [number, number, number, Project['status']][] = [
    [-74, -5, 0.92, 'Active'], [-52, -2, 0.7, 'Active'], [-61, 9, 0.8, 'Active'], [-33, 12, 0.62, 'Active'], [-28, 20, 0.5, 'Active'], [-19, 26, 0.34, 'Active'], [-12, 33, 0.2, 'Active'], [-9, 41, 0.15, 'Active'], [-40, 30, 1.08, 'Active'],
    [-45, 15, 0.4, 'Paused'], [4, 40, 0, 'Planned'], [9, 58, 0, 'Planned'], [16, 72, 0, 'Planned'], [-120, -62, 1.05, 'Done'], [-98, -40, 0.96, 'Done'], [-150, -90, 0.9, 'Done'], [-84, -18, 1.12, 'Done'], [-60, -11, 0.88, 'Done'],
  ]
  const projects: Project[] = plan.map(([start, due, used, status], i) => {
    const hours = between(40, 210)
    const lead = people[4 + (i % 5)].id
    const other = people[4 + ((i + 1 + (i % 3)) % 5)].id
    return {
      id: `j${i + 1}`, name: work[i % work.length], customer: active[(i * 5 + 2) % active.length].id, lead, people: [...new Set([lead, other])], status,
      start: shift(today, start), due: shift(today, due), finished: status === 'Done' ? shift(today, due + between(-4, 5)) : null, hours, logged: Math.round(hours * used),
    }
  })

  return {
    seeded: today, customers, projects, people, read: [],
    settings: { workspace: 'Nexora demo', prices: { Starter: 12, Team: 24, Scale: 39 }, target: 65_000, alerts: { joined: true, left: true, seats: true, usage: true, project: true, workload: true } },
  }
}

/** Moves every date forward, so a saved demo still ends today when it is opened next week. */
export function moveDates<T>(value: T, days: number): T {
  if (typeof value === 'string') return (/^\d{4}-\d{2}-\d{2}$/.test(value) ? shift(value, days) : value) as T
  if (Array.isArray(value)) return value.map((v) => moveDates(v, days)) as T
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, moveDates(v, days)])) as T
  return value
}
