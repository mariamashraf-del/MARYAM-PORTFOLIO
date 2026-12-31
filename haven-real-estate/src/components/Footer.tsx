import { Link } from 'react-router'
import { office } from '../data/agents'
import s from './Footer.module.css'

export default function Footer() {
  return (
    <footer className={s.footer}>
      <div><p className={s.name}>Haven</p><p>A concept project by MARYAM. The agency, homes and agents are invented, and messages you send stay in this browser.</p></div>
      <address>{office.street}<br />{office.city}<br />{office.phone}<br />{office.email}</address>
      <nav aria-label="Footer"><Link to="/homes">Homes for sale</Link><Link to="/agents">Agents</Link><Link to="/contact?topic=Selling">Sell your home</Link><Link to="/saved">Saved homes</Link><Link to="/office">Office</Link></nav>
    </footer>
  )
}
