import type { Photo } from '../data/types'

const WIDTHS = [640, 1080, 1800]

interface Props {
  photo: Photo
  /** Rendered width, in the syntax of the img `sizes` attribute. */
  sizes: string
  className?: string
  priority?: boolean
  /** Pass true when nearby text already names the subject. */
  decorative?: boolean
}

export default function Picture({ photo, sizes, className, priority, decorative }: Props) {
  const url = (w: number) => `${import.meta.env.BASE_URL}images/${photo.name}-${w}.webp`
  return (
    <img
      className={className}
      src={url(1080)}
      srcSet={WIDTHS.map((w) => `${url(w)} ${w}w`).join(', ')}
      sizes={sizes}
      width={photo.width}
      height={photo.height}
      alt={decorative ? '' : photo.alt}
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : 'auto'}
      decoding="async"
      style={photo.focus ? { objectPosition: photo.focus } : undefined}
    />
  )
}
