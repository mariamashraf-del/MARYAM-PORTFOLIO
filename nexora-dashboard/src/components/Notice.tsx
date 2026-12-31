import { X } from 'lucide-react'
import { useEffect } from 'react'
import { useWorkspace } from '../store/workspace'
import s from './Notice.module.css'

/** Says what just changed, with undo. */
export default function Notice() {
  const { notice, undo, dismiss } = useWorkspace()
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(dismiss, 10_000)
    return () => clearTimeout(timer)
  }, [notice, dismiss])
  return (
    <div className={`${s.wrap} noprint`} role="status">
      {notice && <div className={s.notice}><span>{notice.text}</span>{notice.before && <button className={s.undo} onClick={undo}>Undo</button>}<button aria-label="Dismiss" onClick={dismiss}><X size={18} /></button></div>}
    </div>
  )
}
