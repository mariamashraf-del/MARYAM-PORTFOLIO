import { Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import CustomerForm from '../components/CustomerForm'
import CustomerPanel from '../components/CustomerPanel'
import DataTable, { useQuery, type Column } from '../components/DataTable'
import Delta from '../components/Delta'
import Tag from '../components/Tag'
import { plans, regions, type Customer } from '../data/types'
import { sayDay, today, toIndex } from '../lib/dates'
import { num, pct, usd } from '../lib/format'
import { isPaying, joinedOn, latest, usageChange, worth } from '../lib/metrics'
import { usePageMeta } from '../lib/usePageMeta'
import { useWorkspace } from '../store/workspace'
import s from './pages.module.css'

interface Row { c: Customer; mrr: number; use: number | null; state: 'Paying' | 'Using less' | 'Left' }

export default function Customers() {
  usePageMeta('Customers', 'Every customer with plan, seats, revenue and use.')
  const { customers, people, settings } = useWorkspace((st) => st.data)
  const query = useQuery()
  const [adding, setAdding] = useState(false)
  const [plan, region, state, owner] = ['plan', 'region', 'state', 'owner'].map(query.get)
  const rows = useMemo<Row[]>(() => customers.map((c) => {
    const use = usageChange(c, toIndex(today()))
    return { c, mrr: worth(latest(c), settings.prices), use, state: !isPaying(c) ? 'Left' : use !== null && use < -0.2 ? 'Using less' : 'Paying' }
  }), [customers, settings.prices])
  const shown = rows.filter((r) => (!plan || latest(r.c).plan === plan) && (!region || r.c.region === region) && (!owner || r.c.owner === owner) && (state === 'all' || (state ? r.state === state : r.state !== 'Left')))
  const nameOf = (id: string) => people.find((p) => p.id === id)?.name ?? 'Nobody'
  const open = customers.find((c) => c.id === query.get('open'))

  const columns: Column<Row>[] = [
    { key: 'name', label: 'Customer', sort: (r) => r.c.name, cell: (r) => <button className={s.name} onClick={() => query.set({ open: r.c.id })}>{r.c.name}</button> },
    { key: 'state', label: 'Status', sort: (r) => r.state, cell: (r) => <Tag>{r.state}</Tag> },
    { key: 'plan', label: 'Plan', sort: (r) => plans.indexOf(latest(r.c).plan), cell: (r) => latest(r.c).plan },
    { key: 'seats', label: 'Seats', end: true, sort: (r) => latest(r.c).seats, cell: (r) => num(latest(r.c).seats) },
    { key: 'mrr', label: 'Monthly revenue', end: true, sort: (r) => r.mrr, cell: (r) => usd(r.mrr) },
    { key: 'use', label: 'Use, 2 weeks', end: true, sort: (r) => r.use ?? -9, cell: (r) => (r.use === null ? <span className={s.soft}>{r.state === 'Left' ? 'None' : 'Too new'}</span> : <Delta value={Math.round(r.use * 100) / 100} text={pct(Math.abs(r.use), 0)} />) },
    { key: 'region', label: 'Region', sort: (r) => r.c.region, cell: (r) => r.c.region },
    { key: 'owner', label: 'Account manager', sort: (r) => nameOf(r.c.owner), cell: (r) => nameOf(r.c.owner) },
    { key: 'joined', label: 'Joined', date: true, sort: (r) => joinedOn(r.c), cell: (r) => sayDay(joinedOn(r.c)) },
  ]
  const owners = people.filter((p) => customers.some((c) => c.owner === p.id))

  return (
    <div className="page">
      <div className={s.top}><h1>Customers</h1><button className="button primary" onClick={() => setAdding(true)}><Plus size={18} aria-hidden="true" />Add customer</button></div>
      <DataTable rows={shown} columns={columns} id={(r) => r.c.id} text={(r) => `${r.c.name} ${r.c.contact} ${r.c.email}`} search="Search name, contact or email" noun="customer" sorted="-mrr">
        <select aria-label="Status" value={state} onChange={(e) => query.set({ state: e.target.value })}><option value="">Current customers</option><option value="Using less">Using less</option><option value="Left">Left</option><option value="all">Everyone</option></select>
        <select aria-label="Plan" value={plan} onChange={(e) => query.set({ plan: e.target.value })}><option value="">All plans</option>{plans.map((p) => <option key={p}>{p}</option>)}</select>
        <select aria-label="Region" value={region} onChange={(e) => query.set({ region: e.target.value })}><option value="">All regions</option>{regions.map((p) => <option key={p}>{p}</option>)}</select>
        <select aria-label="Account manager" value={owner} onChange={(e) => query.set({ owner: e.target.value })}><option value="">Any manager</option>{owners.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
      </DataTable>
      {adding && <CustomerForm onClose={() => setAdding(false)} />}
      {open && <CustomerPanel key={open.id} customer={open} onClose={() => query.set({ open: '' })} />}
    </div>
  )
}
