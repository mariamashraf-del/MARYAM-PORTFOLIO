interface Props { src: string; alt: string; sizes?: string; eager?: boolean; ratio?: number; small?: number; large?: number }

/** A photo from public/images in two sizes, or one added in the office as a data address. */
export default function Photo({ src, alt, sizes = '100vw', eager, ratio = 1.5, small = 640, large = 1440 }: Props) {
  const own = src.startsWith('data:')
  const url = (w: number) => `${import.meta.env.BASE_URL}images/${src}-${w}.webp`
  return <img src={own ? src : url(large)} srcSet={own ? undefined : `${url(small)} ${small}w, ${url(large)} ${large}w`} sizes={own ? undefined : sizes} width={large} height={Math.round(large / ratio)} alt={alt} loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : undefined} />
}
export const Portrait = ({ id, name, sizes = '20rem' }: { id: string; name: string; sizes?: string }) => <Photo src={id} alt={name} sizes={sizes} ratio={0.8} small={320} large={800} />
