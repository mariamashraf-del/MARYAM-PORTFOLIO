import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import DishDialog from '../components/DishDialog'
import DishList from '../components/DishList'
import Picture from '../components/Picture'
import { gallery } from '../data/gallery'
import { dishes, getDish } from '../data/menu'
import { photo } from '../data/photo'
import { restaurant } from '../data/restaurant'
import { addDays, DAYS_AHEAD, isClosed, isoDate, MAX_GUESTS } from '../lib/booking'
import { usePageMeta } from '../lib/usePageMeta'
import s from './Home.module.css'

function QuickReserve() {
  const navigate = useNavigate()
  const today = isoDate(new Date())
  const [date, setDate] = useState(isClosed(today) ? addDays(today, 1) : today)
  const [guests, setGuests] = useState('2')

  const submit = (e: FormEvent) => {
    e.preventDefault()
    navigate(`/reserve?${new URLSearchParams({ date, guests })}`)
  }

  return (
    <form className={s.quick} onSubmit={submit}>
      <label>
        Guests
        <select value={guests} onChange={(e) => setGuests(e.target.value)}>
          {Array.from({ length: MAX_GUESTS }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
        </select>
      </label>
      <label>
        Day
        <input type="date" required min={today} max={addDays(today, DAYS_AHEAD)} value={date} onChange={(e) => setDate(e.target.value)} />
      </label>
      <button className="button">See free tables</button>
    </form>
  )
}

const signatures = dishes.filter((d) => d.signature)
const strip = [0, 1, 6, 4, 8, 10].map((i) => gallery[i])

export default function Home() {
  usePageMeta('NOIR', 'NOIR is a grill and dining room in a 1947 cinema in Downtown Cairo. See the menu and reserve a table.')
  const [active, setActive] = useState(signatures[0])
  const [open, setOpen] = useState<string | null>(null)
  const dish = getDish(open)

  return (
    <>
      <section className={s.hero}>
        <div className={s.heroPhoto}>
          <Picture className="blinds slow" photo={photo('salmon', 'Roast salmon over greens on a black plate in the dark')} sizes="(max-width: 799px) 160vw, 85vw" priority />
        </div>
        <h1>Dinner starts when the lights go down</h1>
        <div className={s.heroFoot}>
          <p>A grill and dining room inside a 1947 cinema in Downtown Cairo.</p>
          <QuickReserve />
        </div>
      </section>

      <section className={s.signatures} aria-labelledby="signatures">
        <div>
          <h2 id="signatures" className="display-l">What people come back for</h2>
          <DishList dishes={signatures} active={active} onActive={setActive} onOpen={setOpen} />
          <Link className="text-link" to="/menu">See the full menu</Link>
        </div>
        <Picture key={active.slug} className={`${s.dishPhoto} blinds`} photo={active.photo} sizes="42vw" />
      </section>

      <section className={s.story}>
        <Picture photo={photo('room', 'Dining room with glowing pleated lamps, dark blue ceiling and marble floor', '50% 70%')} sizes="(max-width: 799px) 100vw, 50vw" />
        <div>
          <h2 className="display-l">The last film was in 1998. We kept the lamps.</h2>
          <p>
            The Rialto showed double bills for fifty-one years. Today the kitchen stands where the screen used to be, so
            every seat in the house still faces the show.
          </p>
          <Link className="text-link" to="/about">Read about the building</Link>
        </div>
      </section>

      <section className={s.strip} aria-labelledby="strip-title">
        <div className={s.stripHead}>
          <h2 id="strip-title" className="display-m">An evening in six frames</h2>
          <Link className="text-link" to="/gallery">Open the gallery</Link>
        </div>
        <div className={s.film} tabIndex={0} role="group" aria-label="Photos, scroll sideways">
          {strip.map((g) => <figure key={g.caption}><Picture photo={g.photo} sizes="(max-width: 799px) 75vw, 34vw" /><figcaption>{g.caption}</figcaption></figure>)}
        </div>
      </section>

      <section className={s.visit}>
        <h2 className="display-l">We open at six, and at one on weekends</h2>
        <div>
          <p>{restaurant.street}, {restaurant.city}</p>
          <dl>{restaurant.hours.map((h) => <div key={h.days}><dt>{h.days}</dt><dd>{h.time}</dd></div>)}</dl>
          <p className={s.actions}><Link className="button" to="/reserve">Reserve a table</Link><Link className="button quiet" to="/visit">How to find us</Link></p>
        </div>
      </section>
      {dish && <DishDialog dish={dish} onOpen={setOpen} onClose={() => setOpen(null)} />}
    </>
  )
}
