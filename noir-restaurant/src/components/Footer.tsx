import { Link } from 'react-router'
import { phoneLink, restaurant } from '../data/restaurant'
import s from './Footer.module.css'

export default function Footer() {
  return (
    <footer className={s.footer}>
      <div className={s.row}>
        <address>
          {restaurant.street}, {restaurant.city}<br />
          <a href={phoneLink}>{restaurant.phone}</a><br />
          <a href={`mailto:${restaurant.email}`}>{restaurant.email}</a>
        </address>
        <dl>{restaurant.hours.map((h) => <div key={h.days}><dt>{h.days}</dt><dd>{h.time}</dd></div>)}</dl>
        <nav aria-label="Footer">
          <Link to="/menu">Menu</Link><Link to="/about">About</Link><Link to="/gallery">Gallery</Link>
          <Link to="/visit">Visit and contact</Link><Link to="/reserve">Reserve a table</Link>
        </nav>
      </div>
      <p className={s.end}>NOIR is a fictional restaurant, designed and built by MARYAM as a concept project. Reservations made here are a demo.</p>
    </footer>
  )
}
