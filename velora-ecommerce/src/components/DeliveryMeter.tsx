import { FREE_DELIVERY_FROM, money, type Totals } from '../lib/pricing'
import s from './DeliveryMeter.module.css'

export default function DeliveryMeter({ totals }: { totals: Totals }) {
  const reached = totals.toFreeDelivery === 0
  return (
    <div className={s.meter}>
      <p>{reached ? 'Standard delivery is free' : `${money(totals.toFreeDelivery)} away from free delivery`}</p>
      <div aria-hidden="true"><span style={{ width: `${100 - (totals.toFreeDelivery / FREE_DELIVERY_FROM) * 100}%` }} /></div>
    </div>
  )
}
