import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import type { Doctor } from '../data/doctors'
import { daySlots, freeTimes, HORIZON, nextFree } from '../lib/schedule'
import { addDays, daysBetween, formatDay, type Day, type Time } from '../lib/time'
import { useBookings } from '../store/bookings'
import DayTabs from './DayTabs'
import s from './SlotPicker.module.css'

interface Props { doctor: Doctor; day: Day | null; time: Time | null; onChange: (day: Day, time: Time | null) => void }
const parts: [string, Time, Time][] = [['Morning', '00:00', '12:00'], ['Afternoon', '12:00', '17:00'], ['Evening', '17:00', '24:00']]

/** Four weeks of days and the times in one of them. Used by patients and by the clinic desk. */
export default function SlotPicker({ doctor, day: chosen, time, onChange }: Props) {
  const { taken, now } = useBookings()
  const soonest = nextFree(doctor, taken, now)[0]?.day ?? now.day
  const day = chosen && daysBetween(now.day, chosen) >= 0 && daysBetween(now.day, chosen) < HORIZON ? chosen : soonest
  const [week, setWeek] = useState(Math.floor(daysBetween(now.day, day) / 7))
  const days = Array.from({ length: 7 }, (_, i) => addDays(now.day, week * 7 + i))
  const free = freeTimes(doctor, day, taken, now)
  const all = daySlots(doctor, day)
  const count = (d: Day) => freeTimes(doctor, d, taken, now).length
  const visible = days.includes(day)

  return (
    <div className={s.picker}>
      <div className={s.weeks}>
        <h2 className="t-m">{formatDay(days[0], 'short')} to {formatDay(days[6], 'short')}</h2>
        <button type="button" aria-label="Earlier week" disabled={week === 0} onClick={() => setWeek(week - 1)}><ChevronLeft aria-hidden /></button>
        <button type="button" aria-label="Later week" disabled={week === HORIZON / 7 - 1} onClick={() => setWeek(week + 1)}><ChevronRight aria-hidden /></button>
      </div>
      <DayTabs label="Day" days={days} value={day} today={now.day} onChange={(d) => onChange(d, null)} note={(d) => (daySlots(doctor, d).length === 0 ? 'Away' : `${count(d)} free`)} empty={(d) => count(d) === 0} />
      {visible ? (
        <div className={s.times} role="group" aria-label={`Times on ${formatDay(day)}`}>
          <h3>{formatDay(day)}</h3>
          {parts.map(([name, from, to]) => {
            const times = all.filter((t) => t >= from && t < to)
            return times.length > 0 && (
              <div key={name}>
                <p>{name}</p>
                <ul>{times.map((t) => <li key={t}><button type="button" disabled={!free.includes(t)} aria-pressed={t === time} aria-label={free.includes(t) ? t : `${t}, not available`} onClick={() => onChange(day, t)}>{t}</button></li>)}</ul>
              </div>
            )
          })}
        </div>
      ) : <p className="soft">Choose a day to see its times.</p>}
    </div>
  )
}
