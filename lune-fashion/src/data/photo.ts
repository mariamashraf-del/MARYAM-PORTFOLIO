import sizes from './photo-sizes.json' with { type: 'json' }
import type { Photo } from './types'

export function photo(name: keyof typeof sizes, alt: string, focus?: string): Photo {
  const [width, height] = sizes[name]
  return { name, alt, width, height, focus }
}
