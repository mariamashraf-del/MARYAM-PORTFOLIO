import { Link } from 'react-router'
import { aed } from '../data/clinic'
import type { Doctor } from '../data/doctors'
import { nextFree } from '../lib/schedule'
import { capital, sayDay } from '../lib/time'
import { useBookings } from '../store/bookings'
import Portrait from './Portrait'
import s from './DoctorCard.module.css'

export default function DoctorCard({ doctor: d }: { doctor: Doctor }) {
  const { taken, now } = useBookings()
  const next = nextFree(d, taken, now)[0]
  return (
    <li className={s.card}>
      <Link to={`/doctors/${d.slug}`} tabIndex={-1} aria-hidden="true"><Portrait doctor={d} sizes="(max-width: 699px) 35vw, 14rem" /></Link>
      <div>
        <h2><Link to={`/doctors/${d.slug}`}>{d.name}</Link></h2>
        <p>{d.role}</p>
        <p className="soft">{d.languages.join(', ')}</p>
        <p className="soft">{aed(d.fee)}, {d.length} minutes</p>
        {next
          ? <Link className={s.next} to={`/book/${d.slug}/details?day=${next.day}&time=${next.time}`} aria-label={`Book ${d.name} ${sayDay(next.day, now.day)} at ${next.time}`}><span>{capital(sayDay(next.day, now.day).replace('on ', ''))}</span><strong>{next.time}</strong></Link>
          : <p>No free times in the next four weeks</p>}
        <Link className="link" to={`/book/${d.slug}`}>All times<span className="hidden"> with {d.name}</span></Link>
      </div>
    </li>
  )
}
