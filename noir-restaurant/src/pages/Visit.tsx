import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import StreetMap from '../components/StreetMap'
import { phoneLink, restaurant } from '../data/restaurant'
import { usePageMeta } from '../lib/usePageMeta'
import s from './Visit.module.css'

const empty = { name: '', email: '', message: '' }
type Values = typeof empty

function validate(v: Values) {
  const errors: Partial<Values> = {}
  if (v.name.trim().length < 2) errors.name = 'Enter your name.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.email.trim())) errors.email = 'Enter an email address like name@example.com.'
  if (v.message.trim().length < 10) errors.message = 'Tell us a little more, at least 10 characters.'
  return errors
}

function MessageForm() {
  const [values, setValues] = useState(empty)
  const [errors, setErrors] = useState<Partial<Values>>({})
  const [tried, setTried] = useState(false)
  const [sent, setSent] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  const done = useRef<HTMLParagraphElement>(null)
  useEffect(() => { if (sent) done.current?.focus() }, [sent])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const found = validate(values)
    setTried(true)
    setErrors(found)
    const first = Object.keys(found)[0]
    if (first) return form.current?.querySelector<HTMLElement>(`#${first}`)?.focus()
    // Demo: connect this to an email service or API to deliver the message.
    setSent(true)
  }

  if (sent) {
    return (
      <div className={s.form}>
        <p ref={done} tabIndex={-1} className="display-m">Thank you, {values.name.trim()}. On a live site, we would now reply to {values.email.trim()}.</p>
        <p className="dim">This is a demo, so your message was not sent.</p>
        <button className="button" onClick={() => { setValues(empty); setTried(false); setSent(false) }}>Write another message</button>
      </div>
    )
  }

  const props = (id: keyof Values) => ({
    id, value: values[id], 'aria-invalid': !!errors[id], 'aria-describedby': errors[id] ? `${id}-error` : undefined,
    onChange: (e: { target: { value: string } }) => {
      const next = { ...values, [id]: e.target.value }
      setValues(next)
      if (tried) setErrors(validate(next))
    },
  })
  const problem = (id: keyof Values) => errors[id] && <p className="problem" id={`${id}-error`}>{errors[id]}</p>
  return (
    <form ref={form} className={s.form} onSubmit={submit} noValidate>
      <div className="field"><label htmlFor="name">Name</label><input autoComplete="name" {...props('name')} />{problem('name')}</div>
      <div className="field"><label htmlFor="email">Email</label><input type="email" autoComplete="email" {...props('email')} />{problem('email')}</div>
      <div className="field"><label htmlFor="message">Message</label><textarea rows={5} {...props('message')} />{problem('message')}</div>
      <button className="button">Send message</button>
      <p className="dim">Demo form: messages are checked but not sent.</p>
    </form>
  )
}

export default function Visit() {
  usePageMeta('Visit', 'Address, opening hours, directions and contact details for NOIR in Downtown Cairo.')
  const { hash } = useLocation()
  const [copied, setCopied] = useState<'yes' | 'no' | null>(null)
  const groups = useRef<HTMLElement>(null)
  useEffect(() => { if (hash === '#groups') groups.current?.scrollIntoView() }, [hash])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`NOIR, ${restaurant.street}, ${restaurant.city}`)
      setCopied('yes')
    } catch {
      setCopied('no')
    }
  }

  return (
    <>
      <div className={s.top}>
        <div className={s.info}>
          <h1 className="display-xl">Visit</h1>
          <address>
            <p className="display-m">{restaurant.street}<br />{restaurant.city}</p>
            <button className="text-link" onClick={copy}>Copy address</button>
            <span role="status">{copied === 'yes' ? 'Copied' : copied === 'no' ? 'Copying is blocked here. Select the address instead.' : ''}</span>
            <p><a className="text-link" href={phoneLink}>{restaurant.phone}</a><br /><a className="text-link" href={`mailto:${restaurant.email}`}>{restaurant.email}</a></p>
          </address>
          <dl>{restaurant.hours.map((h) => <div key={h.days}><dt>{h.days}</dt><dd>{h.time}</dd></div>)}</dl>
          <Link className="button" to="/reserve">Reserve a table</Link>
        </div>
        <StreetMap />
      </div>
      <section className={s.arrive} aria-labelledby="arrive">
        <h2 id="arrive" className="display-l">Getting here</h2>
        <ul>
          <li><h3>By metro</h3><p>Leave by exit 3 and follow Lantern Street to Garden Street. It is a four-minute walk.</p></li>
          <li><h3>By car</h3><p>The car park on Garden Street is open until 01:00. We stamp your ticket for three free hours.</p></li>
          <li><h3>Step-free</h3><p>Use the side door on Garden Street. The stalls, bar and one toilet are on the same level.</p></li>
        </ul>
      </section>
      <section id="groups" ref={groups} className={s.groups}>
        <div>
          <h2 className="display-l">Bringing a crowd?</h2>
          <p>The circle upstairs seats up to forty for one long dinner, and the old projection room fits twelve. Tell us the date and what you are celebrating.</p>
        </div>
        <MessageForm />
      </section>
    </>
  )
}
