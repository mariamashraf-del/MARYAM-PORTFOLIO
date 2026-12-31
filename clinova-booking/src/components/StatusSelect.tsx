import { setStatus, statusChoices, statuses, useBookings, type Booking, type Status } from '../store/bookings'

export default function StatusSelect({ booking, id, label, onProblem }: { booking: Booking; id?: string; label?: string; onProblem: (message: string) => void }) {
  const { now } = useBookings()
  return (
    <select id={id} className="control" aria-label={label} value={booking.status} onChange={(e) => {
      const ok = setStatus(booking, e.target.value as Status).ok
      onProblem(ok ? '' : `${booking.patient.name} can’t have ${booking.time} back, because someone else has booked it. Move them to another time.`)
    }}>
      {statusChoices(booking, now).map((v) => <option key={v} value={v}>{statuses[v]}</option>)}
    </select>
  )
}
