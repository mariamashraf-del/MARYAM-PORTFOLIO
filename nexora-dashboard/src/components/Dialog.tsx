import { X } from 'lucide-react'
import { useEffect, useId, useRef, type ReactNode } from 'react'
import s from './Dialog.module.css'

interface Props { title: string; onClose: () => void; children: ReactNode; side?: boolean }

/** A modal on the native dialog element, which handles focus and Escape. */
export default function Dialog({ title, onClose, children, side }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const d = ref.current!
    const from = document.activeElement as HTMLElement | null
    if (!d.open) d.showModal()
    document.documentElement.style.overflow = 'hidden'
    return () => { d.close(); document.documentElement.style.overflow = ''; from?.focus?.() }
  }, [])
  return (
    <dialog ref={ref} className={s.dialog} data-side={side || undefined} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose() }} onPointerDown={(e) => e.target === ref.current && onClose()}>
      <div className={s.inner}>
        <div className={s.head}><h2 id={id}>{title}</h2><button aria-label="Close" onClick={onClose}><X size={22} /></button></div>
        {children}
      </div>
    </dialog>
  )
}

export function Confirm({ title, action, onConfirm, onClose, children }: { title: string; action: string; onConfirm: () => void; onClose: () => void; children: ReactNode }) {
  return <Dialog title={title} onClose={onClose}><div className={s.text}>{children}</div><div className={s.actions}><button className="button danger" onClick={() => { onConfirm(); onClose() }}>{action}</button><button className="button" onClick={onClose}>Keep</button></div></Dialog>
}
