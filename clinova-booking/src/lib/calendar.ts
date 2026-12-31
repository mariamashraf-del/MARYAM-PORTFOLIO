import { clinic } from '../data/clinic'
import type { Doctor } from '../data/doctors'
import type { Booking } from '../store/bookings'
import { reference } from './demo'
import { toCalendar } from './time'

/** Saves the appointment as an .ics file, which every calendar app can open. */
export function downloadCalendar(b: Booking, d: Doctor) {
  const text = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Clinova demo//EN', 'BEGIN:VEVENT', `UID:${b.id}@clinova.example`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d{3}/g, '')}`,
    `DTSTART:${toCalendar(b.day, b.time)}`, `DTEND:${toCalendar(b.day, b.time, d.length)}`, `SUMMARY:${d.name} (demo)`, `LOCATION:${clinic.address.join('\\, ')}`, `DESCRIPTION:Reference ${reference(b.id)}. Demo booking\\, not a real appointment.`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n')
  const url = URL.createObjectURL(new Blob([text], { type: 'text/calendar' }))
  Object.assign(document.createElement('a'), { href: url, download: `clinova-${b.day}.ics` }).click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
