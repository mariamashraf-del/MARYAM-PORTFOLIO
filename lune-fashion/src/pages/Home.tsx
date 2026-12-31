import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { Link } from 'react-router'
import Phase from '../components/Phase'
import Picture from '../components/Picture'
import PieceCard from '../components/PieceCard'
import { collections } from '../data/collections'
import { photo } from '../data/photo'
import { getPiece, pieces } from '../data/pieces'
import { usePageMeta } from '../lib/usePageMeta'
import s from './Home.module.css'

function Hero() {
  const [active, setActive] = useState(collections.length - 1)
  const hero = useRef<HTMLElement>(null)
  const tabs = useRef<(HTMLButtonElement | null)[]>([])
  const current = collections[active]

  // The header borrows the hero's colours for as long as the hero sits underneath it.
  useEffect(() => {
    const root = document.documentElement
    const clear = () => {
      root.style.removeProperty('--head-bg')
      root.style.removeProperty('--head-ink')
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return clear()
        root.style.setProperty('--head-bg', current.background)
        root.style.setProperty('--head-ink', current.ink)
      },
      { rootMargin: '0px 0px -90% 0px' },
    )
    observer.observe(hero.current!)
    return () => observer.disconnect()
  }, [current])

  useEffect(() => () => {
    document.documentElement.style.removeProperty('--head-bg')
    document.documentElement.style.removeProperty('--head-ink')
  }, [])

  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
    if (!step) return
    e.preventDefault()
    const next = (active + step + collections.length) % collections.length
    setActive(next)
    tabs.current[next]?.focus()
  }

  return (
    <section ref={hero} className={s.hero} style={{ background: current.background, color: current.ink } as CSSProperties}>
      <h1 className={s.headline}>One year, from black to white</h1>

      <div className={s.stage}>
        {collections.map((c, i) => (
          <div key={c.slug} className={s.frame} data-active={i === active || undefined} aria-hidden={i !== active}>
            <Picture photo={c.photo} sizes="(max-width: 799px) 100vw, 37vw" priority={i === collections.length - 1} />
          </div>
        ))}
      </div>

      <div className={s.caption} id="phase-panel" role="tabpanel" aria-labelledby={`phase-${current.slug}`}>
        <h2 className="title-m">{current.name}</h2>
        <p>{current.summary}</p>
        <Link className="link" to={`/collections/${current.slug}`}>View {current.name}</Link>
      </div>

      <div className={s.phases} role="tablist" aria-label="Collections by phase" onKeyDown={onKeyDown}>
        {collections.map((c, i) => (
          <button
            key={c.slug}
            ref={(el) => { tabs.current[i] = el }}
            id={`phase-${c.slug}`}
            role="tab"
            aria-selected={i === active}
            aria-controls="phase-panel"
            tabIndex={i === active ? 0 : -1}
            onClick={() => setActive(i)}
          >
            <Phase phase={c.slug} size={30} />
            <span>{c.name}</span>
          </button>
        ))}
      </div>
    </section>
  )
}

const coat = getPiece('long-coat')!
const views = [
  { label: 'Shape', photo: coat.photos[0], text: coat.cut },
  { label: 'Cloth', photo: coat.photos[1], text: 'Camel hair and wool, woven at 620 grams so it hangs without a stiff lining. The colour is close to the raw fibre.' },
  { label: 'Finish', photo: coat.photos[2], text: 'Three horn buttons on hand-worked buttonholes, two pockets set into the side seam, and a hem left deep enough to alter.' },
]

function Showcase() {
  const [active, setActive] = useState(0)
  return (
    <section className={s.showcase} aria-labelledby="showcase-title">
      <Picture key={active} className={s.showcasePhoto} photo={views[active].photo} sizes="(max-width: 799px) 100vw, 55vw" />
      <div className={s.showcaseText}>
        <h2 id="showcase-title" className="title-l">The Long Coat, up close</h2>
        <p>{coat.description}</p>
        <div className={s.views}>
          {views.map((v, i) => (
            <div key={v.label} data-active={i === active || undefined}>
              <button aria-expanded={i === active} aria-controls={`view-${i}`} onClick={() => setActive(i)}>{v.label}</button>
              <p id={`view-${i}`} hidden={i !== active}>{v.text}</p>
            </div>
          ))}
        </div>
        <Link className="button" to={`/pieces/${coat.slug}`}>See the Long Coat</Link>
      </div>
    </section>
  )
}

export default function Home() {
  usePageMeta('LUNE', 'LUNE makes four small collections a year, ordered by the phases of the moon from black to white.')
  return (
    <>
      <Hero />

      <section className={s.intro}>
        <p className="title-l">
          We make four small collections a year and order them by the moon. Each one keeps to a single tone, so a coat
          from this winter still belongs with a shirt from three summers ago.
        </p>
        <Link className="link" to="/story">Read our story</Link>
      </section>

      <section className={`wrap ${s.featured}`} aria-labelledby="featured-title">
        <div className={s.head}>
          <h2 id="featured-title" className="title-l">One piece from each phase</h2>
          <Link className="link" to="/pieces">See all {pieces.length} pieces</Link>
        </div>
        <div className={s.four}>
          {pieces.filter((p) => p.featured).map((p) => <PieceCard key={p.slug} piece={p} sizes="(max-width: 799px) 50vw, 25vw" />)}
        </div>
      </section>

      <Showcase />

      <section className={s.editorial} aria-labelledby="editorial-title">
        <Picture photo={photo('night-portrait', 'Portrait of a woman in black, half her face in shadow', '50% 20%')} sizes="(max-width: 799px) 100vw, 50vw" />
        <div>
          <h2 id="editorial-title" className="title-xl">The light moves, you stay</h2>
          <p>Five pictures that follow one day from the last of the night to the first of the evening.</p>
          <Link className="link" to="/editorial">Open the editorial</Link>
        </div>
      </section>

      <section className={s.visit}>
        <h2 className="title-l">Try things on in Lisbon</h2>
        <p>The atelier keeps every current piece in every size. Appointments last an hour and commit you to nothing.</p>
        <Link className="button" to="/contact?topic=appointment">Book an appointment</Link>
      </section>
    </>
  )
}
