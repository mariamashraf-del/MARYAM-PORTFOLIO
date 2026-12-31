import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import BookingDialog from '../components/BookingDialog'
import DayBoard from '../components/DayBoard'
import StatusSelect from '../components/StatusSelect'
import { doctors, getDoctor } from '../data/doctors'
import { HISTORY, reference } from '../lib/demo'
import { bySlot, daySlots, freeTimes, hasStarted, HORIZON } from '../lib/schedule'
import { addDays, formatDay, isDay } from '../lib/time'
import { usePageMeta } from '../lib/usePageMeta'
import { hasChanges, resetDemo, statuses, useBookings, type Status } from '../store/bookings'
import s from './Admin.module.css'

const PER_PAGE = 12

export default function Admin() {
  usePageMeta('Clinic desk', 'The front desk view of Clinova: the day, every booking and its status.')
  const { bookings, taken, now } = useBookings()
  const [chosen, setDay] = useState<string | null>(null)
  const [range, setRange] = useState<'day' | 'coming' | 'all'>('day')
  const [search, setSearch] = useState('')
  const [doctor, setDoctor] = useState('')
  const [status, setStatus] = useState<Status | ''>('')
  const [page, setPage] = useState(0)
  const [open, setOpen] = useState<string | null>(null)
  const [problem, setProblem] = useState('')
  const day = chosen ?? now.day
  const min = addDays(now.day, -HISTORY)
  const max = addDays(now.day, HORIZON - 1)

  const today = bookings.filter((b) => b.day === day)
  const count = (v: Status) => today.filter((b) => b.status === v).length
  const free = doctors.reduce((n, d) => n + freeTimes(d, day, taken, now).length, 0)
  const closed = doctors.every((d) => daySlots(d, day).length === 0)
  const waiting = bookings.filter((b) => b.status === 'pending' && !hasStarted(b, now))

  const words = search.toLowerCase().split(/\s+/).filter(Boolean)
  const list = bookings
    .filter((b) => (range === 'day' ? b.day === day : range === 'coming' ? !hasStarted(b, now) : true) && (!doctor || b.doctor === doctor) && (!status || b.status === status))
    .filter((b) => { const text = `${b.patient.name} ${b.patient.phone} ${b.patient.reason} ${reference(b.id)}`.toLowerCase(); return words.every((w) => text.includes(w)) })
    .sort((a, b) => (range === 'all' ? bySlot(b, a) : bySlot(a, b)))
  const pages = Math.max(1, Math.ceil(list.length / PER_PAGE))
  const at = Math.min(page, pages - 1)
  const selected = bookings.find((b) => b.id === open)
  const filter = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(0) }
  const go = (d: string) => { setDay(d); setPage(0) }

  return (
    <div className={`page ${s.admin}`}>
      <p className="notice"><strong>Demo desk.</strong> There is no login, so anyone can open this page. All patients are invented. A real clinic would need secure accounts and a server.</p>
      <div className={s.head}>
        <h1 className="t-l">{day === now.day ? 'Today, ' : ''}{formatDay(day)}</h1>
        <div className={s.nav}>
          <button aria-label="Previous day" disabled={day <= min} onClick={() => go(addDays(day, -1))}><ChevronLeft aria-hidden /></button>
          <input className="control" type="date" aria-label="Go to day" value={day} min={min} max={max} onChange={(e) => { if (isDay(e.target.value) && e.target.value >= min && e.target.value <= max) go(e.target.value) }} />
          <button aria-label="Next day" disabled={day >= max} onClick={() => go(addDays(day, 1))}><ChevronRight aria-hidden /></button>
          <button className="button quiet" disabled={day === now.day} onClick={() => go(now.day)}>Today</button>
        </div>
      </div>
      <dl className={s.counts}>
        {(['pending', 'confirmed', 'completed', 'missed', 'cancelled'] as const).map((v) => <div key={v} data-status={v}><dt>{statuses[v]}</dt><dd>{count(v)}</dd></div>)}
        <div data-status="free"><dt>Still free</dt><dd>{free}</dd></div>
      </dl>
      {closed ? <p className={s.closed}>The clinic is closed on Sundays.</p> : <DayBoard doctors={doctors} day={day} onSelect={(b) => setOpen(b.id)} />}

      <section aria-labelledby="bookings">
        <div className={s.head}>
          <h2 id="bookings" className="t-l">Bookings</h2>
          {waiting.length > 0 && <button className="link" onClick={() => { setRange('coming'); setStatus('pending'); setDoctor(''); setSearch(''); setPage(0) }}>{waiting.length} coming up to confirm</button>}
        </div>
        <div className={s.filters}>
          <div className="field"><label htmlFor="find">Search</label><input id="find" type="search" placeholder="Name, phone, reason or reference" value={search} onChange={(e) => filter(setSearch)(e.target.value)} /></div>
          <div className="field"><label htmlFor="range">When</label><select id="range" value={range} onChange={(e) => filter(setRange)(e.target.value as typeof range)}><option value="day">Selected day</option><option value="coming">Coming up</option><option value="all">All days</option></select></div>
          <div className="field"><label htmlFor="by-doctor">Doctor</label><select id="by-doctor" value={doctor} onChange={(e) => filter(setDoctor)(e.target.value)}><option value="">All doctors</option>{doctors.map((d) => <option key={d.slug} value={d.slug}>{d.name}</option>)}</select></div>
          <div className="field"><label htmlFor="by-status">Status</label><select id="by-status" value={status} onChange={(e) => filter(setStatus)(e.target.value as Status | '')}><option value="">Any status</option>{Object.entries(statuses).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        </div>
        {problem && <p className="notice" role="alert">{problem}</p>}
        <p className={s.total} role="status">{list.length} {list.length === 1 ? 'booking' : 'bookings'}</p>
        {list.length > 0 && (
          <table className={s.table}>
            <thead><tr><th>Time</th><th>Patient</th><th>Doctor</th><th>Reason</th><th>Status</th><th><span className="hidden">Open</span></th></tr></thead>
            <tbody>
              {list.slice(at * PER_PAGE, (at + 1) * PER_PAGE).map((b) => (
                <tr key={b.id}>
                  <td><strong>{b.time}</strong>{range !== 'day' && <span>{formatDay(b.day, 'short')}</span>}</td>
                  <td><strong>{b.patient.name}</strong><span>{b.patient.phone}</span></td>
                  <td>{getDoctor(b.doctor)!.name}</td>
                  <td>{b.patient.reason}</td>
                  <td><StatusSelect booking={b} label={`Status of ${b.patient.name}, ${b.time}`} onProblem={setProblem} /></td>
                  <td><button className="button quiet" aria-label={`Open ${b.patient.name}, ${b.time}`} onClick={() => setOpen(b.id)}>Open</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div className={s.foot}>
          {pages > 1 && <div className={s.nav}><button aria-label="Previous page" disabled={at === 0} onClick={() => setPage(at - 1)}><ChevronLeft aria-hidden /></button><span>Page {at + 1} of {pages}</span><button aria-label="Next page" disabled={at === pages - 1} onClick={() => setPage(at + 1)}><ChevronRight aria-hidden /></button></div>}
          {hasChanges() && <button className="link" onClick={() => { if (confirm('Remove your bookings and undo every change made at the desk?')) resetDemo() }}>Reset demo data</button>}
        </div>
      </section>
      {selected && <BookingDialog key={selected.id} booking={selected} onClose={() => setOpen(null)} />}
    </div>
  )
}
