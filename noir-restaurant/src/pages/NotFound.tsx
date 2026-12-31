import { Link } from 'react-router'
import { usePageMeta } from '../lib/usePageMeta'

export default function NotFound() {
  usePageMeta('Page not found', 'This page does not exist.')
  return (
    <section style={{ padding: 'var(--space) var(--edge)', minHeight: '65vh' }}>
      <h1 className="display-l">That page isn’t on tonight</h1>
      <p style={{ margin: '1.25rem 0 2rem' }}>The address may be wrong, or the page may have moved.</p>
      <Link className="button" to="/menu">See the menu</Link>
    </section>
  )
}
