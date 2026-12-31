import { ArrowDown, ArrowUp } from 'lucide-react'
import s from './bits.module.css'

/** A change with its direction. Green or red only says whether it is good news. */
export default function Delta({ value, text, goodUp = true, since }: { value: number; text: string; goodUp?: boolean; since?: string }) {
  const flat = Math.abs(value) < 0.0005
  const Icon = value > 0 ? ArrowUp : ArrowDown
  return <span className={s.delta}><b data-tone={flat ? 'flat' : value > 0 === goodUp ? 'good' : 'bad'}>{flat ? 'No change' : <><Icon size={16} strokeWidth={2.4} aria-hidden="true" /><span className="sr">{value > 0 ? 'Up' : 'Down'}</span> {text}</>}</b>{since && <> {since}</>}</span>
}
