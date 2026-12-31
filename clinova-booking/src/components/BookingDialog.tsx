import { X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { doctors, getDoctor } from '../data/doctors'
import { demoAge, reference } from '../lib/demo'
import { hasStarted } from '../lib/schedule'
import { formatDay, type Day, type Time } from '../lib/time'
import { moveBooking, useBookings, type Booking } from '../store/bookings'
import CancelButton from './CancelButton'
import SlotPicker from './SlotPicker'
import Status from './Status'
import StatusSelect from './StatusSelect'
import s from './BookingDialog.module.css'

export default function BookingDialog({ booking: b, onClose }: { booking: Booking; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const { now } = useBookings()
  const [moving, setMoving] = useState(false)
  const [target, setTarget] = useState(b.doctor)
  const [slot, setSlot] = useState<{ day: Day; time: Time | null } | null>(null)
  const [message, setMessage] = useState('')
  const d = getDoctor(b.doctor)!
  const to = getDoctor(target)!
  const past = hasStarted(b, now)
  // Children stay with children's doctors, and adults with the others.
  const child = d.specialty === 'children'
  const options = doctors.filter((x) => (x.specialty === 'children') === child)

  useEffect(() => ref.current!.showModal(), [])
  const move = () => {
    if (!slot?.time) return
    const result = moveBooking(b, { doctor: target, day: slot.day, time: slot.time })
    if (result.ok) { setMoving(false); setMessage(`Moved to ${formatDay(slot.day)} at ${slot.time}, with ${to.name}.`); setSlot(null) }
    else { setMessage(`${slot.time} has just been taken. Choose another time.`); setSlot({ day: slot.day, time: null }) }
  }

  return (
    <dialog ref={ref} className={s.dialog} aria-labelledby="booking-title" onClose={onClose} onClick={(e) => { if (e.target === ref.current) ref.current.close() }}>
      <div className={s.inner}>
        <div className={s.head}><h2 id="booking-title" className="t-l">{b.patient.name}</h2><button aria-label="Close" onClick={() => ref.current!.close()}><X aria-hidden /></button></div>
        <p className={s.when}><strong>{b.time}</strong> {formatDay(b.day)}, {d.name} <Status value={b.status} /></p>
        {message && <p className="notice" role="status">{message}</p>}
        {moving ? (
          <>
            <div className="field"><label htmlFor="to">Doctor</label><select id="to" value={target} onChange={(e) => { setTarget(e.target.value); setSlot(null) }}>{options.map((x) => <option key={x.slug} value={x.slug}>{x.name}, {x.role.toLowerCase()}</option>)}</select></div>
            <SlotPicker key={target} doctor={to} day={slot?.day ?? null} time={slot?.time ?? null} onChange={(day, time) => setSlot({ day, time })} />
            <div className={s.actions}><button className="button" disabled={!slot?.time} onClick={move}>{slot?.time ? `Move to ${slot.time}` : 'Choose a time'}</button><button className="button quiet" onClick={() => setMoving(false)}>Back</button></div>
          </>
        ) : (
          <>
            <dl>
              <div><dt>Reason</dt><dd>{b.patient.reason}</dd></div>
              <div><dt>Age</dt><dd>{demoAge(b.patient.birth, now.day)}, born {formatDay(b.patient.birth, 'full')}</dd></div>
              <div><dt>Phone</dt><dd>{b.patient.phone}</dd></div>
              <div><dt>Email</dt><dd>{b.patient.email}</dd></div>
              <div><dt>First visit</dt><dd>{b.patient.firstVisit ? 'Yes' : 'No'}</dd></div>
              <div><dt>Reference</dt><dd>{reference(b.id)}{b.source === 'online' && ', booked on this website'}</dd></div>
            </dl>
            <div className="field"><label htmlFor="status">Status</label><StatusSelect id="status" booking={b} onProblem={setMessage} /></div>
            {!past && b.status !== 'cancelled' && <div className={s.actions}><button className="button" onClick={() => { setMoving(true); setMessage('') }}>Move appointment</button><CancelButton booking={b} /></div>}
          </>
        )}
      </div>
    </dialog>
  )
}
