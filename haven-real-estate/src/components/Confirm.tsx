import { useEffect, useRef, type ReactNode } from 'react'
import s from './bits.module.css'

export default function Confirm({ title, action, onConfirm, onClose, children }: { title: string; action: string; onConfirm: () => void; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close() }, [])
  return <dialog ref={ref} className={s.confirm} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose() }}><h2>{title}</h2><p>{children}</p><div><button className="button danger" onClick={() => { onClose(); onConfirm() }}>{action}</button><button className="button" onClick={onClose}>Keep</button></div></dialog>
}
