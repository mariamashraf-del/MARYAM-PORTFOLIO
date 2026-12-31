import { Link } from 'react-router'
import Picture from '../components/Picture'
import { photo } from '../data/photo'
import { usePageMeta } from '../lib/usePageMeta'
import s from './About.module.css'

const reel = [
  { year: '1947', text: 'The Rialto opens with 420 seats, a marble foyer and pleated glass lamps made in Alexandria.' },
  { year: '1998', text: 'The last reel runs on a Thursday in March. The doors are locked with the lamps still hanging.' },
  { year: '2019', text: 'Chef Karim Sabry rents the empty hall for one summer of dinners. The summer sells out.' },
  { year: '2021', text: 'NOIR opens for good, with a fire kitchen built on the old stage.' },
]

export default function About() {
  usePageMeta('About', 'How a 1947 cinema in Downtown Cairo became NOIR, a dining room built around a fire kitchen.')
  return (
    <>
      <header className={s.head}>
        <Picture className="blinds slow" photo={photo('fire', 'Chef tossing a flaming pan in the kitchen', '30% 40%')} sizes="100vw" priority />
        <h1 className="display-xl">The show moved to the kitchen</h1>
      </header>
      <section className={s.intro}>
        <p className="display-m">
          NOIR is dark on purpose. When the room goes quiet and the light falls only on the plate, people taste more and
          look at their phones less.
        </p>
        <div>
          <p>We cook over charcoal and citrus wood on the stage of the old Rialto cinema. There is no wall between the fire and the tables, so you can watch your dinner being made from any seat.</p>
          <p>Fish comes from Alexandria and the Red Sea, vegetables from farms in Fayoum, and the bread from our own oven at four every afternoon. When something runs out, it comes off the menu for the night.</p>
          <p>Everything we pour is alcohol-free, and made with the same care as the food.</p>
        </div>
      </section>
      <section className={s.reel} aria-labelledby="reel">
        <h2 id="reel" className="display-l">Four reels</h2>
        <ol>{reel.map((r) => <li key={r.year}><h3>{r.year}</h3><p>{r.text}</p></li>)}</ol>
      </section>
      <section className={s.kitchen}>
        <Picture photo={photo('hands', 'Hands chopping green herbs on a white board')} sizes="(max-width: 799px) 100vw, 42vw" />
        <div>
          <h2 className="display-l">Twelve cooks, one fire</h2>
          <p>Karim trained in fish restaurants on the Alexandria corniche, and it shows: short ingredient lists, high heat and very little sauce to hide behind. Service begins with the whole team eating together at five.</p>
          <p className={s.actions}><Link className="button" to="/menu">See the menu</Link><Link className="button quiet" to="/reserve">Reserve a table</Link></p>
        </div>
      </section>
    </>
  )
}
