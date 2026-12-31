import { useEffect, useRef } from 'react'
import { Link, useParams } from 'react-router'
import Shot from '../components/Shot'
import Summary from '../components/Summary'
import { getProduct } from '../data/products'
import { money } from '../lib/pricing'
import { usePageMeta } from '../lib/usePageMeta'
import { useShop } from '../store/shop'
import bag from './Bag.module.css'
import items from './Checkout.module.css'
import s from './OrderPage.module.css'

export default function OrderPage() {
  const { id } = useParams()
  const order = useShop((x) => x.orders.find((o) => o.id === id))
  const title = useRef<HTMLHeadingElement>(null)
  usePageMeta(order ? `Order ${order.id}` : 'Order not found')
  useEffect(() => title.current?.focus({ preventScroll: true }), [])

  if (!order) {
    return <div className={bag.page}><h1 className="t-xl">We can’t find that order</h1><div className={bag.empty}><p>Demo orders are kept in the browser that placed them. Open this page there, or start a new order.</p><Link className="button" to="/shop">Shop all products</Link></div></div>
  }
  const a = order.address
  return (
    <div className={s.page}>
      <div className={s.thanks}>
        <h1 ref={title} tabIndex={-1} className="t-xl">Thank you, {a.name.trim().split(/\s+/)[0]}</h1>
        <p>Your demo order is <strong>{order.id}</strong>. In a live shop, a confirmation would now be on its way to {a.email.trim()}.</p>
        <p>Nothing was charged and nothing will be shipped.</p>
        <Link className="button" to="/shop">Keep shopping</Link>
      </div>
      <div className={s.receipt}>
        <h2 className="t-m">What you ordered</h2>
        <ul className={items.items}>
          {order.lines.map((l) => (
            <li key={l.slug}>{getProduct(l.slug) ? <Shot name={l.slug} alt="" sizes="64px" /> : <span />}<span>{l.name}<small>{l.quantity} × {money(l.price)}, {l.size}</small></span><span>{money(l.price * l.quantity)}</span></li>
          ))}
        </ul>
        <Summary {...order} />
        <h2 className="t-m">{order.method === 'express' ? 'Express delivery, 1 to 2 working days' : 'Standard delivery, 3 to 5 working days'}</h2>
        <address>{a.name}<br />{a.street}<br />{[a.city, a.postcode].filter(Boolean).join(' ')}<br />{a.country}<br />{a.phone}{a.note && <><br />Note: {a.note}</>}</address>
      </div>
    </div>
  )
}
