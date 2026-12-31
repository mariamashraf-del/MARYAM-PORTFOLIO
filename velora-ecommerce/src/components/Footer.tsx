import { Link } from 'react-router'
import { categories } from '../data/categories'
import s from './Footer.module.css'

export default function Footer() {
  return (
    <footer className={s.footer}>
      <p className={s.logo}>Velora</p>
      <nav aria-label="Categories">
        <Link to="/categories">All categories</Link>
        {categories.map((c) => <Link key={c.slug} to={`/categories/${c.slug}`}>{c.name}</Link>)}
      </nav>
      <nav aria-label="Help">
        <Link to="/help">Delivery and returns</Link>
        <Link to="/wishlist">Wishlist</Link>
        <Link to="/cart">Bag</Link>
      </nav>
      <p className={s.note}>Velora is a fictional brand, designed and built by MARYAM as a concept project. No products are sold and no payments are taken.</p>
    </footer>
  )
}
