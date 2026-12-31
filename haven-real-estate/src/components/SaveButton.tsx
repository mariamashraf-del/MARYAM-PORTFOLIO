import { Heart } from 'lucide-react'
import { useHaven } from '../store/haven'
import s from './bits.module.css'

export default function SaveButton({ id, name, label }: { id: string; name: string; label?: boolean }) {
  const saved = useHaven((st) => st.saved.includes(id))
  const toggle = useHaven((st) => st.toggleSaved)
  return <button className={label ? 'button' : s.heart} aria-pressed={saved} aria-label={`Save ${name}`} onClick={() => toggle(id)}><Heart size={22} fill={saved ? 'var(--heart)' : 'none'} stroke={saved ? 'var(--heart)' : 'currentColor'} aria-hidden="true" />{label && (saved ? 'Saved' : 'Save')}</button>
}
