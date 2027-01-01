// Reading what people write, without AI.

const SAME: Record<string, string> = { أ: 'ا', إ: 'ا', آ: 'ا', ٱ: 'ا', ى: 'ي', ة: 'ه', ؤ: 'و', ئ: 'ي', '،': ',', '٫': '.', '٬': ',', '’': "'" }

/** Evens out spelling, and remembers where every letter came from, so that findings can be highlighted in the original. */
export function fold(text: string): { s: string; at: number[] } {
  let s = ''
  const at: number[] = []
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (/[\u064b-\u0652\u0670\u0640\u200e\u200f]/.test(c)) continue
    const code = c.charCodeAt(0)
    const d = code >= 0x660 && code <= 0x669 ? String(code - 0x660) : code >= 0x6f0 && code <= 0x6f9 ? String(code - 0x6f0) : (SAME[c] ?? c.toLowerCase())
    s += d.length === 1 ? d : c
    at.push(i)
  }
  at.push(text.length)
  return { s, at }
}
export const plain = (text: string) => fold(text).s.replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/** Is this really something the person wrote? */
export const isQuote = (quote: string, text: string) => plain(quote).length > 1 && ` ${plain(text)} `.includes(plain(quote))

/** Where a quote stands in the original text. */
export function find(quote: string, text: string): [number, number] | null {
  const words = plain(quote).split(' ').map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const { s, at } = fold(text)
  const hit = new RegExp(words.join('[^\\p{L}\\p{N}]+'), 'u').exec(s)
  return hit && [at[hit.index], at[hit.index + hit[0].length - 1] + 1]
}

/** 01012345678, +20 10…, 0020…, ٠١٠…; other countries with their code. */
export function phone(raw: string): string | null {
  let d = fold(raw).s.replace(/[\s\-().]/g, '').replace(/^00/, '+')
  if (/^01[0125]\d{8}$/.test(d)) d = `+2${d}`
  if (/^20(1[0125]\d{8})$/.test(d)) d = `+${d}`
  return /^\+20/.test(d) ? (/^\+201[0125]\d{8}$/.test(d) ? d : null) : /^\+[1-9]\d{7,14}$/.test(d) ? d : null
}
