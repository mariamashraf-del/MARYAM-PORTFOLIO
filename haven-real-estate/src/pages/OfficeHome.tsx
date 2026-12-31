import { Upload } from 'lucide-react'
import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import Field from '../components/Field'
import HomeMap from '../components/HomeMap'
import Photo from '../components/Photo'
import { agents } from '../data/agents'
import { library } from '../data/homes'
import { features, regions, statuses, types, type Home } from '../data/types'
import { today } from '../lib/dates'
import { rand } from '../lib/format'
import { shrink } from '../lib/shrink'
import { usePageMeta } from '../lib/usePageMeta'
import { focusError, whole } from '../lib/validate'
import { newId, useHaven, useHomes } from '../store/haven'
import NotFound from './NotFound'
import s from './Office.module.css'

export default function OfficeHome() {
  const { id } = useParams()
  const home = useHomes().find((h) => h.id === id)
  if (id && !home) return <NotFound title="This home isn’t listed any more" />
  return <HomeForm key={id ?? 'new'} home={home} />
}

const numbers = ['price', 'beds', 'baths', 'parking', 'floor', 'land', 'year'] as const
const limits: Record<(typeof numbers)[number], [number, number, string]> = {
  price: [100_000, 500_000_000, 'Enter a price from R100 000 to R500 000 000.'], beds: [0, 20, 'Enter 0 to 20.'], baths: [1, 20, 'Enter 1 to 20.'], parking: [0, 20, 'Enter 0 to 20.'],
  floor: [15, 5000, 'Enter 15 to 5 000.'], land: [0, 1_000_000, 'Enter a whole number, or 0.'], year: [1700, new Date().getFullYear() + 3, `Enter a year from 1700 to ${new Date().getFullYear() + 3}.`],
}

