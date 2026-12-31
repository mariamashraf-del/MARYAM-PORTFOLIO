import { AlertTriangle, Check, CircleDashed, CircleDot, Clock, Pause, TrendingDown, X, type LucideIcon } from 'lucide-react'
import s from './bits.module.css'

const looks: Record<string, [LucideIcon, string]> = {
  Paying: [Check, 'good'], 'Using less': [TrendingDown, 'warn'], Left: [X, 'flat'],
  Planned: [CircleDashed, 'flat'], Active: [CircleDot, 'info'], Paused: [Pause, 'warn'], Done: [Check, 'good'], Late: [Clock, 'bad'], Overloaded: [AlertTriangle, 'warn'],
}
export default function Tag({ children }: { children: string }) {
  const [Icon, tone] = looks[children]
  return <span className={s.tag} data-tone={tone}><Icon size={16} aria-hidden="true" />{children}</span>
}
