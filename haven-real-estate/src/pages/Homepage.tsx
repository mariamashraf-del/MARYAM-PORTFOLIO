import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import HomeCard, { facts } from '../components/HomeCard'
import Photo, { Portrait } from '../components/Photo'
import { agents } from '../data/agents'
import { regionNotes } from '../data/homes'
import { regions, types, type HomeType, type Region } from '../data/types'
import { applyFilters, homesPath, prices, readFilters } from '../lib/filters'
import { plural, rand, randShort } from '../lib/format'
import { usePageMeta } from '../lib/usePageMeta'
import { useHomes } from '../store/haven'
import s from './Homepage.module.css'

/** A select that is as wide as its chosen words, so that it reads as part of the sentence. */
function Blank({ label, value, text, onChange, children }: { label: string; value: string | number; text: string; onChange: (v: string) => void; children: ReactNode }) {
  return <span className={s.blank}><span aria-hidden="true">{text}</span><select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>{children}</select></span>
}
const kinds: Record<HomeType, string> = { House: 'a house', Villa: 'a villa', Apartment: 'an apartment', Townhouse: 'a townhouse' }
const bedWords = ['any number of', 'one', 'two', 'three', 'four', 'five']
const inRegion = (r: Region | '') => (r === '' ? 'in Cape Town' : r === 'South Peninsula' || r === 'Southern Suburbs' ? `in the ${r}` : `on the ${r}`.replace('on the City', 'in the City'))

export default function Homepage() {
  usePageMeta('Haven', 'Haven is a concept estate agency for Cape Town. Say what you are looking for and see the homes that fit.')
  const homes = useHomes()
  const [type, setType] = useState<HomeType | ''>('')
  const [region, setRegion] = useState<Region | ''>('')
  const [beds, setBeds] = useState(2)
  const [max, setMax] = useState(0)
  const wish = { type, region, beds, max }
  const found = useMemo(() => applyFilters(homes, { ...readFilters(new URLSearchParams()), type, region, beds, max }), [homes, type, region, beds, max])
  const newest = useMemo(() => applyFilters(homes, readFilters(new URLSearchParams())).filter((h) => h.status === 'For sale').slice(0, 5), [homes])
  const [best, ...rest] = found

  return (
    <>
      <section className={s.hero}>
        <div className={s.wish}>
          <h1>
            I’m looking for <Blank label="Type of home" value={type} text={type ? kinds[type] : 'a home'} onChange={(v) => setType(v as HomeType)}><option value="">a home</option>{types.map((t) => <option key={t} value={t}>{kinds[t]}</option>)}</Blank>{' '}
            <Blank label="Area" value={region} text={inRegion(region)} onChange={(v) => setRegion(v as Region)}><option value="">{inRegion('')}</option>{regions.map((r) => <option key={r} value={r}>{inRegion(r)}</option>)}</Blank>{' '}
            with <Blank label="Bedrooms" value={beds} text={beds ? `${bedWords[beds]} or more` : bedWords[0]} onChange={(v) => setBeds(Number(v))}>{bedWords.map((b, i) => <option key={b} value={i}>{i ? `${b} or more` : b}</option>)}</Blank> bedrooms{' '}
            for <Blank label="Highest price" value={max} text={max ? `up to ${randShort(max)}` : 'any price'} onChange={(v) => setMax(Number(v))}><option value={0}>any price</option>{prices.map((p) => <option key={p} value={p}>up to {randShort(p)}</option>)}</Blank>.
          </h1>
          <div className={s.go} role="status">{found.length ? <Link className="button primary" to={homesPath(wish)}>See {found.length === 1 ? 'this home' : `all ${found.length} homes`}</Link> : <><p>Nothing fits that yet.</p><Link className="button" to={`/contact?topic=Buying`}>Ask us to look for it</Link></>}</div>
        </div>
        <div className={s.match}>
          {best ? (
            <>
              <Link className={s.best} to={`/homes/${best.id}`}><Photo key={best.id} {...best.photos[0]} eager sizes="(max-width: 899px) 100vw, 50vw" /><span><strong>{best.name}, {best.suburb}</strong>{rand(best.price)}<small>{facts(best)}</small></span></Link>
              {rest.length > 0 && <ul>{rest.slice(0, 3).map((h) => <li key={h.id}><Link to={`/homes/${h.id}`}><Photo {...h.photos[0]} alt="" sizes="(max-width: 899px) 33vw, 17vw" /><span>{h.suburb}<small>{randShort(h.price)}</small></span></Link></li>)}</ul>}
            </>
          ) : <Photo src="coast" alt="Camps Bay beach below the Twelve Apostles at sunset" ratio={16 / 9} small={800} large={2000} sizes="(max-width: 899px) 100vw, 50vw" />}
        </div>
      </section>

      <section className={`wrap ${s.section}`}>
        <div className={s.head}><h2>Just listed</h2><Link to="/homes">All homes for sale</Link></div>
        <div className={s.newest}>{newest.map((h, i) => <HomeCard key={h.id} home={h} sizes={i === 0 ? '(max-width: 767px) 100vw, 50vw' : '(max-width: 767px) 100vw, 25vw'} />)}</div>
      </section>

      <section className={s.city}>
        <Photo src="city" alt="Cape Town from the air, with Table Mountain behind the city and the stadium by the sea" ratio={16 / 9} small={800} large={2000} />
        <div className={s.parts}>
          <h2>Four sides of one mountain</h2>
          <ul>
            {regions.map((r) => {
              const list = homes.filter((h) => h.region === r && h.status !== 'Sold')
              return <li key={r}><h3><Link to={homesPath({ region: r })}>{r}</Link></h3><p>{regionNotes[r].text}</p><p className={s.price}>{list.length ? `${plural(list.length, 'home')} from ${randShort(Math.min(...list.map((h) => h.price)))}` : 'No homes at the moment'}</p></li>
            })}
          </ul>
        </div>
      </section>

      <section className={`wrap ${s.section}`}>
        <div className={s.head}><h2>Someone who knows the street</h2><Link to="/agents">Meet the agents</Link></div>
        <ul className={s.agents}>{agents.map((a) => <li key={a.id}><Link to={`/agents/${a.id}`}><Portrait id={a.id} name="" sizes="(max-width: 767px) 45vw, 16vw" /><strong>{a.name}</strong><span>{a.role}</span></Link></li>)}</ul>
      </section>

      <section className={s.sell}>
        <div><h2>Selling? Start with an honest number.</h2><p>Leila Abrahams visits for an hour and leaves you a written valuation with the reasons behind it. It costs nothing, and you don’t have to sell with us.</p><Link className="button primary" to="/contact?topic=Selling">Ask for a valuation</Link></div>
        <Portrait id="leila-abrahams" name="Leila Abrahams" sizes="(max-width: 767px) 60vw, 26rem" />
      </section>
    </>
  )
}
