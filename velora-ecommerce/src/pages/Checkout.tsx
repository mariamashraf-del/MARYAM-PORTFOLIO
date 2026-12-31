import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import Shot from '../components/Shot'
import Summary from '../components/Summary'
import { countries, emptyAddress, fieldOrder, validateAddress, type Address, type AddressErrors } from '../lib/checkout'
import { getTotals, money, type Delivery } from '../lib/pricing'
import { usePageMeta } from '../lib/usePageMeta'
import { useShop } from '../store/shop'
import bag from './Bag.module.css'
import s from './Checkout.module.css'

export default function Checkout() {
  usePageMeta('Checkout')
  const navigate = useNavigate()
  const { cart, promo, placeOrder } = useShop()
  const [method, setMethod] = useState<Delivery>('standard')
  const [address, setAddress] = useState<Address>(emptyAddress)
  const [errors, setErrors] = useState<AddressErrors>({})
  const [tried, setTried] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  const totals = getTotals(cart, promo, method)
  const standard = getTotals(cart, promo, 'standard').delivery
  const express = getTotals(cart, promo, 'express').delivery

  if (totals.lines.length === 0) {
    return <div className={bag.page}><h1 className="t-xl">Checkout</h1><div className={bag.empty}><p>There is nothing to check out yet.</p><Link className="button" to="/shop">Shop all products</Link></div></div>
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const found = validateAddress(address)
    setTried(true)
    setErrors(found)
    const first = fieldOrder.find((k) => found[k])
    if (first) return form.current?.querySelector<HTMLElement>(`#${first}`)?.focus()
    const id = placeOrder(address, method)
    if (id) navigate(`/order/${id}`, { replace: true })
  }

  const field = (id: keyof Address, label: string, render: (props: object) => ReactNode, full = false) => (
    <div className={`field ${full ? s.full : ''}`}>
      <label htmlFor={id}>{label}</label>
      {render({
        id, value: address[id], 'aria-invalid': !!errors[id], 'aria-describedby': errors[id] ? `${id}-error` : undefined,
        onChange: (e: { target: { value: string } }) => {
          const next = { ...address, [id]: e.target.value }
          setAddress(next)
          if (tried) setErrors(validateAddress(next))
        },
      })}
      {errors[id] && <p className="problem" id={`${id}-error`}>{errors[id]}</p>}
    </div>
  )
  const needsPostcode = ['United Kingdom', 'United States'].includes(address.country)

  return (
    <div className={bag.page}>
      <h1 className="t-xl">Checkout</h1>
      <div className={bag.columns}>
        <form id="checkout" ref={form} className={s.form} onSubmit={submit} noValidate>
          <fieldset>
            <legend className="t-m">Contact</legend>
            {field('email', 'Email', (p) => <input type="email" autoComplete="email" {...p} />)}
            {field('phone', 'Phone', (p) => <input type="tel" autoComplete="tel" {...p} />)}
          </fieldset>
          <fieldset>
            <legend className="t-m">Delivery address</legend>
            {field('name', 'Full name', (p) => <input autoComplete="name" {...p} />, true)}
            {field('country', 'Country', (p) => <select autoComplete="country-name" {...p}><option value="">Choose a country</option>{countries.map((c) => <option key={c}>{c}</option>)}</select>)}
            {field('city', 'City', (p) => <input autoComplete="address-level2" {...p} />)}
            {field('street', 'Street and building', (p) => <input autoComplete="street-address" {...p} />, true)}
            {field('postcode', needsPostcode ? 'Postcode' : 'Postcode (optional)', (p) => <input autoComplete="postal-code" {...p} />)}
            {field('note', 'Note for the courier (optional)', (p) => <input maxLength={120} {...p} />)}
          </fieldset>
          <fieldset className={s.methods}>
            <legend className="t-m">Delivery method</legend>
            {([['standard', 'Standard', '3 to 5 working days', standard], ['express', 'Express', '1 to 2 working days', express]] as const).map(([key, name, time, cost]) => (
              <label key={key}>
                <input type="radio" name="method" value={key} checked={method === key} onChange={() => setMethod(key)} />
                <span><strong>{name}</strong> {time}</span><span>{cost === 0 ? 'Free' : money(cost)}</span>
              </label>
            ))}
          </fieldset>
          <section className={s.payment} aria-labelledby="payment">
            <h2 id="payment" className="t-m">Payment is switched off</h2>
            <p>This is a demo shop. We don’t ask for card details, nothing is charged and nothing is shipped. Placing the order only shows you what comes next.</p>
          </section>
        </form>
        <aside className={bag.side} aria-label="Order summary">
          <ul className={s.items}>
            {totals.lines.map(({ product: p, quantity, total }) => (
              <li key={p.slug}><Shot name={p.slug} alt="" sizes="64px" /><span>{p.name}<small>{quantity} × {money(p.price)}</small></span><span>{money(total)}</span></li>
            ))}
          </ul>
          <Link className="link" to="/cart">Edit bag</Link>
          <Summary {...totals} />
          <button className="button wide" type="submit" form="checkout">Place demo order</button>
        </aside>
      </div>
    </div>
  )
}
