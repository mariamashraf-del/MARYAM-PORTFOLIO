import sizes from './photo-sizes.json' with { type: 'json' }

export type PhotoName = keyof typeof sizes

export interface Photo {
  name: PhotoName
  alt: string
  width: number
  height: number
  focus?: string
}

export function photo(name: PhotoName, alt: string, focus?: string): Photo {
  const [width, height] = sizes[name]
  return { name, alt, width, height, focus }
}
