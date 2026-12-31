import type { ReactNode } from 'react'
import { daysBetween, formatDay, type Day } from '../lib/time'
import s from './DayTabs.module.css'

interface Props { days: Day[]; value: Day; today: Day; onChange: (day: Day) => void; note?: (day: Day) => ReactNode; empty?: (day: Day) => boolean; label: string }

export default function DayTabs({ days, value, today, onChange, note, empty, label }: Props) {
  return (
    <div className={s.days} role="group" aria-label={label}>
      {days.map((d) => (
        <button key={d} type="button" aria-pressed={d === value} aria-label={`${formatDay(d)}${note ? `, ${note(d)}` : ''}`} disabled={empty?.(d)} onClick={() => onChange(d)}>
          <span>{daysBetween(today, d) === 0 ? 'Today' : formatDay(d, 'weekday')}</span><strong>{formatDay(d, 'number')}</strong>{note && <small>{note(d)}</small>}
        </button>
      ))}
    </div>
  )
}
