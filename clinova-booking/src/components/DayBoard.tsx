import type { CSSProperties } from 'react'
import { Link } from 'react-router'
import { getSpecialty, type Doctor } from '../data/doctors'
import { daySlots, freeTimes, nextFree, slotKey } from '../lib/schedule'
import { capital, sayDay, toMinutes, type Day, type Time } from '../lib/time'
import { statuses, useBookings, type Booking } from '../store/bookings'
import Portrait from './Portrait'
import s from './DayBoard.module.css'

const OPEN = 8 * 60
const LENGTH = 12 * 60
const place = (time: Time, minutes: number): CSSProperties => ({ left: `${((toMinutes(time) - OPEN) / LENGTH) * 100}%`, width: `${(minutes / LENGTH) * 100}%` })
const hours = ['08', '10', '12', '14', '16', '18']

interface Props { doctors: Doctor[]; day: Day; onSelect?: (b: Booking) => void }

/** One day, all doctors. Patients see free times; with onSelect, the clinic desk sees the bookings. */
export default function DayBoard({ doctors, day, onSelect }: Props) {
  const { bookings, taken, now } = useBookings()
  const desk = !!onSelect
  const booked = new Map(bookings.filter((b) => b.day === day && b.status !== 'cancelled').map((b) => [slotKey(b), b]))
  const clock = day === now.day ? toMinutes(now.time) : -1

  return (
    <div className={s.board} data-desk={desk || undefined}>
      <div className={s.scale} aria-hidden="true"><div>{hours.map((h) => <span key={h} style={place(`${h}:00`, 120)}>{h}:00</span>)}</div></div>
      <ul>
        {doctors.map((d) => {
          const free = freeTimes(d, day, taken, now)
          const slots = daySlots(d, day)
          const next = free.length === 0 && !desk ? nextFree(d, taken, now)[0] : undefined
          // Moved bookings can sit at a time that isn't in this doctor's usual pattern.
          const mine = [...booked.values()].filter((b) => b.doctor === d.slug)
          return (
            <li key={d.slug} className={s.row}>
              <Link className={s.who} to={`/doctors/${d.slug}`}>
                <Portrait doctor={d} sizes="48px" className={s.face} /><span><strong>{d.name}</strong>{getSpecialty(d.specialty)!.name}</span>
              </Link>
              <div className={s.track}>
                {(d.hours[new Date(`${day}T00:00:00Z`).getUTCDay()] ?? []).map(([from, to]) => <i key={from} className={s.shift} style={place(from, toMinutes(to) - toMinutes(from))} />)}
                {clock >= OPEN && clock <= OPEN + LENGTH && <i className={s.now} style={{ left: `${((clock - OPEN) / LENGTH) * 100}%` }} />}
                {desk
                  ? mine.map((b) => <button key={b.id} className={s.booked} data-status={b.status} data-tip={`${b.time} ${b.patient.name}`} style={place(b.time, d.length)} aria-label={`${b.time}, ${b.patient.name}, ${statuses[b.status]}`} onClick={() => onSelect(b)} />)
                  : free.map((t) => <Link key={t} className={s.free} data-tip={t} style={place(t, d.length)} aria-label={`Book ${d.name} at ${t}`} to={`/book/${d.slug}/details?day=${day}&time=${t}`} />)}
                {slots.length === 0 && <span className={s.away}>Not in on this day{next && <>. <Link className="link" to={`/book/${d.slug}`}>{capital(sayDay(next.day, now.day).replace('on ', ''))} at {next.time}</Link></>}</span>}
                {slots.length > 0 && free.length === 0 && !desk && <span className={s.away}>Fully booked{next && <>. <Link className="link" to={`/book/${d.slug}`}>{capital(sayDay(next.day, now.day).replace('on ', ''))} at {next.time}</Link></>}</span>}
              </div>
              {!desk && free.length > 0 && (
                <div className={s.chips}>
                  {free.slice(0, 4).map((t) => <Link key={t} to={`/book/${d.slug}/details?day=${day}&time=${t}`} aria-label={`Book ${d.name} at ${t}`}>{t}</Link>)}
                  {free.length > 4 && <Link className={s.more} to={`/book/${d.slug}?day=${day}`} aria-label={`${free.length - 4} more times with ${d.name}`}>+{free.length - 4}</Link>}
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
