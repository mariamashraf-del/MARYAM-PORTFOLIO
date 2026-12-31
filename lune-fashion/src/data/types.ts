export interface Photo {
  /** File name in /public/images, without the width suffix. */
  name: string
  alt: string
  width: number
  height: number
  /** CSS object-position, used when the photo is cropped. */
  focus?: string
}

export type PhaseSlug = 'new' | 'crescent' | 'half' | 'full'
export type Category = 'Outerwear' | 'Tailoring' | 'Dresses and skirts' | 'Knitwear' | 'Shirts'

export interface Collection {
  slug: PhaseSlug
  name: string
  tone: string
  summary: string
  description: string
  photo: Photo
  background: string
  ink: string
}

export interface Piece {
  slug: string
  name: string
  collection: PhaseSlug
  category: Category
  price: number
  cloth: string
  description: string
  cut: string
  care: string
  sizes: string[]
  photos: Photo[]
  featured?: boolean
}
