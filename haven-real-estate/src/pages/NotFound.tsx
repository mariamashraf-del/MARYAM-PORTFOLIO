import { Link } from 'react-router'
import { usePageMeta } from '../lib/usePageMeta'

export default function NotFound({ title = 'Nobody lives at this address' }: { title?: string }) {
  usePageMeta('Page not found')
  return <div className="page" style={{ display: 'grid', justifyItems: 'start', gap: '1.25rem' }}><h1>{title}</h1><p>The link may be old, or mistyped.</p><Link className="button primary" to="/homes">See homes for sale</Link></div>
}
