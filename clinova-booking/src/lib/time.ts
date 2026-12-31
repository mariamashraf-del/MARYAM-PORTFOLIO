import { useSyncExternalStore } from 'react'

/**
 * Dates are 'YYYY-MM-DD' and times 'HH:MM', always in clinic time, so a patient
 * in another country sees the same calendar as the front desk.
 */
export type Day = string
export type Time = string

/** Dubai is UTC+4 all year. */
const OFFSET = 4 * 3600_000

const stamp = () => new Date(Date.now() + OFFSET).toISOString().slice(0, 16)

const subscribe = (notify: () => void) => {
  const id = setInterval(notify, 10_000)
  document.addEventListener('visibilitychange', notify)
  return () => { clearInterval(id); document.removeEventListener('visibilitychange', notify) }
}

export interface Now { day: Day; time: Time }
export const getNow = (): Now => { const s = stamp(); return { day: s.slice(0, 10), time: s.slice(11) } }
/** The clinic's clock, to the minute. Components re-render when the minute changes. */
export function useNow(): Now {
  const s = useSyncExternalStore(subscribe, stamp)
  return { day: s.slice(0, 10), time: s.slice(11) }
}

const utc = (day: Day) => new Date(`${day}T00:00:00Z`)
export const addDays = (day: Day, n: number): Day => new Date(utc(day).getTime() + n * 86400_000).toISOString().slice(0, 10)
export const daysBetween = (from: Day, to: Day) => Math.round((utc(to).getTime() - utc(from).getTime()) / 86400_000)
export const weekday = (day: Day) => utc(day).getUTCDay()
export const isDay = (v?: string | null): v is Day => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(utc(v).getTime()) && utc(v).toISOString().startsWith(v)

const styles = {
  long: { weekday: 'long', day: 'numeric', month: 'long' },
  short: { weekday: 'short', day: 'numeric', month: 'short' },
  weekday: { weekday: 'short' },
  number: { day: 'numeric' },
  full: { day: 'numeric', month: 'long', year: 'numeric' },
} satisfies Record<string, Intl.DateTimeFormatOptions>
export const formatDay = (day: Day, style: keyof typeof styles = 'long') => new Intl.DateTimeFormat('en-GB', { ...styles[style], timeZone: 'UTC' }).format(utc(day))

/** 'today', 'tomorrow' or 'Thursday 7 January'. */
export function sayDay(day: Day, today: Day) {
  const n = daysBetween(today, day)
  return n === 0 ? 'today' : n === 1 ? 'tomorrow' : `on ${formatDay(day)}`
}

export const toMinutes = (t: Time) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3))
export const toTime = (m: number): Time => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
export const capital = (s: string) => s[0].toUpperCase() + s.slice(1)
/** A UTC timestamp for calendar files, from clinic time. */
export const toCalendar = (day: Day, time: Time, plus = 0) =>
  new Date(utc(day).getTime() + (toMinutes(time) + plus) * 60_000 - OFFSET).toISOString().replace(/[-:]|\.\d{3}/g, '')
