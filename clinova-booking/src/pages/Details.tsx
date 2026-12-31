import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import BookingFor from '../components/BookingFor'
import { getDoctor, type Doctor } from '../data/doctors'
import { emptyForm, fieldOrder, toPatient, validate, type PatientErrors, type PatientForm } from '../lib/patient'
import { isFree, nextFree } from '../lib/schedule'
import { capital, isDay, sayDay } from '../lib/time'
import { usePageMeta } from '../lib/usePageMeta'
import { createBooking, useBookings } from '../store/bookings'
import NotFound from './NotFound'
import s from './Book.module.css'

function Form({ doctor }: { doctor: Doctor }) {
  usePageMeta(`Your details, ${doctor.name}`)
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { taken, now } = useBookings()
  const [form, setForm] = useState<PatientForm>(emptyForm)
  const [errors, setErrors] = useState<PatientErrors>({})
  const [tried, setTried] = useState(false)
  const [failed, setFailed] = useState(false)
  const ref = useRef<HTMLFormElement>(null)
  const notice = useRef<HTMLDivElement>(null)
  const day = params.get('day') ?? ''
  const time = params.get('time') ?? ''
  const free = isDay(day) && isFree(doctor, day, time, taken, now)

  const change = (next: PatientForm) => { setForm(next); if (tried) setErrors(validate(next, doctor, free ? day : now.day, now.day)) }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (!free) return notice.current?.focus()
    const found = validate(form, doctor, day, now.day)
    setErrors(found)
    const first = fieldOrder.find((k) => found[k])
    if (first) return ref.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus()
    const result = createBooking({ doctor: doctor.slug, day, time }, toPatient(form))
    if (result.ok) navigate(`/appointments/${result.id}`, { replace: true })
    else if (result.reason === 'failed') setFailed(true)
  }

  const text = (name: 'name' | 'birth' | 'phone' | 'email' | 'reason', label: string, input: (p: object) => ReactNode, full = false, hint?: string) => (
    <div className={`field ${full ? s.full : ''}`}>
      <label htmlFor={name}>{label}</label>
      {hint && <p className={s.hint} id={`${name}-hint`}>{hint}</p>}
      {input({ id: name, name, value: form[name], 'aria-invalid': !!errors[name], 'aria-describedby': [hint && `${name}-hint`, errors[name] && `${name}-error`].filter(Boolean).join(' ') || undefined, onChange: (e: { target: { value: string } }) => change({ ...form, [name]: e.target.value }) })}
      {errors[name] && <p className="problem" id={`${name}-error`}>{errors[name]}</p>}
    </div>
  )
  const child = doctor.specialty === 'children'

  return (
    <div className="page">
      <p className="soft">Step 2 of 2</p>
      <h1 className="t-l">{child ? 'Your child’s details' : 'Your details'}</h1>
      <div className={`${s.columns} ${s.details}`}>
        <form ref={ref} className={s.form} onSubmit={submit} noValidate>
          {!free && (
            <div ref={notice} className="notice" role="alert" tabIndex={-1}>
              <strong>{time ? `${time} is no longer free.` : 'No time chosen.'}</strong> {form.name ? 'What you typed is still here.' : ''} Pick another time to carry on:
              <div className={s.other}>
                {nextFree(doctor, taken, now, 3).map((x) => <Link key={x.day + x.time} replace to={`/book/${doctor.slug}/details?day=${x.day}&time=${x.time}`}>{capital(sayDay(x.day, now.day).replace('on ', ''))}, {x.time}</Link>)}
                <Link to={`/book/${doctor.slug}`}>All times</Link>
              </div>
            </div>
          )}
          <p className="notice"><strong>Demo form.</strong> Use made-up details. Nothing is sent to a clinic, and what you type is saved in this browser without protection.</p>
          {text('name', child ? 'Child’s full name' : 'Full name', (p) => <input autoComplete={child ? 'off' : 'name'} {...p} />)}
          {text('birth', 'Date of birth', (p) => <input type="date" min="1900-01-01" max={now.day} autoComplete={child ? 'off' : 'bday'} {...p} />)}
          {text('phone', child ? 'Parent’s phone' : 'Phone', (p) => <input type="tel" autoComplete="tel" {...p} />)}
          {text('email', child ? 'Parent’s email' : 'Email', (p) => <input type="email" autoComplete="email" {...p} />)}
          <fieldset className={s.full} aria-describedby={errors.firstVisit ? 'firstVisit-error' : undefined}>
            <legend>Is this a first visit to Clinova?</legend>
            <div className={s.choices}>{(['yes', 'no'] as const).map((v) => <label key={v}><input type="radio" name="firstVisit" value={v} checked={form.firstVisit === v} onChange={() => change({ ...form, firstVisit: v })} />{v === 'yes' ? 'Yes' : 'No'}</label>)}</div>
            {errors.firstVisit && <p className="problem" id="firstVisit-error">{errors.firstVisit}</p>}
          </fieldset>
          {text('reason', 'Reason for the visit', (p) => <textarea rows={3} maxLength={200} {...p} />, true, 'A few words are enough, such as “sore knee”.')}
          <div className={s.full}>
            <label className={s.agree}><input type="checkbox" name="agree" checked={form.agree} aria-invalid={!!errors.agree} aria-describedby={errors.agree ? 'agree-error' : undefined} onChange={(e) => change({ ...form, agree: e.target.checked })} />I understand this is a demo and I have not entered real health information.</label>
            {errors.agree && <p className="problem" id="agree-error">{errors.agree}</p>}
          </div>
          {failed && <p className="problem" role="alert">This browser blocked saving the booking. Allow site data, then try again.</p>}
          <div className={s.full}><button className="button">{free ? `Book ${time}` : 'Book'}</button></div>
        </form>
        <BookingFor doctor={doctor} day={free ? day : null} time={free ? time : null}><Link className="link" to={`/book/${doctor.slug}${free ? `?day=${day}&time=${time}` : ''}`}>Change time</Link></BookingFor>
      </div>
    </div>
  )
}

export default function Details() {
  const doctor = getDoctor(useParams().slug)
  return doctor ? <Form key={doctor.slug} doctor={doctor} /> : <NotFound />
}
