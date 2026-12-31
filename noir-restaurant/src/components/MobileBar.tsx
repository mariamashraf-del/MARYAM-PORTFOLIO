import { Link } from 'react-router'
import { phoneLink } from '../data/restaurant'
import { useBooking } from '../lib/booking'
import s from './MobileBar.module.css'

/** On phones, the three things people come for stay within reach of a thumb. */
export default function MobileBar() {
  const booking = useBooking()
  return (
    <nav className={s.bar} aria-label="Quick actions">
      <Link to="/menu">Menu</Link>
      <a href={phoneLink}>Call</a>
      <Link className={s.main} to="/reserve">{booking ? 'Your table' : 'Reserve a table'}</Link>
    </nav>
  )
}
