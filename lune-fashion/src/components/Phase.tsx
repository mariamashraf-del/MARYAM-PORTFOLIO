import type { PhaseSlug } from '../data/types'

/** The lit part of the moon, drawn from the right-hand limb. */
const LIT: Record<PhaseSlug, string | null> = {
  new: null,
  crescent: 'M12 1a11 11 0 0 1 0 22a6 11 0 0 0 0-22',
  half: 'M12 1a11 11 0 0 1 0 22z',
  full: 'M12 1a11 11 0 0 1 0 22a11 11 0 0 1 0-22',
}

export default function Phase({ phase, size = 20 }: { phase: PhaseSlug; size?: number }) {
  const lit = LIT[phase]
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="11" fill="#15181e" stroke="currentColor" strokeWidth="1" />
      {lit && <path d={lit} fill="#f6f7f7" />}
    </svg>
  )
}
