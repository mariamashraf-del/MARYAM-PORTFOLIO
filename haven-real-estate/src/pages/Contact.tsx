import { useSearchParams } from 'react-router'
import EnquiryForm from '../components/EnquiryForm'
import HomeMap from '../components/HomeMap'
import { agents, office, sellingAgent } from '../data/agents'
import type { Home, Region, Topic } from '../data/types'
import { usePageMeta } from '../lib/usePageMeta'
import s from './Contact.module.css'

const topics: { topic: Topic; label: string }[] = [{ topic: 'Buying', label: 'Buying' }, { topic: 'Selling', label: 'Selling' }, { topic: 'Question', label: 'Something else' }]
const agentFor = (t: Topic, _: Region) => (t === 'Selling' ? sellingAgent : agents[0].id)
const pin = [{ id: 'office', name: 'Haven office', suburb: 'City Bowl', lat: -33.917, lon: 18.424, price: 0 } as Home]

export default function Contact() {
  usePageMeta('Contact', 'Write to Haven about buying or selling, or visit the office.')
  const [params] = useSearchParams()
  const first = topics.find((t) => t.topic === params.get('topic'))?.topic ?? 'Buying'
  return (
    <div className={s.page}>
      <div className={s.form}><h1>Tell us what you need</h1><p>Someone who works in your area answers, usually the same day.</p><EnquiryForm key={first} topics={topics} first={first} agent={agentFor} /></div>
      <aside>
        <div className={s.map}><HomeMap homes={pin} close={90} label="Map with the Haven office" /></div>
        <dl><dt>Visit</dt><dd>{office.street}, {office.city}</dd><dt>Open</dt><dd>{office.hours}</dd><dt>Phone</dt><dd>{office.phone}</dd><dt>Email</dt><dd>{office.email}</dd></dl>
        <p className="soft">Haven is invented, so the address, number and email don’t work.</p>
      </aside>
    </div>
  )
}
