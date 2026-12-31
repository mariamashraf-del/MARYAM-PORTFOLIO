import { Link } from 'react-router'
import { usePageMeta } from '../lib/usePageMeta'
import s from './Bag.module.css'

export default function NotFound() {
  usePageMeta('Page not found')
  return <div className={s.page}><h1 className="t-xl">We don’t have that page</h1><div className={s.empty}><p>The product may have been renamed, or the address may be wrong.</p><Link className="button" to="/shop">Shop all products</Link></div></div>
}
