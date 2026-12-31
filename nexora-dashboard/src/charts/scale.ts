import { useEffect, useRef, useState } from 'react'

export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const el = ref.current!
    const read = () => setWidth(Math.floor(el.clientWidth))
    read()
    const observer = new ResizeObserver(read)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  return [ref, width] as const
}

/** Round tick values that cover the data, always including zero. */
export function ticks(min: number, max: number, count = 4): number[] {
  const lo = Math.min(0, min)
  const hi = Math.max(0, max)
  if (hi === lo) return [0, 1]
  const raw = (hi - lo) / count
  const power = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw)!
  const out: number[] = []
  for (let v = Math.floor(lo / step) * step; v < hi + step * 0.999; v += step) out.push(Math.round(v * 1000) / 1000)
  return out
}

/** Which positions get a label along the bottom, so that they never touch. */
export function spaced(count: number, width: number, gap = 84): number[] {
  const step = Math.max(1, Math.ceil(count / Math.max(1, Math.floor(width / gap))))
  return Array.from({ length: Math.ceil(count / step) }, (_, i) => i * step)
}
