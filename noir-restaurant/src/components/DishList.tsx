import type { Dish } from '../data/menu'
import Picture from './Picture'
import s from './DishList.module.css'

interface Props { dishes: Dish[]; active: Dish | null; onActive: (dish: Dish) => void; onOpen: (slug: string) => void }

/** Large-type list. Pointing at a dish lights its photo; choosing it opens the details. */
export default function DishList({ dishes, active, onActive, onOpen }: Props) {
  return (
    <ul className={s.list}>
      {dishes.map((d) => (
        <li key={d.slug}>
          <button
            data-active={active === d || undefined}
            aria-haspopup="dialog"
            onMouseEnter={() => onActive(d)}
            onFocus={() => onActive(d)}
            onClick={() => onOpen(d.slug)}
          >
            <span className={s.name}>{d.name}</span>
            <span className={s.price}><span className={s.hidden}>EGP </span>{d.price}</span>
            <span className={s.short}>
              {d.short}
              {d.diet && <em>{d.diet === 'vegan' ? 'Vegan' : 'Vegetarian'}</em>}
            </span>
            <Picture className={s.thumb} photo={d.photo} sizes="88px" decorative />
          </button>
        </li>
      ))}
    </ul>
  )
}
