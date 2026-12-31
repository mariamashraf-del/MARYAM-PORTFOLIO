import { Link } from 'react-router'
import Portrait from '../components/Portrait'
import Status from '../components/Status'
import { getDoctor } from '../data/doctors'
import { bySlot, hasStarted } from '../lib/schedule'
import { formatDay } from '../lib/time'
import { usePageMeta } from '../lib/usePageMeta'
import { useBookings, type Booking } from '../store/bookings'
import s from './Appointments.module.css'

const List = ({ items }: { items: Booking[] }) => (
  <ul className={s.list}>
    {items.map((b) => {
      const d = getDoctor(b.doctor)!
      return <li key={b.id}><Link to={`/appointments/${b.id}`}><strong className={s.time}>{b.time}</strong><Portrait doctor={d} sizes="56px" /><span><strong>{formatDay(b.day)}</strong>{d.name}, for {b.patient.name}</span><Status value={b.status} /></Link></li>
    })}
  </ul>
)

export default function Appointments() {
  usePageMeta('My appointments')
  const { bookings, now } = useBookings()
  const mine = bookings.filter((b) => b.source === 'online').sort(bySlot)
  const coming = mine.filter((b) => !hasStarted(b, now) && b.status !== 'cancelled')
  const rest = mine.filter((b) => !coming.includes(b)).reverse()
  return (
    <div className="page">
      <h1 className="t-xl">My appointments</h1>
      <div className={s.groups}>
        {coming.length > 0 ? <List items={coming} /> : <div className={s.none}><p>Nothing booked in this browser{rest.length > 0 && ' right now'}.</p><Link className="button" to="/doctors">Find a doctor</Link></div>}
        {rest.length > 0 && <section><h2 className="t-m">Past and cancelled</h2><List items={rest} /></section>}
      </div>
    </div>
  )
}