function HomeForm({ home }: { home?: Home }) {
  usePageMeta(home ? `Edit ${home.name}` : 'Add a home')
  const save = useHaven((st) => st.saveHome)
  const go = useNavigate()
  const form = useRef<HTMLFormElement>(null)
  const [v, setV] = useState({ name: home?.name ?? '', type: home?.type ?? types[0], suburb: home?.suburb ?? '', region: home?.region ?? regions[1], summary: home?.summary ?? '', text: home?.text ?? '', agent: home?.agent ?? agents[0].id, status: home?.status ?? statuses[0], ...(Object.fromEntries(numbers.map((k) => [k, home ? String(home[k]) : ''])) as Record<(typeof numbers)[number], string>) })
  const [has, setHas] = useState(home?.features ?? [])
  const [photos, setPhotos] = useState(home?.photos ?? [])
  const [spot, setSpot] = useState<{ lat: number; lon: number } | null>(home ? { lat: home.lat, lon: home.lon } : null)
  const [tried, setTried] = useState(false)
  const [picking, setPicking] = useState(false)
  const [problem, setProblem] = useState('')
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value })
  const errors: Record<string, string> = {}
  if (!v.name.trim()) errors.name = 'Give the home a name.'
  if (!v.suburb.trim()) errors.suburb = 'Enter a suburb.'
  if (v.summary.trim().length < 10) errors.summary = 'Write one sentence.'
  if (v.text.trim().length < 20) errors.text = 'Describe the home in a few sentences.'
  for (const k of numbers) { const n = whole(v[k]); if (n === null || n < limits[k][0] || n > limits[k][1]) errors[k] = limits[k][2] }
  if (!spot) errors.spot = 'Click the map to place the home.'
  if (!photos.length) errors.photos = 'Add at least one photo.'
  const e = tried ? errors : {}
  const pin = useMemo(() => (spot ? [{ id: 'pin', name: v.name, ...spot, price: 0 } as Home] : []), [spot, v.name])

  const upload = async (ev: ChangeEvent<HTMLInputElement>) => {
    const files = [...(ev.target.files ?? [])]
    ev.target.value = ''
    setProblem('')
    for (const file of files) {
      const src = await shrink(file)
      if (src) setPhotos((p) => [...p, { src, alt: `Photo of ${v.name.trim() || 'the home'}` }])
      else setProblem(`${file.name} isn’t a photo this browser can read.`)
    }
  }
  const submit = (ev: FormEvent) => {
    ev.preventDefault()
    setTried(true)
    setProblem('')
    if (Object.keys(errors).length) return focusError(form.current)
    const n = Object.fromEntries(numbers.map((k) => [k, whole(v[k])!])) as Record<(typeof numbers)[number], number>
    const done: Home = { ...v, ...n, ...spot!, id: home?.id ?? newId(), name: v.name.trim(), suburb: v.suburb.trim(), summary: v.summary.trim(), text: v.text.trim(), features: features.filter((f) => has.includes(f)), photos, listed: home?.listed ?? today() }
    if (save(done)) void go(`/homes/${done.id}`)
    else setProblem('This browser has no room left for more uploaded photos. Remove one, or choose from the library.')
  }
  const price = whole(v.price)
  const input = (k: (typeof numbers)[number], label: string, hint?: string) => <Field label={label} error={e[k]} hint={hint}><input inputMode="numeric" value={v[k]} onChange={set(k)} /></Field>

  return (
    <div className="page">
      <p><Link to="/office">Back to the office</Link></p>
      <h1>{home ? `Edit ${home.name}` : 'Add a home'}</h1>
      <form ref={form} className={s.form} onSubmit={submit} noValidate>
        <section>
          <h2>The home</h2>
          <Field className={s.half} label="Name" error={e.name}><input value={v.name} maxLength={50} onChange={set('name')} /></Field>
          <Field className={s.half} label="Type"><select value={v.type} onChange={set('type')}>{types.map((t) => <option key={t}>{t}</option>)}</select></Field>
          {input('price', 'Price in rand', price ? rand(price) : undefined)}{input('beds', 'Bedrooms')}{input('baths', 'Bathrooms')}{input('floor', 'Floor area, m²')}{input('land', 'Land, m²', '0 if it is shared')}{input('parking', 'Parking spaces')}{input('year', 'Year built')}
          <Field label="Status"><select value={v.status} onChange={set('status')}>{statuses.map((t) => <option key={t}>{t}</option>)}</select></Field>
          <Field label="Agent"><select value={v.agent} onChange={set('agent')}>{agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
          <fieldset className={s.full}><legend>Features</legend>{features.map((f) => <label key={f}><input type="checkbox" checked={has.includes(f)} onChange={() => setHas(has.includes(f) ? has.filter((x) => x !== f) : [...has, f])} />{f}</label>)}</fieldset>
        </section>
        <section>
          <h2>Words</h2>
          <Field className={s.full} label="One-sentence summary" error={e.summary}><input value={v.summary} maxLength={140} onChange={set('summary')} /></Field>
          <Field className={s.full} label="Description" error={e.text} hint="Leave an empty line between paragraphs."><textarea rows={7} value={v.text} maxLength={2000} onChange={set('text')} /></Field>
        </section>
        <section>
          <h2>Place</h2>
          <Field className={s.half} label="Suburb" error={e.suburb}><input value={v.suburb} maxLength={40} onChange={set('suburb')} /></Field>
          <Field className={s.half} label="Area"><select value={v.region} onChange={set('region')}>{regions.map((t) => <option key={t}>{t}</option>)}</select></Field>
          <div className={s.full}><p>Click the map to {spot ? 'move' : 'place'} the pin. Drag to look around.</p>{e.spot && <p className={s.error} role="alert">{e.spot}</p>}<div className={s.map}><HomeMap homes={pin} close={150} onPlace={setSpot} label="Choose where the home is" /></div></div>
        </section>
        <section>
          <h2>Photos</h2>
          <div className={s.full}>
            {e.photos && <p className={s.error} role="alert">{e.photos}</p>}
            {photos.length > 0 && <ul className={s.photos} aria-label="Photos of this home">{photos.map((p, i) => <li key={p.src}><Photo {...p} sizes="12rem" /><div>{i === 0 ? <span>Main photo</span> : <button type="button" onClick={() => setPhotos([p, ...photos.filter((x) => x !== p)])}>Make main</button>}<button type="button" onClick={() => setPhotos(photos.filter((x) => x !== p))}>Remove</button></div></li>)}</ul>}
          </div>
          <div className={`${s.full} ${s.add}`}><label className="button"><Upload size={18} aria-hidden="true" />Upload photos<input type="file" accept="image/*" multiple onChange={upload} /></label><button type="button" className="button" aria-expanded={picking} onClick={() => setPicking(!picking)}>Choose from the library</button></div>
          {picking && <div className={`${s.full} ${s.library}`} role="group" aria-label="Photo library">{library.map((p) => { const on = photos.some((x) => x.src === p.src); return <button key={p.src} type="button" aria-pressed={on} aria-label={p.alt} onClick={() => setPhotos(on ? photos.filter((x) => x.src !== p.src) : [...photos, p])}><Photo {...p} alt="" sizes="8rem" /></button> })}</div>}
        </section>
        <div className={s.end}><button className="button primary">{home ? 'Save changes' : 'Publish home'}</button><Link className="button" to="/office">Cancel</Link>{problem && <p className={s.error} role="alert">{problem}</p>}{tried && Object.keys(errors).length > 0 && <p className={s.error} role="status">{Object.keys(errors).length === 1 ? 'One thing' : `${Object.keys(errors).length} things`} to fix above.</p>}</div>
      </form>
    </div>
  )
}
