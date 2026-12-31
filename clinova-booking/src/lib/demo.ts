import { doctors, type SpecialtySlug } from '../data/doctors'
import type { Booking, Status } from '../store/bookings'
import { daySlots, HORIZON, hasStarted } from './schedule'
import { addDays, daysBetween, toMinutes, toTime, type Day, type Now } from './time'

/**
 * Invented bookings, so the calendar looks like a working clinic.
 * They are worked out from the doctor, day and time and never stored, which means
 * the same appointment always has the same patient and the demo is never out of date.
 */
export const HISTORY = 14

const first = ['Aisha', 'Ben', 'Carmen', 'Dina', 'Elias', 'Farah', 'George', 'Hana', 'Imran', 'Julia', 'Khalid', 'Leila', 'Mateo', 'Noor', 'Oscar', 'Petra', 'Rania', 'Samir', 'Tessa', 'Umar', 'Vera', 'Walid', 'Yara', 'Zain']
const last = ['Abbas', 'Barker', 'Costa', 'Darwish', 'Evans', 'Farouk', 'Grant', 'Haddad', 'Iqbal', 'Jensen', 'Khoury', 'Lopez', 'Mansour', 'Novak', 'Osman', 'Patel', 'Reyes', 'Saleh', 'Turner', 'Weiss']
const reasons: Record<SpecialtySlug, string[]> = {
  general: ['Cough for two weeks', 'Repeat prescription', 'Yearly check-up', 'Tired all the time', 'Travel vaccines'],
  children: ['Fever since Sunday', 'Two-year vaccines', 'Rash on both arms', 'Asthma review', 'School check-up'],
  heart: ['Blood pressure review', 'Palpitations at night', 'Cholesterol results', 'Father had heart disease'],
  skin: ['Mole has changed', 'Acne follow-up', 'Eczema on hands', 'Hair loss'],
  bones: ['Knee pain after running', 'Lower back pain', 'Wrist fracture follow-up', 'Stiff shoulder'],
  women: ['20-week check', 'Contraception advice', 'Painful periods', 'Menopause symptoms'],
  digestion: ['Heartburn most evenings', 'Bloating after meals', 'Test results', 'Stomach pain'],
  mind: ['First appointment', 'Follow-up', 'Trouble sleeping', 'Medication review'],
}

function hash(text: string) {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  h = Math.imul(h ^ (h >>> 15), 2246822507)
  h = Math.imul(h ^ (h >>> 13), 3266489909)
  return (h ^ (h >>> 16)) >>> 0
}
const chance = (key: string) => hash(key) / 2 ** 32
const pick = <T,>(list: readonly T[], key: string) => list[hash(key) % list.length]

function statusOf(key: string, day: Day, time: string, length: number, now: Now): Status {
  const n = chance(`${key}status`)
  if (n < 0.06) return 'cancelled'
  if (hasStarted({ day, time: toTime(toMinutes(time) + length) }, now)) return n < 0.12 ? 'missed' : 'completed'
  if (hasStarted({ day, time }, now)) return 'confirmed'
  return n < 0.26 ? 'pending' : 'confirmed'
}

export function demoBookings(now: Now): Booking[] {
  const list: Booking[] = []
  for (let i = -HISTORY; i < HORIZON; i++) {
    const day = addDays(now.day, i)
    // Diaries fill up as the day gets closer. The share only grows, so nobody disappears overnight.
    const full = i <= 0 ? 0.74 : Math.max(0.16, 0.72 - i * 0.045)
    for (const doctor of doctors) {
      for (const time of daySlots(doctor, day)) {
        const key = `${doctor.slug}.${day}.${time}`
        if (chance(key) >= full) continue
        const child = doctor.specialty === 'children'
        const name = `${pick(first, `${key}f`)} ${pick(last, `${key}l`)}`
        const year = Number(day.slice(0, 4)) - (child ? 1 + (hash(`${key}y`) % 13) : 19 + (hash(`${key}y`) % 58))
        list.push({
          id: key, source: 'demo', doctor: doctor.slug, day, time, status: statusOf(key, day, time, doctor.length, now),
          patient: {
            name, email: `${name.toLowerCase().replace(' ', '.')}@example.com`, phone: `+971 50 000 ${String(hash(`${key}p`) % 10000).padStart(4, '0')}`,
            birth: `${year}-${String(1 + (hash(`${key}m`) % 12)).padStart(2, '0')}-${String(1 + (hash(`${key}d`) % 28)).padStart(2, '0')}`,
            firstVisit: chance(`${key}v`) < 0.3, reason: pick(reasons[doctor.specialty], `${key}r`),
          },
        })
      }
    }
  }
  return list
}

/** A short code to read out over the phone. */
export const reference = (id: string) => `CL-${hash(id).toString(36).toUpperCase().padStart(7, '0').slice(-5)}`
export const demoAge = (birth: Day, day: Day) => Math.floor(daysBetween(birth, day) / 365.25)
