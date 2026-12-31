import { Link } from 'react-router'
import { usePageMeta } from '../lib/usePageMeta'
import s from './Appointment.module.css'
export default function NotFound() {
  usePageMeta('Page not found')
  return <div className={`page ${s.done}`}><h1 className="t-xl">We don’t have that page</h1><p>The address may be wrong, or the doctor may have moved on.</p><Link className="button" to="/doctors">See all doctors</Link></div>
}
