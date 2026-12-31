import { Link } from 'react-router'
import { clinic } from '../data/clinic'
import s from './Footer.module.css'

export default function Footer() {
  return (
    <footer className={s.footer}>
      <p className={s.demo}><strong>This is a demo, not a medical service.</strong> Clinova, its doctors and its patients are invented. Bookings stay in your browser, unprotected, so please don’t enter real health information.</p>
      <address>{clinic.address.map((l) => <span key={l}>{l}</span>)}</address>
      <ul>{clinic.hours.map(([d, h]) => <li key={d}><span>{d}</span> {h}</li>)}</ul>
      <nav aria-label="Footer"><Link to="/doctors">Doctors</Link><Link to="/visit">Your visit</Link><Link to="/appointments">My appointments</Link><Link to="/admin">Clinic desk</Link></nav>
      <p className={s.credit}>Designed and built by MARYAM as a concept project.</p>
    </footer>
  )
}
