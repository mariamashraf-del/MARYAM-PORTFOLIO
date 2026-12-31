import { Link } from 'react-router'
import Photo from '../components/Photo'
import { aed, clinic } from '../data/clinic'
import { doctors, specialties } from '../data/doctors'
import { usePageMeta } from '../lib/usePageMeta'
import s from './Visit.module.css'

const questions = [
  ['What should I bring?', 'Photo ID, your insurance card if you have one, and a list of any medicine you take. For children, bring the vaccine record.'],
  ['How early should I arrive?', 'Ten minutes before a first visit, five minutes after that. Appointments start on time.'],
  ['Can I change my appointment?', 'Cancel it from My appointments and book another time, or ask the front desk to move it for you.'],
  ['Can someone come in with me?', 'Yes. You can also ask for a nurse to be in the room.'],
  ['Is this a real clinic?', 'No. Clinova is a concept project by MARYAM. The doctors, phone number and address are invented, and nothing here is medical advice.'],
]

export default function Visit() {
  usePageMeta('Your visit', 'Opening hours, fees, what to bring and how to find Clinova.')
  return (
    <>
      <div className={s.top}>
        <div>
          <h1 className="t-xl">Your visit</h1>
          <address>{clinic.address.map((l) => <span key={l}>{l}</span>)}</address>
          <dl>{clinic.hours.map(([d, h]) => <div key={d}><dt>{d}</dt><dd>{h}</dd></div>)}</dl>
          <p>{clinic.phone}<br />{clinic.email}</p>
        </div>
        <Photo name="checkup" height={1067} alt="A nurse taking an older patient’s blood pressure" sizes="(max-width: 899px) 100vw, 55vw" />
      </div>
      <div className={s.body}>
        <section aria-labelledby="fees">
          <h2 id="fees" className="t-l">Fees</h2>
          <ul>{specialties.map((x) => { const fees = doctors.filter((d) => d.specialty === x.slug).map((d) => d.fee).sort((a, b) => a - b); return <li key={x.slug}><Link to={`/doctors?specialty=${x.slug}`}>{x.name}</Link><span>{fees.length > 1 ? `${aed(fees[0])} to ${fees.at(-1)}` : aed(fees[0])}</span></li> })}</ul>
          <p className="soft">Per appointment, paid at the clinic. Tests are priced separately.</p>
        </section>
        <section aria-labelledby="questions">
          <h2 id="questions" className="t-l">Good to know</h2>
          {questions.map(([q, a], i) => <details key={q} open={i === 0}><summary>{q}</summary><p>{a}</p></details>)}
        </section>
      </div>
    </>
  )
}
