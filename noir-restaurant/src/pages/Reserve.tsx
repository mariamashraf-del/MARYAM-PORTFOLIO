import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { phoneLink, restaurant } from '../data/restaurant'
import {
  addDays, cancelBooking, DAYS_AHEAD, formatDay, getSlots, isClosed, isoDate, MAX_GUESTS, saveBooking, useBooking, validateBooking,
  type Booking, type BookingErrors, type Guest,
} from '../lib/booking'
import { usePageMeta } from '../lib/usePageMeta'
import s from './Reserve.module.css'

const occasions = ['No occasion', 'Birthday', 'Anniversary', 'Business dinner', 'First date']

function Field({ id, label, error, children }: { id: string; label: string; error?: string; children: ReactNode }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children}
      {error && <p className="problem" id={`${id}-error`}>{error}</p>}
    </div>
  )
}

function BookingForm({ existing, onDone }: { existing: Booking | null; onDone: () => void }) {
  const [params] = useSearchParams()
  const today = isoDate(new Date())
  const last = addDays(today, DAYS_AHEAD)
  const asked = params.get('date') ?? ''
  const askedGuests = Number(params.get('guests'))

  const [guests, setGuests] = useState(existing?.guests ?? (Number.isInteger(askedGuests) && askedGuests >= 1 && askedGuests <= MAX_GUESTS ? askedGuests : 2))
  const [date, setDate] = useState(existing?.date ?? (/^\d{4}-\d{2}-\d{2}$/.test(asked) && asked >= today && asked <= last ? asked : ''))
  const [time, setTime] = useState(existing?.time ?? '')
  const [guest, setGuest] = useState<Guest>(() => ({
    // Copied field by field: day, time and party size have their own state and must not travel along.
    name: existing?.name ?? '',
    phone: existing?.phone ?? '',
    email: existing?.email ?? '',
    occasion: existing?.occasion ?? occasions[0],
    notes: existing?.notes ?? '',
  }))
  const [errors, setErrors] = useState<BookingErrors>({})
  const [tried, setTried] = useState(false)
  const form = useRef<HTMLFormElement>(null)

  const days = useMemo(() => Array.from({ length: 14 }, (_, i) => addDays(today, i)), [today])
  const slots = date ? getSlots(date, guests, new Date(), existing) : []
  const chosen = slots.some((x) => x.time === time && x.available) ? time : ''

  const check = (patch: Partial<Guest & { date: string; time: string }>) => {
    if (tried) setErrors(validateBooking({ date, time: chosen, ...guest, ...patch }))
  }
  const pickDay = (value: string) => { setDate(value); setTime(''); check({ date: value, time: '' }) }
  const pickTime = (value: string) => { setTime(value); check({ time: value }) }
  const edit = (patch: Partial<Guest>) => { setGuest({ ...guest, ...patch }); check(patch) }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    // Checked again at the last moment, in case the sitting filled up or passed while the form was open.
    const stillFree = getSlots(date, guests, new Date(), existing).some((x) => x.time === chosen && x.available)
    const found = validateBooking({ date, time: stillFree ? chosen : '', ...guest })
    setTried(true)
    setErrors(found)
    const first = (['date', 'time', 'name', 'phone', 'email'] as const).find((k) => found[k])
    if (first) {
      const target = form.current?.querySelector<HTMLElement>(first === 'time' ? 'input[name=time]:not(:disabled), #times' : first === 'date' ? 'input[name=day]:not(:disabled)' : `#${first}`)
      target?.focus()
      return
    }
    saveBooking({ date, time: chosen, guests, ...guest, name: guest.name.trim(), phone: guest.phone.trim(), email: guest.email.trim() })
    onDone()
  }

  const props = (id: 'name' | 'phone' | 'email') => ({
    id, value: guest[id], 'aria-invalid': !!errors[id], 'aria-describedby': errors[id] ? `${id}-error` : undefined,
    onChange: (e: { target: { value: string } }) => edit({ [id]: e.target.value }),
  })

  return (
    <form ref={form} className={s.form} onSubmit={submit} noValidate>
      <fieldset className={s.guests}>
        <legend>How many of you?</legend>
        <div>
          {Array.from({ length: MAX_GUESTS }, (_, i) => i + 1).map((n) => (
            <label key={n}><input type="radio" name="guests" value={n} checked={guests === n} onChange={() => setGuests(n)} /><span>{n}</span></label>
          ))}
        </div>
        <p className="dim">For nine or more, <Link className={s.inline} to="/visit#groups">write to us</Link> or call <a className={s.inline} href={phoneLink}>{restaurant.phone}</a>.</p>
      </fieldset>

      <fieldset className={s.days} aria-describedby={errors.date ? 'date-error' : undefined}>
        <legend>Which day?</legend>
        <div className={s.strip}>
          {days.map((d) => (
            <label key={d} className={isClosed(d) ? s.closed : undefined}>
              <input type="radio" name="day" value={d} checked={date === d} disabled={isClosed(d)} onChange={() => pickDay(d)} aria-label={`${formatDay(d)}${isClosed(d) ? ', closed' : ''}`} />
              <span><small>{d === today ? 'Today' : formatDay(d, { weekday: 'short' })}</small>{formatDay(d, { day: 'numeric' })}<small>{isClosed(d) ? 'Closed' : formatDay(d, { month: 'short' })}</small></span>
            </label>
          ))}
        </div>
        <label className={s.later}>
          Or a later date
          <input type="date" min={today} max={last} value={days.includes(date) ? '' : date} onChange={(e) => pickDay(e.target.value)} />
        </label>
        {errors.date && <p className="problem" id="date-error">{errors.date}</p>}
      </fieldset>

      {date && (
        <fieldset id="times" tabIndex={-1} className={s.times} aria-describedby={errors.time ? 'time-error' : undefined}>
          <legend>What time on {formatDay(date)}?</legend>
          {slots.length > 0 ? (
            <div>
              {slots.map((x) => (
                <label key={x.time}>
                  <input type="radio" name="time" value={x.time} checked={chosen === x.time} disabled={!x.available} onChange={() => pickTime(x.time)} aria-label={x.available ? x.time : `${x.time}, full`} />
                  <span>{x.time}{!x.available && <small>Full</small>}</span>
                </label>
              ))}
            </div>
          ) : (
            <p className="dim">{isClosed(date) ? 'We are closed on Mondays. Please choose another day.' : date < today || date > last ? `We take bookings up to ${DAYS_AHEAD} days ahead.` : 'There are no more sittings today. Please choose another day.'}</p>
          )}
          {errors.time && slots.length > 0 && <p className="problem" id="time-error">{errors.time}</p>}
        </fieldset>
      )}

      <div className={s.details}>
        <Field id="name" label="Name for the table" error={errors.name}><input autoComplete="name" {...props('name')} /></Field>
        <Field id="phone" label="Phone" error={errors.phone}><input type="tel" autoComplete="tel" {...props('phone')} /></Field>
        <Field id="email" label="Email" error={errors.email}><input type="email" autoComplete="email" {...props('email')} /></Field>
        <Field id="occasion" label="Occasion"><select id="occasion" value={guest.occasion} onChange={(e) => edit({ occasion: e.target.value })}>{occasions.map((o) => <option key={o}>{o}</option>)}</select></Field>
        <div className={s.full}><Field id="notes" label="Allergies or requests (optional)"><textarea id="notes" rows={3} maxLength={300} value={guest.notes} onChange={(e) => edit({ notes: e.target.value })} /></Field></div>
      </div>

      <div className={s.submit}>
        <p role="status">{date && chosen ? `Table for ${guests} on ${formatDay(date)} at ${chosen}` : `Table for ${guests}${date ? ` on ${formatDay(date)}` : ''}`}</p>
        <button className="button">{existing ? 'Save changes' : 'Reserve the table'}</button>
        {existing && <button type="button" className="button quiet" onClick={onDone}>Keep it as it was</button>}
      </div>
      <p className="dim">Demo: your booking is saved in this browser only. No real table is held and nobody is contacted.</p>
    </form>
  )
}

