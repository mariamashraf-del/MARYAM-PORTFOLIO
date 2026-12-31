import { useParams } from 'react-router'
import EnquiryForm from '../components/EnquiryForm'
import HomeCard from '../components/HomeCard'
import { Portrait } from '../components/Photo'
import { getAgent } from '../data/agents'
import { usePageMeta } from '../lib/usePageMeta'
import { useHomes } from '../store/haven'
import NotFound from './NotFound'
import s from './Agents.module.css'

export default function AgentPage() {
  const agent = getAgent(useParams().id ?? '')
  const homes = useHomes().filter((h) => h.agent === agent?.id).sort((a, b) => Number(a.status === 'Sold') - Number(b.status === 'Sold') || b.listed.localeCompare(a.listed))
  usePageMeta(agent ? agent.name : 'Agent not found', agent?.about)
  if (!agent) return <NotFound title="We don’t have an agent by that name" />
  const first = agent.name.split(' ')[0]
  return (
    <div className="page">
      <div className={s.profile}>
        <Portrait id={agent.id} name={agent.name} sizes="(max-width: 767px) 100vw, 24rem" />
        <div className={s.about}>
          <h1>{agent.name}</h1><p>{agent.about}</p>
          <dl><dt>Works on</dt><dd>{agent.role}</dd><dt>Area</dt><dd>{agent.regions.join(', ')}</dd><dt>Speaks</dt><dd>{agent.languages.join(', ')}</dd><dt>Selling homes since</dt><dd>{agent.since}</dd><dt>Phone</dt><dd>{agent.phone}</dd><dt>Email</dt><dd>{agent.email}</dd></dl>
        </div>
      </div>
      {homes.length > 0 && <section className={s.homes}><h2>Homes with {first}</h2><div>{homes.map((h) => <HomeCard key={h.id} home={h} sizes="(max-width: 767px) 100vw, 25vw" />)}</div></section>}
      <section className={s.write}><h2>Write to {first}</h2><EnquiryForm topics={[{ topic: 'Buying', label: 'I’m buying' }, { topic: 'Selling', label: 'I’m selling' }]} first={homes.length ? 'Buying' : 'Selling'} agent={agent.id} /></section>
    </div>
  )
}
