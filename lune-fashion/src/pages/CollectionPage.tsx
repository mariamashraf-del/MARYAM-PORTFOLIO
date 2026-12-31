import { Link, useParams } from 'react-router'
import Phase from '../components/Phase'
import Picture from '../components/Picture'
import PieceCard from '../components/PieceCard'
import { collections, getCollection } from '../data/collections'
import { pieces } from '../data/pieces'
import { usePageMeta } from '../lib/usePageMeta'
import NotFound from './NotFound'
import s from './CollectionPage.module.css'

export default function CollectionPage() {
  const collection = getCollection(useParams().slug)
  usePageMeta(collection?.name ?? 'Page not found', collection?.summary)
  if (!collection) return <NotFound />

  const next = collections[(collections.indexOf(collection) + 1) % collections.length]
  return (
    <>
      <header className={s.head} style={{ background: collection.background, color: collection.ink }}>
        <div>
          <Phase phase={collection.slug} size={64} />
          <h1 className="title-xl">{collection.name}</h1>
          <p>{collection.description}</p>
        </div>
        <Picture photo={collection.photo} sizes="(max-width: 799px) 100vw, 50vw" priority />
      </header>
      <section className={s.grid} aria-label={`Pieces in ${collection.name}`}>
        {pieces.filter((p) => p.collection === collection.slug).map((p) => <PieceCard key={p.slug} piece={p} />)}
      </section>
      <Link className={s.next} to={`/collections/${next.slug}`} style={{ background: next.background, color: next.ink }}>
        <span>Next phase</span>
        <strong><Phase phase={next.slug} size={40} />{next.name}</strong>
      </Link>
    </>
  )
}