function Confirmation({ booking, onEdit, onCancelled }: { booking: Booking; onEdit: () => void; onCancelled: () => void }) {
  const [asking, setAsking] = useState(false)
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => title.current?.focus(), [])
  return (
    <section className={s.ticket}>
      <div className={s.stub}>
        <h2 ref={title} tabIndex={-1} className="display-l">Your table is booked, {booking.name.split(' ')[0]}</h2>
        <p>We hold it for 15 minutes after {booking.time}. Running late? Call <a className={s.inline} href={phoneLink}>{restaurant.phone}</a>.</p>
      </div>
      <dl>
        <div><dt>Day</dt><dd>{formatDay(booking.date)}</dd></div>
        <div><dt>Time</dt><dd>{booking.time}</dd></div>
        <div><dt>Guests</dt><dd>{booking.guests}</dd></div>
        <div><dt>Reference</dt><dd>{booking.reference}</dd></div>
        {booking.occasion !== occasions[0] && <div><dt>Occasion</dt><dd>{booking.occasion}</dd></div>}
        {booking.notes && <div className={s.full}><dt>Your note</dt><dd>{booking.notes}</dd></div>}
      </dl>
      {asking ? (
        <div className={s.actions} role="group" aria-label="Cancel this booking?">
          <p>Cancel this booking?</p>
          <button className="button" autoFocus onClick={() => { cancelBooking(); onCancelled() }}>Yes, cancel it</button>
          <button className="button quiet" onClick={() => setAsking(false)}>Keep the table</button>
        </div>
      ) : (
        <div className={s.actions}>
          <button className="button" onClick={onEdit}>Change booking</button>
          <button className="button quiet" onClick={() => setAsking(true)}>Cancel booking</button>
          <Link className="text-link" to="/menu">Look at the menu</Link>
        </div>
      )}
      <p className={s.demo}>This is a demo booking, saved in this browser only. No real table is held.</p>
    </section>
  )
}

export default function Reserve() {
  usePageMeta('Reserve', 'Reserve a table at NOIR for up to eight people.')
  const booking = useBooking()
  const [editing, setEditing] = useState(false)
  const [cancelled, setCancelled] = useState(false)
  return (
    <div className={s.page}>
      <h1 className="display-xl">{booking && !editing ? 'See you soon' : 'Reserve'}</h1>
      {cancelled && !booking && <p className={s.notice} role="status">Your booking is cancelled. You can make a new one below.</p>}
      {booking && !editing
        ? <Confirmation booking={booking} onEdit={() => setEditing(true)} onCancelled={() => setCancelled(true)} />
        : <BookingForm existing={booking} onDone={() => { setEditing(false); setCancelled(false); window.scrollTo(0, 0) }} />}
    </div>
  )
}
