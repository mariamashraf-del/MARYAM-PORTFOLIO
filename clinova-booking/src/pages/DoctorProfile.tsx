import { Link, useParams } from 'react-router'
import Portrait from '../components/Portrait'
import { aed } from '../data/clinic'
import { childAge, getDoctor, getSpecialty } from '../data/doctors'
import { nextFree } from '../lib/schedule'
import { capital, sayDay } from '../lib/time'
import { usePageMeta } from '../lib/usePageMeta'
import { useBookings } from '../store/bookings'
import NotFound from './NotFound'
import s from './DoctorProfile.module.css'

const names = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export default function DoctorProfile() {
  const d = getDoctor(useParams().slug)
  const { taken, now } = useBookings()
  usePageMeta(d?.name ?? 'Doctor not found', d?.intro)
  if (!d) return <NotFound />
  const next = nextFree(d, taken, now, 6)
  const specialty = getSpecialty(d.specialty)!

  return (
    <>
      <section className={s.top}>
        <Portrait doctor={d} alt={d.name} sizes="(max-width: 767px) 60vw, 26rem" className={s.photo} />
        <div className={s.about}>
          <p><Link className="link" to={`/doctors?specialty=${d.specialty}`}>{specialty.name}</Link></p>
          <h1 className="t-xl">{d.name}</h1>
          <p className={s.intro}>{d.intro}</p>
          <dl>
            <div><dt>Role</dt><dd>{d.role} since {d.since}</dd></div>
            <div><dt>Speaks</dt><dd>{new Intl.ListFormat('en-GB').format(d.languages)}</dd></div>
            <div><dt>Sees</dt><dd>{d.specialty === 'children' ? `Children under ${childAge}` : d.specialty === 'general' ? 'All ages' : `Patients of ${childAge} and over`}</dd></div>
            <div><dt>Appointment</dt><dd>{d.length} minutes, {aed(d.fee)}</dd></div>
          </dl>
        </div>
      </section>
      <section className={s.next} aria-labelledby="next">
        <h2 id="next" className="t-l">Next free times</h2>
        <ul>{next.map((x) => <li key={x.day + x.time}><Link to={`/book/${d.slug}/details?day=${x.day}&time=${x.time}`}><span>{capital(sayDay(x.day, now.day).replace('on ', ''))}</span><strong>{x.time}</strong></Link></li>)}</ul>
        <Link className="button" to={`/book/${d.slug}`}>See all times</Link>
      </section>
      <section className={s.more}>
        <div><h2 className="t-m">Helps with</h2><ul>{d.helps.map((h) => <li key={h}>{h}</li>)}</ul></div>
        <div><h2 className="t-m">In the clinic</h2><ul>{Object.entries(d.hours).map(([day, blocks]) => <li key={day}><span>{names[Number(day)]}</span>{blocks!.map(([a, b]) => `${a} to ${b}`).join(', ')}</li>)}</ul></div>
        <div><h2 className="t-m">Training</h2><ul>{d.training.map((t) => <li key={t}>{t}</li>)}</ul></div>
      </section>
    </>
  )
}
