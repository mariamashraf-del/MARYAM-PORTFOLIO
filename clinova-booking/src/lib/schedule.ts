import type { Doctor } from '../data/doctors'
import { addDays, daysBetween, toMinutes, toTime, weekday, type Day, type Now, type Time } from './time'

/** Bookings open four weeks ahead and close half an hour before the appointment. */
export const HORIZON = 28
const NOTICE = 30

export interface Slot { doctor: string; day: Day; time: Time }
export const slotKey = (s: Slot) => `${s.doctor}|${s.day}|${s.time}`

/** Every appointment time in a doctor's working day, free or not. */
export function daySlots(doctor: Doctor, day: Day): Time[] {
  return (doctor.hours[weekday(day)] ?? []).flatMap(([from, to]) => {
    const times: Time[] = []
    for (let m = toMinutes(from); m + doctor.length <= toMinutes(to); m += doctor.length) times.push(toTime(m))
    return times
  })
}

export const hasStarted = (s: { day: Day; time: Time }, now: Now) => s.day < now.day || (s.day === now.day && s.time <= now.time)

export function isOpen(s: { day: Day; time: Time }, now: Now) {
  const ahead = daysBetween(now.day, s.day)
  return ahead >= 0 && ahead < HORIZON && (ahead > 0 || toMinutes(s.time) >= toMinutes(now.time) + NOTICE)
}

export const isFree = (doctor: Doctor, day: Day, time: Time, taken: Set<string>, now: Now) =>
  isOpen({ day, time }, now) && daySlots(doctor, day).includes(time) && !taken.has(slotKey({ doctor: doctor.slug, day, time }))

export const freeTimes = (doctor: Doctor, day: Day, taken: Set<string>, now: Now) => daySlots(doctor, day).filter((t) => isFree(doctor, day, t, taken, now))

/** The next free appointments, soonest first. */
export function nextFree(doctor: Doctor, taken: Set<string>, now: Now, count = 1): Slot[] {
  const found: Slot[] = []
  for (let i = 0; i < HORIZON && found.length < count; i++) {
    const day = addDays(now.day, i)
    found.push(...freeTimes(doctor, day, taken, now).map((time) => ({ doctor: doctor.slug, day, time })))
  }
  return found.slice(0, count)
}

export const bySlot = (a: { day: Day; time: Time }, b: { day: Day; time: Time }) => (a.day + a.time).localeCompare(b.day + b.time)
