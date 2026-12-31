import { Link } from 'react-router'
import Phase from '../components/Phase'
import Picture from '../components/Picture'
import { collections } from '../data/collections'
import { pieces } from '../data/pieces'
import { usePageMeta } from '../lib/usePageMeta'
import s from './Collections.module.css'

export default function Collections() {
  usePageMeta('Collections', 'Four LUNE collections: New Moon, Crescent, Half Moon and Full Moon.')
  return (
    <>
      <header className={s.intro}>
        <h1 className="title-xl">Four phases</h1>
        <p>A collection arrives with each season and stays. In order, they run from our darkest cloth to our lightest.</p>
      </header>
      <ul className={s.strips}>
        {collections.map((c) => (
          <li key={c.slug}>
            <Link to={`/collections/${c.slug}`}>
              <Picture photo={c.photo} sizes="(max-width: 799px) 100vw, 45vw" decorative priority />
              <div className={s.label} style={{ background: c.background, color: c.ink }}>
                <h2><Phase phase={c.slug} size={22} />{c.name}</h2>
                <p>{c.tone}, {pieces.filter((p) => p.collection === c.slug).length} pieces</p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}
