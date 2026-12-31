import { Minus, Plus } from 'lucide-react'
import s from './Quantity.module.css'

interface Props { value: number; max: number; min?: number; label: string; onChange: (value: number) => void }

export default function Quantity({ value, max, min = 1, label, onChange }: Props) {
  return (
    <div className={s.quantity} role="group" aria-label={`Quantity of ${label}`}>
      <button type="button" aria-label="One less" disabled={value <= min} onClick={() => onChange(value - 1)}><Minus size={17} aria-hidden /></button>
      <output aria-live="polite">{value}</output>
      <button type="button" aria-label="One more" disabled={value >= max} onClick={() => onChange(value + 1)}><Plus size={17} aria-hidden /></button>
    </div>
  )
}
