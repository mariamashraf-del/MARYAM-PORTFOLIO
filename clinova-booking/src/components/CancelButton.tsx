import { useState } from 'react'
import { setStatus, type Booking } from '../store/bookings'

export default function CancelButton({ booking }: { booking: Booking }) {
  const [asking, setAsking] = useState(false)
  if (!asking) return <button type="button" className="button quiet" onClick={() => setAsking(true)}>Cancel appointment</button>
  return (
    <span role="group" aria-label="Cancel this appointment?" style={{ display: 'inline-flex', flexWrap: 'wrap', gap: '0.6rem' }}>
      <button type="button" autoFocus className="button danger" onClick={() => { setStatus(booking, 'cancelled'); setAsking(false) }}>Yes, cancel it</button>
      <button type="button" className="button quiet" onClick={() => setAsking(false)}>Keep it</button>
    </span>
  )
}
