import { useState } from 'react'
import { useSearchParams } from 'react-router'
import DishDialog from '../components/DishDialog'
import DishList from '../components/DishList'
import Picture from '../components/Picture'
import { courses, dishes, filterDishes, getDish, type Course, type Dish, type MenuFilter } from '../data/menu'
import { usePageMeta } from '../lib/usePageMeta'
import s from './Menu.module.css'

const needs = [
  { key: 'diet', value: 'vegetarian', label: 'Vegetarian' },
  { key: 'diet', value: 'vegan', label: 'Vegan' },
  { key: 'gluten', value: 'free', label: 'No gluten' },
  { key: 'nuts', value: 'free', label: 'No nuts' },
] as const

export default function Menu() {
  usePageMeta('Menu', 'Starters, mains, sides, desserts and drinks at NOIR, with prices, ingredients and allergens.')
  const [params, setParams] = useSearchParams()
  const [hovered, setHovered] = useState<Dish | null>(null)

  const course = params.get('course')
  const diet = params.get('diet')
  const filter: MenuFilter = {
    course: courses.includes(course as Course) ? (course as Course) : null,
    diet: diet === 'vegan' || diet === 'vegetarian' ? diet : null,
    glutenFree: params.get('gluten') === 'free',
    nutFree: params.get('nuts') === 'free',
    search: params.get('q') ?? '',
  }
  const shown = filterDishes(dishes, filter)
  const active = hovered && shown.includes(hovered) ? hovered : (shown[0] ?? null)
  const dish = getDish(params.get('dish'))

  const update = (key: string, value: string | null, replace = true) =>
    setParams((now) => {
      const next = new URLSearchParams(now)
      if (value) next.set(key, value)
      else next.delete(key)
      return next
    }, { replace, preventScrollReset: true })

  return (
    <>
      <div className={s.layout}>
        <div className={s.main}>
          <h1 className="display-xl">Menu</h1>
          <div className={s.controls}>
            <div role="group" aria-label="Course" className={s.courses}>
              {[null, ...courses].map((c) => (
                <button key={c ?? 'all'} aria-pressed={filter.course === c} onClick={() => update('course', c)}>{c ?? 'Everything'}</button>
              ))}
            </div>
            <div role="group" aria-label="Dietary needs" className={s.needs}>
              {needs.map((n) => {
                const on = params.get(n.key) === n.value
                return <button key={n.value + n.key} aria-pressed={on} onClick={() => update(n.key, on ? null : n.value)}>{n.label}</button>
              })}
            </div>
            <input type="search" aria-label="Search dishes and ingredients" placeholder="Search dishes or ingredients" value={filter.search} onChange={(e) => update('q', e.target.value)} />
          </div>
          <p className={s.count} role="status">{shown.length === dishes.length ? `${dishes.length} dishes and drinks. Prices are in Egyptian pounds and include tax and service.` : `${shown.length} of ${dishes.length} shown`}</p>

          {courses.map((c) => {
            const group = shown.filter((d) => d.course === c)
            return group.length > 0 && (
              <section key={c} aria-labelledby={`course-${c}`} className={s.course}>
                <h2 id={`course-${c}`}>{c}</h2>
                <DishList dishes={group} active={active} onActive={setHovered} onOpen={(slug) => update('dish', slug, false)} />
              </section>
            )
          })}
          {shown.length === 0 && (
            <div className={s.empty}>
              <h2 className="display-m">Nothing on the menu fits that</h2>
              <p>Remove a filter, or call us. The kitchen can often adapt a dish.</p>
              <button className="button" onClick={() => setParams({}, { replace: true })}>Clear all filters</button>
            </div>
          )}
          <p className="dim">Tell your server about any allergy. All dishes are prepared in one kitchen, so we can’t rule out traces.</p>
        </div>
        <div className={s.side}>
          {active && (
            <figure key={active.slug}>
              <Picture className="blinds" photo={active.photo} sizes="42vw" decorative priority />
              <figcaption>{active.name}</figcaption>
            </figure>
          )}
        </div>
      </div>
      {dish && <DishDialog dish={dish} onOpen={(slug) => update('dish', slug)} onClose={() => update('dish', null)} />}
    </>
  )
}
