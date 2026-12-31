import type { ReactNode } from 'react'
import { aed } from '../data/clinic'
import { getSpecialty, type Doctor } from '../data/doctors'
import { formatDay, type Day, type Time } from '../lib/time'
import Portrait from './Portrait'
import s from './BookingFor.module.css'

/** The appointment being made or shown: who, when, where the money goes. */
export default function BookingFor({ doctor: d, day, time, children }: { doctor: Doctor; day?: Day | null; time?: Time | null; children?: ReactNode }) {
  return (
    <aside className={s.card} aria-label="Your appointment">
      <div className={s.who}><Portrait doctor={d} sizes="80px" /><div><h2>{d.name}</h2><p>{getSpecialty(d.specialty)!.name}</p></div></div>
      <p className={s.when} aria-live="polite">{day && time ? <><strong>{time}</strong>{formatDay(day)}</> : 'No time chosen yet'}</p>
      <p>{d.length} minutes, {aed(d.fee)}. You pay at the clinic, nothing is charged online.</p>
      {children}
    </aside>
  )
}
