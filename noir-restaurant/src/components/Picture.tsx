import type { Photo } from '../data/photo'

const WIDTHS = [640, 1200, 2000]

interface Props { photo: Photo; sizes: string; className?: string; priority?: boolean; decorative?: boolean }

export default function Picture({ photo, sizes, className, priority, decorative }: Props) {
  const url = (w: number) => `${import.meta.env.BASE_URL}images/${photo.name}-${w}.webp`
  return (
    <img
      className={className}
      src={url(1200)}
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
