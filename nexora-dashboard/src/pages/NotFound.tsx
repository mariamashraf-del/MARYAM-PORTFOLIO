import { Link } from 'react-router'
import { usePageMeta } from '../lib/usePageMeta'
import s from './pages.module.css'

export default function NotFound() {
  usePageMeta('Page not found')
  return <div className="page"><div className={s.top}><h1>There is no page here</h1></div><p className={s.lede}>The address may be mistyped, or the page has moved.</p><Link className="button primary" to="/">Go to Overview</Link></div>
}
