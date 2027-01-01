import { createHmac, timingSafeEqual } from 'node:crypto'

/** Worth trying again, perhaps not before a certain time. */
export class Later extends Error { after?: number; constructor(m: string, after?: number) { super(m); this.after = after } }
/** Trying again would give the same answer. */
export class Refused extends Error {}

export async function call(method: string, url: string, token: string, body?: unknown, timeout = 15_000): Promise<any> {
  let r: Response
  try { r = await fetch(url, { method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(timeout) }) } catch (e) { throw new Later((e as Error).name) }
  if (r.status === 429 || r.status >= 500) throw new Later(`status ${r.status}`, Number(r.headers.get('retry-after')) || undefined)
  const text = await r.text()
  if (!r.ok) throw new Refused(`status ${r.status}: ${text.slice(0, 200)}`)
  try { return text ? JSON.parse(text) : {} } catch { throw new Later('The answer was not JSON.') }
}
export const hmac = (secret: string, text: string, as: 'hex' | 'base64') => createHmac('sha256', secret).update(text).digest(as)
export const same = (a: string, b: string | undefined) => { const [x, y] = [Buffer.from(a), Buffer.from(b ?? '')]; return x.length === y.length && timingSafeEqual(x, y) }
