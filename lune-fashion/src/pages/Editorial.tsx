import { Link } from 'react-router'
import Picture from '../components/Picture'
import { photo } from '../data/photo'
import { getPiece } from '../data/pieces'
import type { Photo } from '../data/types'
import { usePageMeta } from '../lib/usePageMeta'
import s from './Editorial.module.css'

interface Frame { time: string; line: string; photo: Photo; pieces: string[]; place: string }

const frames: Frame[] = [
  { time: '05:40', line: 'Before the light, only an outline.', place: s.right, pieces: ['sheer-blouse'], photo: photo('night-portrait', 'Portrait of a woman in black, half her face in shadow') },
  { time: '08:15', line: 'The street is awake and so is the pattern.', place: s.left, pieces: ['houndstooth-coat'], photo: photo('houndstooth-coat', 'Woman in a houndstooth coat on a sunlit path') },
  { time: '12:00', line: 'At noon there is nowhere to hide, and no need to.', place: s.wide, pieces: ['wide-trouser'], photo: photo('wide-trouser', 'Woman standing in open grassland under a pale sky', '50% 30%') },
  { time: '16:30', line: 'Shadows get longer. So does the coat.', place: s.right, pieces: ['long-coat'], photo: photo('long-coat', 'Man in a long camel coat, looking away') },
  { time: '20:05', line: 'Evening, and the brightest thing in the room.', place: s.left, pieces: ['ivory-blazer'], photo: photo('ivory-blazer', 'Woman in an ivory blazer with a red flower') },
]

export default function Editorial() {
  usePageMeta('Editorial', 'The light moves, you stay: a LUNE editorial that follows one day in five pictures.')
  return (
    <article className={s.article}>
      <header className={s.head}>
        <h1 className="title-xl">The light moves, you stay</h1>
        <p>One day in five pictures, from the last of the night to the first of the evening.</p>
      </header>
      {frames.map((f, i) => (
        <figure key={f.time} className={f.place}>
          <Picture photo={f.photo} sizes={f.place === s.wide ? '100vw' : '(max-width: 799px) 100vw, 50vw'} priority={i === 0} />
          <figcaption>
            <time>{f.time}</time>
            <p className="title-m">{f.line}</p>
            {f.pieces.map((slug) => <Link key={slug} className="link" to={`/pieces/${slug}`}>{getPiece(slug)!.name}</Link>)}
          </figcaption>
        </figure>
      ))}
      <footer className={s.end}>
        <Link className={s.cta} to="/pieces">See every piece</Link>
      </footer>
    </article>
  )
}
