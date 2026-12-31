import { Link } from 'react-router'
import { collections } from '../data/collections'
import { studio } from '../data/studio'
import Phase from './Phase'
import s from './Footer.module.css'

export default function Footer() {
  return (
    <footer className={s.footer}>
      <div className={s.columns}>
        <p className={s.logo}>LUNE</p>
        <nav aria-label="Collections">
          <ul>
            {collections.map((c) => (
              <li key={c.slug}><Link to={`/collections/${c.slug}`}><Phase phase={c.slug} size={16} />{c.name}</Link></li>
            ))}
          </ul>
        </nav>
        <nav aria-label="Footer">
          <ul>
            <li><Link to="/pieces">All pieces</Link></li>
            <li><Link to="/story">Our story</Link></li>
            <li><Link to="/editorial">Editorial</Link></li>
            <li><Link to="/contact">Contact</Link></li>
          </ul>
        </nav>
        <address>
          {studio.address.map((line) => <span key={line}>{line}</span>)}
          <a href={`mailto:${studio.email}`}>{studio.email}</a>
        </address>
      </div>
      <p className={s.note}>
        LUNE is a fictional brand, designed and built by MARYAM as a concept project. Nothing shown here is for sale.
      </p>
    </footer>
  )
}
