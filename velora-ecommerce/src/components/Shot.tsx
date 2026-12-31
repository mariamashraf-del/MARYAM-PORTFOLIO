const base = `${import.meta.env.BASE_URL}images/`

interface Props { name: string; alt: string; sizes: string; priority?: boolean; className?: string }

/** A portrait product or texture photo, 4:5. */
export default function Shot({ name, alt, sizes, priority, className }: Props) {
  return (
    <img
      className={className}
      src={`${base}${name}-1000.webp`}
      srcSet={`${base}${name}-500.webp 500w, ${base}${name}-1000.webp 1000w`}
      sizes={sizes} width={1000} height={1250} alt={alt}
      loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : 'auto'} decoding="async"
    />
  )
}
