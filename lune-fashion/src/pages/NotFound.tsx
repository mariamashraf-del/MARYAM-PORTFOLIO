import { Link } from 'react-router'
import { usePageMeta } from '../lib/usePageMeta'

export default function NotFound() {
  usePageMeta('Page not found')
  return (
    <section className="wrap" style={{ paddingBlock: 'var(--section)', minHeight: '65vh' }}>
      <h1 className="title-l">This page isn’t here</h1>
      <p className="muted" style={{ margin: '1.25rem 0 2rem', maxWidth: '45ch' }}>
        The address may have changed, or the piece may belong to a past collection.
      </p>
      <Link className="button" to="/pieces">See current pieces</Link>
    </section>
  )
}
