import { cloneElement, useId, type ReactElement } from 'react'
import s from './bits.module.css'

interface Props { label: string; error?: string; hint?: string; className?: string; children: ReactElement<{ id?: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string }> }
export default function Field({ label, error, hint, className = '', children }: Props) {
  const id = useId()
  return (
    <div className={`${s.field} ${className}`}>
      <label htmlFor={id}>{label}</label>
      {cloneElement(children, { id, 'aria-invalid': !!error, 'aria-describedby': error ? `${id}e` : hint ? `${id}h` : undefined })}
      {error ? <em id={`${id}e`}>{error}</em> : hint && <small id={`${id}h`}>{hint}</small>}
    </div>
  )
}
