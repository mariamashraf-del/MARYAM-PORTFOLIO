import { Link } from 'react-router'
import Picture from '../components/Picture'
import { photo } from '../data/photo'
import { usePageMeta } from '../lib/usePageMeta'
import s from './Story.module.css'

export default function Story() {
  usePageMeta('Story', 'How LUNE began with one coat, and why it makes four collections a year.')
  return (
    <article>
      <header className={s.head}>
        <h1 className="title-xl">It began with a coat that matched nothing</h1>
      </header>
      <Picture className={s.wide} photo={photo('rail', 'Clothes on a hanging rail, arranged from white to brown to black', '50% 75%')} sizes="100vw" priority />

      <section className={s.text}>
        <p className="title-m">
          In 2016 our founder, Inês Valadares, bought a beautiful camel coat and found that it went with almost nothing
          in her wardrobe.
        </p>
        <div>
          <p>
            The coat wasn’t the problem. Everything around it had been bought in a different year, from a different idea
            of what was in season. She laid the whole wardrobe out on the floor by tone, from black to white, and for
            the first time it looked like one collection.
          </p>
          <p>
            LUNE is that floor. We work in four tones and add a few pieces to each one every year. Nothing is replaced,
            so what you already own stays part of the set.
          </p>
        </div>
      </section>

      <section className={s.split}>
        <Picture photo={photo('knit-rail', 'Knitted sweaters in cream, sand and brown on a wooden rail')} sizes="(max-width: 799px) 100vw, 55vw" />
        <div>
          <h2 className="title-l">Small on purpose</h2>
          <p>
            A collection is four or five pieces, cut in a single workshop fifteen minutes from the atelier. When a size
            sells out we make it again. We don’t hold sales, because we don’t make more than we expect to sell.
          </p>
        </div>
      </section>

      <section className={s.promises}>
        <h2 className="title-l">What we promise</h2>
        <dl>
          <div><dt>Repairs for life</dt><dd>Loose buttons, worn linings and pulled knits are mended at the atelier for the cost of the thread.</dd></div>
          <div><dt>Cloth you can trace</dt><dd>Every care label names the mill that wove the fabric and the year it was woven.</dd></div>
          <div><dt>Alterations included</dt><dd>Hems and sleeves are adjusted once, free of charge, within a year of buying.</dd></div>
        </dl>
        <Link className="button" to="/collections">See the four collections</Link>
      </section>
    </article>
  )
}
