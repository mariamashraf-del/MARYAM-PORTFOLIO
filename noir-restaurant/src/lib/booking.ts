import { useSyncExternalStore } from 'react'

export interface Booking {
  reference: string
  date: string
  time: string
  guests: number
  name: string
  phone: string
  email: string
  occasion: string
  notes: string
}

export type Guest = Pick<Booking, 'name' | 'phone' | 'email' | 'occasion' | 'notes'>
export type BookingErrors = Partial<Record<'date' | 'time' | 'name' | 'phone' | 'email', string>>

export const MAX_GUESTS = 8
export const DAYS_AHEAD = 60
const SEATS_PER_SITTING = 24
const NOTICE_MINUTES = 60

/* Dates are handled as local calendar days in YYYY-MM-DD form, never as UTC timestamps. */
export function isoDate(d: Date) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
export const fromIso = (date: string) => new Date(`${date}T12:00:00`)
export function addDays(date: string, days: number) {
  const d = fromIso(date)
  d.setDate(d.getDate() + days)
  return isoDate(d)
}
export const formatDay = (date: string, options: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' }) =>
  fromIso(date).toLocaleDateString('en-GB', options)

/** First and last seating in minutes after midnight, or null on Mondays. */
function service(date: string): [number, number] | null {
  const day = fromIso(date).getDay()
  if (day === 1) return null
  return day === 5 || day === 6 ? [13 * 60, 23 * 60] : [18 * 60, 22 * 60]
}
export const isClosed = (date: string) => service(date) === null

/** Stand-in for a reservations API: a stable, made-up number of seats already taken at each sitting. */
function demoSeatsTaken(date: string, time: string) {
  let hash = 7
  for (const c of date + time) hash = (hash * 31 + c.charCodeAt(0)) % 9973
  const hour = Number(time.slice(0, 2))
  const rush = hour >= 20 && hour < 22 ? 12 : 0
  return Math.min(SEATS_PER_SITTING, (hash % 15) + rush)
}

export interface Slot { time: string; available: boolean }

/** `own` is the guest's current booking. Its seats count as free, so it can be moved or kept. */
export function getSlots(date: string, guests: number, now = new Date(), own: Booking | null = null): Slot[] {
  const hours = service(date)
  const today = isoDate(now)
  if (!hours || date < today || date > addDays(today, DAYS_AHEAD)) return []
  const earliest = date === today ? now.getHours() * 60 + now.getMinutes() + NOTICE_MINUTES : 0
  const slots: Slot[] = []
  for (let m = hours[0]; m <= hours[1]; m += 30) {
    if (m < earliest) continue
    const time = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
    const isOwn = own?.date === date && own.time === time
    const free = SEATS_PER_SITTING - demoSeatsTaken(date, time)
    slots.push({ time, available: free >= guests || (isOwn && guests <= own.guests) })
  }
  return slots
}

export function validateBooking(b: { date: string; time: string } & Guest): BookingErrors {
  const errors: BookingErrors = {}
  if (!b.date) errors.date = 'Choose a day.'
  if (!b.time) errors.time = 'Choose a time.'
  if (b.name.trim().length < 2) errors.name = 'Enter the name for the table.'
  if (!/^\+?[\d\s()-]+$/.test(b.phone.trim()) || b.phone.replace(/\D/g, '').length < 8) errors.phone = 'Enter a phone number with at least 8 digits.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(b.email.trim())) errors.email = 'Enter an email address like name@example.com.'
  return errors
}

/* The current booking, kept in Local Storage and shared by every component that shows it. */
const KEY = 'noir:booking'
const listeners = new Set<() => void>()
let current: Booking | null = read()

function read(): Booking | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Booking | null
    return saved && typeof saved.date === 'string' && saved.date >= isoDate(new Date()) ? saved : null
  } catch {
    return null
  }
}

function write(next: Booking | null) {
  current = next
  try {
    if (next) localStorage.setItem(KEY, JSON.stringify(next))
    else localStorage.removeItem(KEY)
  } catch {
    // Storage can be blocked. The booking then lasts until the page closes.
  }
  listeners.forEach((l) => l())
}

const newReference = () => `N${Array.from(crypto.getRandomValues(new Uint8Array(5)), (n) => 'ACDEFGHJKLMNPQRTUVWXY3479'[n % 25]).join('')}`

export function saveBooking(details: Omit<Booking, 'reference'>) {
  const booking = { ...details, reference: current?.reference ?? newReference() }
  write(booking)
  return booking
}
export const cancelBooking = () => write(null)

export function useBooking() {
  return useSyncExternalStore((notify) => {
    listeners.add(notify)
    const onStorage = (e: StorageEvent) => {
      if (e.key !== KEY && e.key !== null) return
      current = read()
      notify()
    }
    window.addEventListener('storage', onStorage)
    return () => {
      listeners.delete(notify)
      window.removeEventListener('storage', onStorage)
    }
  }, () => current)
}
