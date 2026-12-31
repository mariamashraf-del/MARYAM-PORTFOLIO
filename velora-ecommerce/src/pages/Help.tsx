import { EXPRESS, FREE_DELIVERY_FROM, money, STANDARD } from '../lib/pricing'
import { usePageMeta } from '../lib/usePageMeta'
import s from './Help.module.css'

const answers = [
  ['How long does delivery take?', `Standard delivery takes 3 to 5 working days and costs ${money(STANDARD)}. It is free from ${money(FREE_DELIVERY_FROM)} after discounts. Express takes 1 to 2 working days and costs ${money(EXPRESS)}.`],
  ['Can I return something I have opened?', 'Yes. You have 30 days from delivery, opened or not. We refund the product, but not the original delivery cost.'],
  ['In what order do I use the products?', 'Cleanse, treat, moisturise, then protect in the morning. At night, stop after moisturising.'],
  ['Can I use the products together?', 'Mostly, yes. The exception is the acid exfoliant and the retinal serum: use them on different nights.'],
  ['Is this a real shop?', 'No. Velora is a concept project by MARYAM. Orders are saved in your browser, nothing is charged and nothing is sent.'],
]

export default function Help() {
  usePageMeta('Delivery and returns', 'Delivery times, returns and how to use Velora products together.')
  return (
    <div className={s.page}>
      <h1 className="t-xl">Delivery and returns</h1>
      <div>{answers.map(([q, a], i) => <details key={q} open={i === 0}><summary>{q}</summary><p>{a}</p></details>)}</div>
    </div>
  )
}
