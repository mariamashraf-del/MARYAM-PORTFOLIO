import { Link } from 'react-router'
import HomeCard from '../components/HomeCard'
import type { Home } from '../data/types'
import { num, rand } from '../lib/format'
import { usePageMeta } from '../lib/usePageMeta'
import { useHaven, useHomes } from '../store/haven'
import s from './Saved.module.css'

const rows: [string, (h: Home) => string][] = [['Price', (h) => rand(h.price)], ['Price a square metre', (h) => rand(h.price / h.floor)], ['Floor area', (h) => `${num(h.floor)} m²`], ['Land', (h) => (h.land ? `${num(h.land)} m²` : 'Shared')], ['Bedrooms', (h) => num(h.beds)], ['Bathrooms', (h) => num(h.baths)], ['Parking', (h) => (h.parking ? num(h.parking) : 'Street')], ['Suburb', (h) => h.suburb], ['Status', (h) => h.status], ['Features', (h) => h.features.join(', ') || 'None listed']]

export default function Saved() {
  usePageMeta('Saved homes', 'The homes you saved, side by side.')
  const ids = useHaven((st) => st.saved)
  const all = useHomes()
  const homes = ids.map((id) => all.find((h) => h.id === id)).filter((h): h is Home => !!h)
  return (
    <div className="page">
      <h1>Saved homes</h1>
      {homes.length === 0 ? <div className={s.none}><p>Tap the heart on a home to keep it here. Save two or more and we’ll line them up for you.</p><Link className="button primary" to="/homes">Look at homes</Link></div> : (
        <>
          <div className={s.cards}>{homes.map((h) => <HomeCard key={h.id} home={h} level="h2" sizes="(max-width: 767px) 100vw, 33vw" />)}</div>
          {homes.length > 1 && (
            <section>
              <h2>Side by side</h2>
              <div className={s.scroll} tabIndex={0} role="region" aria-label="Comparison">
                <table><thead><tr><td />{homes.map((h) => <th key={h.id} scope="col"><Link to={`/homes/${h.id}`}>{h.name}</Link></th>)}</tr></thead><tbody>{rows.map(([label, get]) => <tr key={label}><th scope="row">{label}</th>{homes.map((h) => <td key={h.id}>{get(h)}</td>)}</tr>)}</tbody></table>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  )
}
