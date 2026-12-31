import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import EnquiryForm from '../components/EnquiryForm'
import Gallery from '../components/Gallery'
import HomeCard from '../components/HomeCard'
import HomeMap from '../components/HomeMap'
import { Portrait } from '../components/Photo'
import SaveButton from '../components/SaveButton'
import { getAgent } from '../data/agents'
import type { Home } from '../data/types'
import { sayListed } from '../lib/dates'
import { homesPath } from '../lib/filters'
import { num, plural, rand, repayment } from '../lib/format'
import { usePageMeta } from '../lib/usePageMeta'
import { useHomes } from '../store/haven'
import NotFound from './NotFound'
import s from './HomeDetails.module.css'

export default function HomeDetails() {
  const { id } = useParams()
  const homes = useHomes()
  const home = homes.find((h) => h.id === id)
  return home ? <Details key={home.id} home={home} homes={homes} /> : <NotFound title="This home isn’t listed any more" />
}

function Costs({ price }: { price: number }) {
  const [deposit, setDeposit] = useState(10)
  const [years, setYears] = useState(20)
  const [rate, setRate] = useState(10.5)
  const loan = price * (1 - deposit / 100)
  return (
    <section>
      <h2>What it could cost a month</h2>
      <div className={s.costs}>
        <div>
          <label>Deposit <span>{deposit}%, {rand((price * deposit) / 100)}</span><input type="range" min={0} max={60} step={5} value={deposit} onChange={(e) => setDeposit(Number(e.target.value))} /></label>
          <label>Interest rate <span>{rate}% a year</span><input type="range" min={7} max={15} step={0.25} value={rate} onChange={(e) => setRate(Number(e.target.value))} /></label>
          <label>Paid back over <span>{years} years</span><input type="range" min={5} max={30} step={5} value={years} onChange={(e) => setYears(Number(e.target.value))} /></label>
        </div>
        <p role="status"><strong>{rand(repayment(loan, rate, years))}</strong>a month on a loan of {rand(loan)}. An estimate only: it leaves out transfer duty, legal fees, rates and levies.</p>
      </div>
    </section>
  )
}

function Details({ home: h, homes }: { home: Home; homes: Home[] }) {
  usePageMeta(`${h.name}, ${h.suburb}`, h.summary)
  const agent = getAgent(h.agent)
  const similar = useMemo(() => homes.filter((x) => x.id !== h.id && x.status === 'For sale').map((x) => ({ x, far: Math.abs(Math.log(x.price / h.price)) + (x.region === h.region ? 0 : 0.6) + (x.type === h.type ? 0 : 0.3) })).sort((a, b) => a.far - b.far).slice(0, 3).map((o) => o.x), [homes, h])
  const pin = useMemo(() => [h], [h])
  const sold = h.status === 'Sold'
  const table: [string, string][] = [['Bedrooms', num(h.beds)], ['Bathrooms', num(h.baths)], ['Floor area', `${num(h.floor)} m²`], ['Land', h.land ? `${num(h.land)} m²` : 'Shared'], ['Parking', h.parking ? plural(h.parking, 'space') : 'On the street'], ['Built', String(h.year)], ['Price a square metre', rand(h.price / h.floor)]]
  return (
    <>
      <Gallery photos={h.photos} />
      <div className={s.board}>
        <div><h1>{h.name}</h1><p>{h.type} in {h.suburb}, <Link to={homesPath({ region: h.region })}>{h.region}</Link></p></div>
        <div className={s.price}><p>{rand(h.price)}</p><span>{h.status === 'For sale' ? sayListed(h.listed) : h.status}</span></div>
        <div className={s.act}><SaveButton id={h.id} name={h.name} label /><a className="button primary" href="#ask" onClick={(e) => { e.preventDefault(); document.getElementById('ask')?.scrollIntoView({ behavior: 'smooth' }) }}>{sold ? 'Ask about similar homes' : 'See it in person'}</a></div>
      </div>
      <div className={s.body}>
        <div className={s.main}>
          <section><p className={s.summary}>{h.summary}</p>{h.text.split('\n\n').map((t) => <p key={t}>{t}</p>)}</section>
          <section><h2>The facts</h2><dl className={s.facts}>{table.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>{h.features.length > 0 && <ul className={s.features} aria-label="Features">{h.features.map((f) => <li key={f}>{f}</li>)}</ul>}</section>
          <section><h2>Where it is</h2><div className={s.map}><HomeMap homes={pin} label={`Map with ${h.name}`} /></div><p className="soft">The pin shows the neighbourhood. We give the exact address when a viewing is confirmed.</p></section>
          {!sold && <Costs price={h.price} />}
        </div>
        <aside id="ask" className={s.ask}>
          <h2>{sold ? 'This home is sold' : h.status === 'Under offer' ? 'Under offer, but still open to viewings' : 'See it or ask about it'}</h2>
          {agent && <Link className={s.agent} to={`/agents/${agent.id}`}><Portrait id={agent.id} name="" sizes="5rem" /><span><strong>{agent.name}</strong>{agent.phone}</span></Link>}
          <EnquiryForm topics={sold ? [{ topic: 'Question', label: 'Question' }] : [{ topic: 'Viewing', label: 'Visit' }, { topic: 'Question', label: 'Question' }]} first={sold ? 'Question' : 'Viewing'} agent={h.agent} home={h} />
        </aside>
      </div>
      {similar.length > 0 && <section className={`wrap ${s.similar}`}><h2>Close in price and place</h2><div>{similar.map((x) => <HomeCard key={x.id} home={x} sizes="(max-width: 767px) 100vw, 33vw" />)}</div></section>}
    </>
  )
}
