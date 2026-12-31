import { Link, useParams, useSearchParams } from 'react-router'
import BookingFor from '../components/BookingFor'
import SlotPicker from '../components/SlotPicker'
import { getDoctor } from '../data/doctors'
import { isFree } from '../lib/schedule'
import { isDay } from '../lib/time'
import { usePageMeta } from '../lib/usePageMeta'
import { useBookings } from '../store/bookings'
import NotFound from './NotFound'
import s from './Book.module.css'

export default function ChooseTime() {
  const doctor = getDoctor(useParams().slug)
  const [params, setParams] = useSearchParams()
  const { taken, now } = useBookings()
  usePageMeta(doctor ? `Book ${doctor.name}` : 'Doctor not found')
  if (!doctor) return <NotFound />
  const day = isDay(params.get('day')) ? params.get('day') : null
  const time = params.get('time')
  const ready = !!day && !!time && isFree(doctor, day, time, taken, now)

  return (
    <div className="page">
      <p className="soft">Step 1 of 2</p>
      <h1 className="t-l">Choose a time</h1>
      <div className={s.columns}>
        <SlotPicker key={doctor.slug} doctor={doctor} day={day} time={ready ? time : null} onChange={(d, t) => setParams(t ? { day: d, time: t } : { day: d }, { replace: true })} />
        <BookingFor doctor={doctor} day={day} time={ready ? time : null}>
          {ready ? <Link className="button" to={`/book/${doctor.slug}/details?day=${day}&time=${time}`}>Continue</Link> : <button className="button" disabled>Choose a time first</button>}
          <Link className="link" to="/doctors">Choose another doctor</Link>
        </BookingFor>
      </div>
    </div>
  )
}
