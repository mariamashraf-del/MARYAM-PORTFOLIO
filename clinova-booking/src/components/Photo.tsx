const base = `${import.meta.env.BASE_URL}images/`
export default function Photo({ name, alt, height, sizes, className }: { name: string; alt: string; height: number; sizes: string; className?: string }) {
  return <img className={className} src={`${base}${name}-1600.webp`} srcSet={`${base}${name}-800.webp 800w, ${base}${name}-1600.webp 1600w`} sizes={sizes} width={1600} height={height} alt={alt} loading="lazy" decoding="async" />
}
