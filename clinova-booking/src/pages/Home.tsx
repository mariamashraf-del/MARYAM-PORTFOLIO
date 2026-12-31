import { useState } from 'react'
import { Link } from 'react-router'
import DayBoard from '../components/DayBoard'
import DayTabs from '../components/DayTabs'
import Photo from '../components/Photo'
import Portrait from '../components/Portrait'
import { doctors, getDoctor, specialties } from '../data/doctors'
import { bySlot, freeTimes, nextFree } from '../lib/schedule'
import { addDays, sayDay, type Day } from '../lib/time'
import { usePageMeta } from '../lib/usePageMeta'
import { useBookings } from '../store/bookings'
import s from './Home.module.css'

export default function Home() {
  usePageMeta('Clinova', 'Clinova is a concept clinic in Dubai. See which doctors are free and book the exact time you want.')
  const { taken, now } = useBookings()
  // The headline offers a general practitioner: the right first stop for any age and any problem.
  const first = doctors.filter((d) => d.specialty === 'general').flatMap((d) => nextFree(d, taken, now)).sort(bySlot)[0]
  const doctor = getDoctor(first?.doctor)
  const [chosen, setDay] = useState<Day | null>(null)
  const [specialty, setSpecialty] = useState('')
  const day = chosen && chosen >= now.day ? chosen : (first?.day ?? now.day)
  const days = Array.from({ length: 7 }, (_, i) => addDays(now.day, i))
  const shown = doctors.filter((d) => !specialty || d.specialty === specialty)
  const count = (d: Day, list = shown) => list.reduce((n, x) => n + freeTimes(x, d, taken, now).length, 0)

  return (
    <>
      <section className={s.hero}>
        <div>
          <h1 className="t-xl">{first ? <>You could see a GP {sayDay(first.day, now.day)} at <mark>{first.time}</mark></> : 'Our GPs are fully booked for four weeks'}</h1>
          {first && doctor && (
            <>
              <p>That is the next free general appointment, with {doctor.name}. For a child or a specialist, choose any green time below.</p>
              <p className={s.actions}>
                <Link className="button" to={`/book/${doctor.slug}/details?day=${first.day}&time=${first.time}`}>Book {first.time}</Link>
                <Link className="button quiet" to="/doctors">Find a doctor</Link>
              </p>
            </>
          )}
        </div>
        {doctor && <Link className={s.face} to={`/doctors/${doctor.slug}`}><Portrait doctor={doctor} alt={doctor.name} sizes="24rem" /></Link>}
      </section>

      <section className={s.board} aria-labelledby="board">
        <div className={s.bar}>
          <h2 id="board" className="t-l">Free times</h2>
          <label>Show<select className="control" value={specialty} onChange={(e) => setSpecialty(e.target.value)}><option value="">All doctors</option>{specialties.map((x) => <option key={x.slug} value={x.slug}>{x.name}</option>)}</select></label>
        </div>
        <DayTabs label="Day" days={days} value={day} today={now.day} onChange={setDay} note={(d) => (count(d, doctors) === 0 && new Date(`${d}T00:00Z`).getUTCDay() === 0 ? 'Closed' : `${count(d)} free`)} empty={(d) => count(d, doctors) === 0} />
        <DayBoard doctors={shown} day={day} />
      </section>

      <section className={s.specialties} aria-labelledby="specialties">
        <h2 id="specialties" className="t-l">Who should you see?</h2>
        <ul>
          {specialties.map((x) => (
            <li key={x.slug}><Link to={`/doctors?specialty=${x.slug}`}><h3>{x.name}</h3><p>{x.when}</p></Link></li>
          ))}
        </ul>
      </section>

      <section className={s.visit}>
        <Photo name="consultation" height={1280} alt="A patient smiling at a doctor from the edge of an examination table" sizes="(max-width: 899px) 100vw, 50vw" />
        <div>
          <h2 className="t-l">The time you book is the time you’re seen</h2>
          <p>Each doctor has set appointment lengths, from 20 minutes for general practice to 50 for mental health. We don’t double-book, and once a time is taken it disappears for everyone else.</p>
          <p>If you can’t come, cancel online. The time goes straight back on the board for someone who needs it.</p>
          <Link className="link" to="/visit">What to bring and what it costs</Link>
        </div>
      </section>
    </>
  )
}
