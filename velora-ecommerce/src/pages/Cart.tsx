import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import CartLines from '../components/CartLines'
import DeliveryMeter from '../components/DeliveryMeter'
import Summary from '../components/Summary'
import { getTotals } from '../lib/pricing'
import { usePageMeta } from '../lib/usePageMeta'
import { useShop } from '../store/shop'
import s from './Bag.module.css'

function Promo() {
  const { promo, applyPromo, clearPromo } = useShop()
  const [code, setCode] = useState('')
  const [failed, setFailed] = useState(false)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (applyPromo(code)) setCode('')
    else setFailed(true)
  }
  if (promo) return <p className={s.applied} role="status">Code {promo} applied<button className="link" onClick={clearPromo}>Remove code</button></p>
  return (
    <div className={s.promo}>
      <form onSubmit={submit}>
        <div className="field"><label htmlFor="promo">Discount code</label><input id="promo" autoComplete="off" value={code} aria-invalid={failed} aria-describedby="promo-note" onChange={(e) => { setCode(e.target.value); setFailed(false) }} /></div>
        <button className="button plain">Apply</button>
      </form>
      <p id="promo-note" className={failed ? 'problem' : 'soft'} role={failed ? 'alert' : undefined}>{failed ? 'That code isn’t valid. Check the spelling and try again.' : 'Demo code: VELORA10'}</p>
    </div>
  )
}

export default function Cart() {
  usePageMeta('Your bag')
  const { cart, promo } = useShop()
  const totals = getTotals(cart, promo)
  return (
    <div className={s.page}>
      <h1 className="t-xl">Your bag</h1>
      {totals.lines.length === 0 ? (
        <div className={s.empty}><p>Your bag is empty. Not sure where to start? Tell us how your skin feels.</p><Link className="button" to="/">Find a routine</Link></div>
      ) : (
        <div className={s.columns}>
          <CartLines lines={totals.lines} />
          <aside className={s.side} aria-label="Summary">
            <DeliveryMeter totals={totals} />
            <Promo />
            <Summary {...totals} />
            <Link className="button wide" to="/checkout">Check out</Link>
          </aside>
        </div>
      )}
    </div>
  )
}
