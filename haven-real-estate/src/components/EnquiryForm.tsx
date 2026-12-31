import { useRef, useState, type FormEvent } from 'react'
import { getAgent } from '../data/agents'
import { regions, type Enquiry, type Home, type Region, type Topic } from '../data/types'
import { addDays, isSunday, sayDay, today } from '../lib/dates'
import { focusError, isEmail, isPhone } from '../lib/validate'
import { useHaven } from '../store/haven'
import Field from './Field'
import s from './EnquiryForm.module.css'

interface Props { topics: { topic: Topic; label: string }[]; first: Topic; agent: string | ((t: Topic, region: Region) => string); home?: Home }

export default function EnquiryForm({ topics, first, agent, home }: Props) {
  const add = useHaven((st) => st.addEnquiry)
  const [topic, setTopic] = useState(first)
  const [v, setV] = useState({ name: '', email: '', phone: '', message: '', day: '', part: 'Morning', region: regions[0] as Region })
  const [tried, setTried] = useState(false)
  const [sent, setSent] = useState<Enquiry | null>(null)
  const form = useRef<HTMLFormElement>(null)
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value })
  const visit = topic === 'Viewing' && !!home
  const [min, max] = [addDays(today(), 1), addDays(today(), 60)]
  const errors: Partial<Record<keyof typeof v, string>> = {}
  if (!v.name.trim()) errors.name = 'Enter your name.'
  if (!isEmail(v.email)) errors.email = 'Enter an email address, such as name@mail.com.'
  if (v.phone.trim() ? !isPhone(v.phone) : visit) errors.phone = visit && !v.phone.trim() ? 'Enter a number, in case plans change on the day.' : 'Enter a phone number with 9 to 15 digits.'
  if (visit) {
    if (!v.day) errors.day = 'Choose a day.'
    else if (v.day < min || v.day > max) errors.day = 'Choose a day from tomorrow to two months ahead.'
    else if (isSunday(v.day)) errors.day = 'We don’t show homes on Sundays.'
  } else if (v.message.trim().length < 10) errors.message = 'Write a sentence or two, so we can answer properly.'
  const e = tried ? errors : {}
  const to = typeof agent === 'string' ? agent : agent(topic, v.region)
  const name = getAgent(to)?.name ?? 'The office'

  const submit = (ev: FormEvent) => {
    ev.preventDefault()
    setTried(true)
    if (Object.keys(errors).length) return focusError(form.current)
    setSent(add({ topic, name: v.name.trim(), email: v.email.trim(), phone: v.phone.trim(), message: v.message.trim(), agent: to, ...(home && { home: { id: home.id, name: home.name } }), ...(visit && { day: v.day, part: v.part }), ...(topic === 'Selling' && { region: v.region }) }))
  }
  if (sent) {
    return (
      <div className={s.done} role="status" tabIndex={-1} ref={(el) => el?.focus()}>
        <h3>{sent.day ? `You asked to see ${home?.name}` : 'Your message is ready'}</h3>
        <p>{sent.day ? `${sayDay(sent.day)}, in the ${sent.part!.toLowerCase()}. ${name} would confirm the time.` : `${name} would answer at ${sent.email}.`}</p>
        <p>This is a demo, so nothing was sent. The request is saved in this browser, and you can see it in the office.</p>
        <button className="button" onClick={() => { setSent(null); setTried(false); setV({ ...v, message: '', day: '' }) }}>Write another</button>
      </div>
    )
  }
  return (
    <form ref={form} className={s.form} onSubmit={submit} noValidate>
      {topics.length > 1 && <fieldset className={s.topics}><legend className="sr">What is it about?</legend>{topics.map((t) => <label key={t.topic}><input type="radio" name="topic" checked={topic === t.topic} onChange={() => { setTopic(t.topic); setTried(false) }} /><span>{t.label}</span></label>)}</fieldset>}
      {visit && <><Field label="Day" error={e.day}><input type="date" min={min} max={max} value={v.day} onChange={set('day')} /></Field><Field label="Time"><select value={v.part} onChange={set('part')}><option>Morning</option><option>Afternoon</option></select></Field></>}
      {topic === 'Selling' && <Field className={s.wide} label="Where is your home?"><select value={v.region} onChange={set('region')}>{regions.map((r) => <option key={r}>{r}</option>)}</select></Field>}
      <Field className={s.wide} label="Name" error={e.name}><input autoComplete="name" maxLength={80} value={v.name} onChange={set('name')} /></Field>
      <Field label="Email" error={e.email}><input type="email" autoComplete="email" maxLength={100} value={v.email} onChange={set('email')} /></Field>
      <Field label={visit ? 'Phone' : 'Phone, if you like'} error={e.phone}><input type="tel" autoComplete="tel" maxLength={24} value={v.phone} onChange={set('phone')} /></Field>
      <Field className={s.wide} label={visit ? 'Anything we should know?' : 'Message'} error={e.message}><textarea maxLength={1000} value={v.message} onChange={set('message')} /></Field>
      <div className={s.wide}><button className="button primary">{visit ? 'Ask for this viewing' : 'Send message'}</button><p className={s.note}>Goes to {name}. This is a demo: nothing leaves your browser.</p></div>
    </form>
  )
}
