import { X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { Link, useLocation } from 'react-router'
import { getTotals, money } from '../lib/pricing'
import { useShop } from '../store/shop'
import CartLines from './CartLines'
import DeliveryMeter from './DeliveryMeter'
import s from './CartDrawer.module.css'

export default function CartDrawer() {
  const ref = useRef<HTMLDialogElement>(null)
  const location = useLocation()
  const { cart, promo, drawer, setDrawer } = useShop()
  const totals = getTotals(cart, promo)

  useEffect(() => setDrawer(false), [location, setDrawer])
  useEffect(() => {
    if (drawer && !ref.current!.open) ref.current!.showModal()
    if (!drawer) ref.current!.close()
  }, [drawer])

  return (
    <dialog ref={ref} className={s.drawer} aria-label="Your bag" onClose={() => setDrawer(false)} onClick={(e) => { if (e.target === ref.current) setDrawer(false) }}>
      <div className={s.inner}>
        <div className={s.head}>
          <h2 className="t-m">Your bag</h2>
          <button aria-label="Close bag" onClick={() => setDrawer(false)}><X aria-hidden /></button>
        </div>
        {totals.lines.length === 0 ? (
          <div className={s.empty}>
            <p>Your bag is empty.</p>
            <Link className="button" to="/shop" onClick={() => setDrawer(false)}>Shop all products</Link>
          </div>
        ) : (
          <>
            <DeliveryMeter totals={totals} />
            <div className={s.lines}><CartLines lines={totals.lines} /></div>
            <div className={s.foot}>
              <p><span>Total before delivery</span><strong>{money(totals.subtotal - totals.discount)}</strong></p>
              <Link className="button wide" to="/checkout">Check out</Link>
              <Link className="button plain wide" to="/cart">View bag</Link>
            </div>
          </>
        )}
      </div>
    </dialog>
  )
}
