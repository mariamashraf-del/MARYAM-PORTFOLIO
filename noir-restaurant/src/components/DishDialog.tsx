import { useEffect, useRef } from 'react'
import { Link } from 'react-router'
import { getDish, type Dish } from '../data/menu'
import Picture from './Picture'
import s from './DishDialog.module.css'

const sentence = (words: string[]) => words.join(', ').replace(/^./, (c) => c.toUpperCase())

interface Props { dish: Dish; onClose: () => void; onOpen: (slug: string) => void }

export default function DishDialog({ dish, onClose, onOpen }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const pairing = getDish(dish.pairing)

  useEffect(() => {
    const dialog = ref.current!
    if (!dialog.open) dialog.showModal()
    dialog.scrollTop = 0
  }, [dish])

  return (
    <dialog
      ref={ref}
      className={s.dialog}
      aria-labelledby="dish-name"
      onClose={onClose}
      onClick={(e) => { if (e.target === ref.current) ref.current?.close() }}
    >
      <div className={s.inner}>
        <Picture key={dish.slug} className={`${s.photo} blinds`} photo={dish.photo} sizes="(max-width: 799px) 100vw, 45vw" priority />
        <div className={s.body}>
          <button className={s.close} onClick={() => ref.current?.close()}>Close</button>
          <h2 id="dish-name" className="display-l">{dish.name}</h2>
          <p className={s.price}>EGP {dish.price}</p>
          <p>{dish.description}</p>
          <dl>
            <div><dt>Made with</dt><dd>{sentence(dish.ingredients)}</dd></div>
            <div><dt>Contains</dt><dd>{dish.allergens.length ? dish.allergens.join(', ') : 'None of the allergens we track'}</dd></div>
            {dish.diet && <div><dt>Suitable for</dt><dd>{dish.diet === 'vegan' ? 'Vegans and vegetarians' : 'Vegetarians'}</dd></div>}
            {pairing && <div><dt>Good with</dt><dd><button className="text-link" onClick={() => onOpen(pairing.slug)}>{pairing.name}</button></dd></div>}
          </dl>
          <Link className="button" to="/reserve">Reserve a table</Link>
        </div>
      </div>
    </dialog>
  )
}
