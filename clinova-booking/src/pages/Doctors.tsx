import { useSearchParams } from 'react-router'
import DoctorCard from '../components/DoctorCard'
import { allLanguages, doctors, getSpecialty, specialties } from '../data/doctors'
import { bySlot, freeTimes, nextFree } from '../lib/schedule'
import { addDays } from '../lib/time'
import { usePageMeta } from '../lib/usePageMeta'
import { useBookings } from '../store/bookings'
import s from './Doctors.module.css'

const windows = { today: ['Today', 1], three: ['In 3 days', 3], week: ['In 7 days', 7] } as const
type Window = keyof typeof windows

export default function Doctors() {
  usePageMeta('Doctors', 'Search Clinova’s doctors by name, specialty, symptom or language, and see who is free first.')
  const { taken, now } = useBookings()
  const [params, setParams] = useSearchParams()
  const search = params.get('q') ?? ''
  const specialty = getSpecialty(params.get('specialty'))
  const language = allLanguages.find((l) => l === params.get('language'))
  const free = (params.get('free') ?? '') in windows ? (params.get('free') as Window) : null
  const set = (key: string, value: string) => setParams((p) => { const n = new URLSearchParams(p); if (value) n.set(key, value); else n.delete(key); return n }, { replace: true })

  const words = search.toLowerCase().split(/\s+/).filter(Boolean)
  const found = doctors
    .filter((d) => {
      const sp = getSpecialty(d.specialty)!
      const text = [d.name, d.role, sp.name, sp.when, ...d.helps, ...d.languages].join(' ').toLowerCase()
      return words.every((w) => text.includes(w)) && (!specialty || d.specialty === specialty.slug) && (!language || d.languages.includes(language))
        && (!free || Array.from({ length: windows[free][1] }, (_, i) => freeTimes(d, addDays(now.day, i), taken, now).length).some(Boolean))
    })
    .map((doctor) => ({ doctor, next: nextFree(doctor, taken, now)[0] ?? { day: '9999', time: '' } }))
    .sort((a, b) => bySlot(a.next, b.next))

  return (
    <div className="page">
      <h1 className="t-xl">Doctors</h1>
      <div className={s.filters}>
        <div className="field"><label htmlFor="q">Name or problem</label><input id="q" type="search" placeholder="For example, back pain" value={search} onChange={(e) => set('q', e.target.value)} /></div>
        <div className="field"><label htmlFor="specialty">Specialty</label><select id="specialty" value={specialty?.slug ?? ''} onChange={(e) => set('specialty', e.target.value)}><option value="">All specialties</option>{specialties.map((x) => <option key={x.slug} value={x.slug}>{x.name}</option>)}</select></div>
        <div className="field"><label htmlFor="language">Language</label><select id="language" value={language ?? ''} onChange={(e) => set('language', e.target.value)}><option value="">Any language</option>{allLanguages.map((l) => <option key={l}>{l}</option>)}</select></div>
        <div className="field"><label htmlFor="free">Free</label><select id="free" value={free ?? ''} onChange={(e) => set('free', e.target.value)}><option value="">Any day</option>{Object.entries(windows).map(([k, [label]]) => <option key={k} value={k}>{label}</option>)}</select></div>
      </div>
      <p className={s.count}><span role="status">{found.length} {found.length === 1 ? 'doctor' : 'doctors'}, soonest first</span>{params.size > 0 && <button className="link" onClick={() => setParams({}, { replace: true })}>Clear filters</button>}</p>
      {found.length > 0 ? <ul className={s.list}>{found.map(({ doctor }) => <DoctorCard key={doctor.slug} doctor={doctor} />)}</ul>
        : <p>No doctor matches all of that. Try fewer filters, or start with general practice: they can refer you.</p>}
    </div>
  )
}
