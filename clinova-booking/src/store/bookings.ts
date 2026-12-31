import { useSyncExternalStore } from 'react'
import { getDoctor } from '../data/doctors'
import { demoBookings } from '../lib/demo'
import { hasStarted, isFree, slotKey, type Slot } from '../lib/schedule'
import { getNow, isDay, useNow, type Day, type Now, type Time } from '../lib/time'

export const statuses = { pending: 'To confirm', confirmed: 'Confirmed', completed: 'Completed', missed: 'Missed', cancelled: 'Cancelled' } as const
export type Status = keyof typeof statuses

export interface Patient { name: string; phone: string; email: string; birth: Day; firstVisit: boolean; reason: string }
export interface Booking { id: string; source: 'online' | 'demo'; doctor: string; day: Day; time: Time; status: Status; patient: Patient }

/** Saved: bookings made here, and what the front desk changed on demo bookings. */
interface Saved { online: Booking[]; changes: Record<string, Partial<Pick<Booking, 'doctor' | 'day' | 'time' | 'status'>>> }

const KEY = 'clinova:bookings'
const listeners = new Set<() => void>()
const raw = () => { try { return localStorage.getItem(KEY) ?? '' } catch { return '' } }

const validSlot = (s: Partial<Slot>) => !!getDoctor(s.doctor) && isDay(s.day) && /^\d\d:\d\d$/.test(s.time ?? '')
function parse(text: string): Saved {
  try {
    const v = JSON.parse(text) as Partial<Saved>
    return {
      online: (Array.isArray(v.online) ? v.online : []).filter((b) => b && validSlot(b) && b.status in statuses && typeof b.patient?.name === 'string'),
      changes: Object.fromEntries(Object.entries(v.changes ?? {}).filter(([, c]) => c && (!c.status || c.status in statuses) && (!c.day || validSlot(c)))),
    }
  } catch { return { online: [], changes: {} } }
}

const holds = (b: Booking) => b.status !== 'cancelled'

function combine(saved: Saved, now: Now): Booking[] {
  const demo = demoBookings(now).map((b) => ({ ...b, ...saved.changes[b.id] }))
  const claimed = [...saved.online, ...demo.filter((b) => saved.changes[b.id])]
  const held = new Set(claimed.filter(holds).map(slotKey))
  // A demo booking never lands on a time that a person has already taken.
  return [...claimed, ...demo.filter((b) => !saved.changes[b.id] && !(holds(b) && held.has(slotKey(b))))]
}

interface View { bookings: Booking[]; taken: Set<string> }
let cache: { key: string; view: View } | null = null
function view(now: Now): View {
  const text = raw()
  const key = `${now.day}T${now.time}${text}`
  if (cache?.key !== key) {
    const bookings = combine(parse(text), now)
    cache = { key, view: { bookings, taken: new Set(bookings.filter(holds).map(slotKey)) } }
  }
  return cache.view
}

const subscribe = (fn: () => void) => {
  const onStorage = (e: StorageEvent) => { if (e.key === KEY || e.key === null) fn() }
  listeners.add(fn)
  window.addEventListener('storage', onStorage)
  return () => { listeners.delete(fn); window.removeEventListener('storage', onStorage) }
}
export function useBookings(): View & { now: Now } {
  const now = useNow()
  useSyncExternalStore(subscribe, raw)
  return { ...view(now), now }
}

function save(saved: Saved) {
  localStorage.setItem(KEY, JSON.stringify(saved))
  listeners.forEach((fn) => fn())
}
function update(id: string, change: Partial<Booking>) {
  const saved = parse(raw())
  if (saved.online.some((b) => b.id === id)) saved.online = saved.online.map((b) => (b.id === id ? { ...b, ...change } : b))
  else {
    const { doctor, day, time, status } = { ...view(getNow()).bookings.find((b) => b.id === id)!, ...change }
    saved.changes[id] = { doctor, day, time, status }
  }
  save(saved)
}

export type Result = { ok: true; id: string } | { ok: false; reason: 'taken' | 'failed' }

/**
 * Every write reads storage again first, so a time that was taken in another tab
 * a moment ago is refused. A real clinic needs the same check in its database.
 */
export function createBooking(slot: Slot, patient: Patient): Result {
  const now = getNow()
  const doctor = getDoctor(slot.doctor)
  if (!doctor || !isFree(doctor, slot.day, slot.time, view(now).taken, now)) return { ok: false, reason: 'taken' }
  const id = Math.random().toString(36).slice(2, 12)
  const saved = parse(raw())
  try { save({ ...saved, online: [{ id, source: 'online', ...slot, status: 'pending', patient }, ...saved.online] }) } catch { return { ok: false, reason: 'failed' } }
  return { ok: true, id }
}

export function moveBooking(booking: Booking, slot: Slot): Result {
  const now = getNow()
  const doctor = getDoctor(slot.doctor)
  if (!doctor || !isFree(doctor, slot.day, slot.time, view(now).taken, now)) return { ok: false, reason: 'taken' }
  update(booking.id, { doctor: slot.doctor, day: slot.day, time: slot.time, status: 'confirmed' })
  return { ok: true, id: booking.id }
}

export function setStatus(booking: Booking, status: Status): Result {
  // Bringing back a cancelled booking only works while nobody else has the time.
  if (booking.status === 'cancelled' && status !== 'cancelled' && view(getNow()).taken.has(slotKey(booking))) return { ok: false, reason: 'taken' }
  update(booking.id, { status })
  return { ok: true, id: booking.id }
}

/** What the front desk can choose: nobody has "missed" an appointment that hasn't started. */
export const statusChoices = (b: Booking, now: Now) =>
  (Object.keys(statuses) as Status[]).filter((s) => s === b.status || (hasStarted(b, now) ? s !== 'pending' : s !== 'completed' && s !== 'missed'))

export const hasChanges = () => raw() !== ''
export function resetDemo() { localStorage.removeItem(KEY); listeners.forEach((fn) => fn()) }
