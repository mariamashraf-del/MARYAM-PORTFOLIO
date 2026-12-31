import { money } from '../lib/pricing'
import s from './Summary.module.css'

interface Props { subtotal: number; discount: number; percent?: number; delivery: number; total: number }

export default function Summary({ subtotal, discount, percent, delivery, total }: Props) {
  return (
    <dl className={s.summary}>
      <div><dt>Subtotal</dt><dd>{money(subtotal)}</dd></div>
      {discount > 0 && <div className={s.off}><dt>Discount{percent ? `, ${percent}%` : ''}</dt><dd>−{money(discount)}</dd></div>}
      <div><dt>Delivery</dt><dd>{delivery === 0 ? 'Free' : money(delivery)}</dd></div>
      <div className={s.total}><dt>Total</dt><dd data-testid="total">{money(total)}</dd></div>
    </dl>
  )
}
