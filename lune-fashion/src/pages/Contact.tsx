import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { getPiece, pieces } from '../data/pieces'
import { studio } from '../data/studio'
import { isoDate, saveEnquiry, topics, validateEnquiry, type Enquiry, type EnquiryErrors, type Topic } from '../lib/enquiry'
import { usePageMeta } from '../lib/usePageMeta'
import s from './Contact.module.css'

function Field({ id, label, error, children }: { id: string; label: string; error?: string; children: ReactNode }) {
  return (
    <div className={s.field}>
      <label htmlFor={id}>{label}</label>
      {children}
      {error && <p id={`${id}-error`} className={s.error}>{error}</p>}
    </div>
  )
}

function initialValues(params: URLSearchParams): Enquiry {
  const topic = params.get('topic') ?? ''
  const piece = getPiece(params.get('piece'))
  const size = params.get('size') ?? ''
  return {
    name: '', email: '', date: '',
    topic: topic in topics ? (topic as Topic) : 'piece',
    piece: piece?.slug ?? '',
    size: piece?.sizes.includes(size) ? size : '',
    message: piece ? `Is the ${piece.name} available${size ? ` in size ${size}` : ''}?` : '',
  }
}

function EnquiryForm({ params }: { params: URLSearchParams }) {
  const [values, setValues] = useState(() => initialValues(params))
  const [errors, setErrors] = useState<EnquiryErrors>({})
  const [tried, setTried] = useState(false)
  const [sent, setSent] = useState<Enquiry | null>(null)
  const form = useRef<HTMLFormElement>(null)
  const done = useRef<HTMLHeadingElement>(null)

  useEffect(() => { if (sent) done.current?.focus() }, [sent])

  const change = (patch: Partial<Enquiry>) => {
    const next = { ...values, ...patch }
    setValues(next)
    if (tried) setErrors(validateEnquiry(next))
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const found = validateEnquiry(values)
    setErrors(found)
    setTried(true)
    const first = Object.keys(found)[0]
    if (first) return form.current?.querySelector<HTMLElement>(`#${first}`)?.focus()
    saveEnquiry(values)
    setSent(values)
  }

  const reset = () => {
    setValues(initialValues(new URLSearchParams()))
    setErrors({})
    setTried(false)
    setSent(null)
  }

  if (sent) {
    const when = sent.date && new Date(`${sent.date}T12:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
    return (
      <div className={s.sent}>
        <h2 ref={done} tabIndex={-1} className="title-l">Thank you, {sent.name.trim()}</h2>
        <p>
          {sent.topic === 'appointment'
            ? `You asked to visit on ${when}. The atelier would confirm a time by email at ${sent.email.trim()}.`
            : `The atelier would reply to ${sent.email.trim()} within two working days.`}
        </p>
        <p className="muted">This is a concept site, so your message was saved in this browser only and was not sent to anyone.</p>
        <button className="button" onClick={reset}>Write another message</button>
      </div>
    )
  }

  const props = (id: keyof Enquiry) => ({
    id,
    value: values[id],
    'aria-invalid': !!errors[id],
    'aria-describedby': errors[id] ? `${id}-error` : undefined,
    onChange: (e: { target: { value: string } }) => change({ [id]: e.target.value }),
  })
  const piece = getPiece(values.piece)
  const tomorrow = new Date()
  tomorrow.setDate(tomorrow.getDate() + 1)

  return (
    <form ref={form} className={s.form} onSubmit={submit} noValidate>
      <Field id="name" label="Name" error={errors.name}><input autoComplete="name" {...props('name')} /></Field>
      <Field id="email" label="Email" error={errors.email}><input type="email" autoComplete="email" {...props('email')} /></Field>
      <Field id="topic" label="What is it about?">
        <select {...props('topic')} onChange={(e) => change({ topic: e.target.value as Topic, piece: '', size: '', date: '' })}>
          {Object.entries(topics).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </Field>
      {values.topic === 'piece' && (
        <div className={s.pair}>
          <Field id="piece" label="Piece" error={errors.piece}>
            <select {...props('piece')} onChange={(e) => change({ piece: e.target.value, size: '' })}>
              <option value="">Choose a piece</option>
              {pieces.map((p) => <option key={p.slug} value={p.slug}>{p.name}</option>)}
            </select>
          </Field>
          <Field id="size" label="Size (optional)">
            <select {...props('size')} disabled={!piece}>
              <option value="">Not sure</option>
              {piece?.sizes.map((size) => <option key={size}>{size}</option>)}
            </select>
          </Field>
        </div>
      )}
      {values.topic === 'appointment' && (
        <Field id="date" label="Preferred day" error={errors.date}><input type="date" min={isoDate(tomorrow)} {...props('date')} /></Field>
      )}
      <Field id="message" label="Message" error={errors.message}><textarea rows={5} {...props('message')} /></Field>
      <button className="button" type="submit">Send message</button>
      <p className="muted">Concept site: messages are saved in your browser and are not sent.</p>
    </form>
  )
}

export default function Contact() {
  usePageMeta('Contact', 'Write to the LUNE atelier or book an appointment in Lisbon.')
  const [params] = useSearchParams()
  return (
    <div className={s.page}>
      <div className={s.info}>
        <h1 className="title-xl">Write to us</h1>
        <address>
          {studio.address.map((line) => <span key={line}>{line}</span>)}
          <a href={`mailto:${studio.email}`}>{studio.email}</a>
          <a href={`tel:${studio.phone.replaceAll(' ', '')}`}>{studio.phone}</a>
        </address>
        <dl>{studio.hours.map(([day, time]) => <div key={day}><dt>{day}</dt><dd>{time}</dd></div>)}</dl>
      </div>
      <EnquiryForm key={params.toString()} params={params} />
    </div>
  )
}
