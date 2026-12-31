import { Heart } from 'lucide-react'
import type { Product } from '../data/products'
import { useShop } from '../store/shop'
import s from './WishButton.module.css'

export default function WishButton({ product, labelled }: { product: Product; labelled?: boolean }) {
  const saved = useShop((x) => x.wishlist.includes(product.slug))
  const toggle = useShop((x) => x.toggleWish)
  return (
    <button className={labelled ? s.labelled : s.round} aria-pressed={saved} aria-label={labelled ? undefined : `Save ${product.name}`} onClick={() => toggle(product.slug)}>
      <Heart size={20} strokeWidth={1.75} fill={saved ? 'currentColor' : 'none'} aria-hidden />
      {labelled && (saved ? 'Saved to wishlist' : 'Save to wishlist')}
    </button>
  )
}
