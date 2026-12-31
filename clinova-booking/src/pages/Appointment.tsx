import { useEffect, useRef } from 'react'
import { Link, useParams } from 'react-router'
import BookingFor from '../components/BookingFor'
import CancelButton from '../components/CancelButton'
import { clinic } from '../data/clinic'
import { getDoctor } from '../data/doctors'
import { downloadCalendar } from '../lib/calendar'
import { reference } from '../lib/demo'
import { hasStarted } from '../lib/schedule'
import { formatDay, sayDay } from '../lib/time'
import { usePageMeta } from '../lib/usePageMeta'
import { useBookings } from '../store/bookings'
import book from './Book.module.css'
import s from './Appointment.module.css'

export default function Appointment() {
  const { id } = useParams()
  const { bookings, now } = useBookings()
  // Only bookings made in this browser. The clinic's other patients are never shown here.
  const b = bookings.find((x) => x.id === id && x.source === 'online')
  const title = useRef<HTMLHeadingElement>(null)
  usePageMeta(b ? `Appointment ${reference(b.id)}` : 'Appointment not found')
  useEffect(() => title.current?.focus({ preventScroll: true }), [])
  if (!b) return <div className={`page ${s.done}`}><h1 className="t-l">We can’t find that appointment</h1><p>Demo bookings are kept in the browser that made them.</p><Link className="button" to="/doctors">Find a doctor</Link></div>

  const d = getDoctor(b.doctor)!
  const past = hasStarted(b, now)
  const cancelled = b.status === 'cancelled'
  const heading = cancelled ? 'This appointment is cancelled' : past ? 'This appointment has passed' : `You’re booked ${sayDay(b.day, now.day)} at ${b.time}`
  return (
    <div className="page">
      <h1 ref={title} tabIndex={-1} className={`t-xl ${s.title}`}>{heading}</h1>
      <div className={book.columns}>
        <div className={s.done}>
          {cancelled ? <p>{b.time} is free for someone else again.</p> : !past && (
            <p>{b.status === 'confirmed' ? 'The clinic has confirmed this time.' : 'The time is held for you. The front desk still has to confirm it, and in this demo you can do that yourself from the clinic desk.'}</p>
          )}
          <dl>
            <div><dt>Reference</dt><dd>{reference(b.id)}</dd></div>
            <div><dt>Patient</dt><dd>{b.patient.name}, born {formatDay(b.patient.birth, 'full')}</dd></div>
            <div><dt>Contact</dt><dd>{b.patient.phone}<br />{b.patient.email}</dd></div>
            <div><dt>Reason</dt><dd>{b.patient.reason}</dd></div>
            <div><dt>Where</dt><dd>{clinic.address.join(', ')}</dd></div>
          </dl>
          <p className={s.actions}>
            {!cancelled && !past && <><button className="button" onClick={() => downloadCalendar(b, d)}>Add to calendar</button><CancelButton booking={b} /></>}
            {(cancelled || past) && <Link className="button" to={`/book/${d.slug}`}>Book a new time</Link>}
          </p>
          <p className="notice">Demo booking. No clinic has received it, and no email or text will be sent.</p>
        </div>
        <BookingFor doctor={d} day={b.day} time={b.time}><Link className="link" to="/appointments">All my appointments</Link></BookingFor>
      </div>
    </div>
  )
}
