import { cloneElement, useId, type ReactElement } from 'react'
import s from './Dialog.module.css'

interface Props { label: string; error?: string; hint?: string; wide?: boolean; children: ReactElement<{ id?: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string }> }

export default function Field({ label, error, hint, wide, children }: Props) {
  const id = useId()
  return (
    <div className={`${s.field} ${wide ? s.wide : ''}`}>
      <span><label htmlFor={id}>{label}</label></span>
      {cloneElement(children, { id, 'aria-invalid': !!error, 'aria-describedby': error ? `${id}e` : hint ? `${id}h` : undefined })}
      {error ? <em id={`${id}e`}>{error}</em> : hint && <small id={`${id}h`}>{hint}</small>}
    </div>
  )
}
