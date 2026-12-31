import { useState } from 'react'
import { Link } from 'react-router'
import { Portrait } from '../components/Photo'
import { agents } from '../data/agents'
import { regions, type Region } from '../data/types'
import { plural } from '../lib/format'
import { usePageMeta } from '../lib/usePageMeta'
import { useHomes } from '../store/haven'
import s from './Agents.module.css'

export default function Agents() {
  usePageMeta('Agents', 'Six agents, each working in the part of Cape Town they know best.')
  const homes = useHomes()
  const [region, setRegion] = useState<Region | ''>('')
  const list = agents.filter((a) => !region || a.regions.includes(region))
  return (
    <div className="page">
      <div className={s.head}><h1>Six people, four sides of the mountain</h1><select aria-label="Area" value={region} onChange={(e) => setRegion(e.target.value as Region)}><option value="">All areas</option>{regions.map((r) => <option key={r}>{r}</option>)}</select></div>
      <ul className={s.list}>
        {list.map((a) => {
          const n = homes.filter((h) => h.agent === a.id && h.status !== 'Sold').length
          return <li key={a.id}><Portrait id={a.id} name="" sizes="(max-width: 767px) 40vw, 18rem" /><div><h2><Link to={`/agents/${a.id}`}>{a.name}</Link></h2><p>{a.role}</p><p className="soft">{a.regions.join(' and ')}</p><p className="soft">Speaks {a.languages.join(', ')}</p><p className={s.count}>{n ? `${plural(n, 'home')} for sale` : 'Valuations and sales advice'}</p></div></li>
        })}
      </ul>
    </div>
  )
}
