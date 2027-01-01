import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { readFile } from 'node:fs/promises'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { extname, join, normalize } from 'node:path'

/** An error whose message may be shown to the caller. */
export class HttpError extends Error {
  status: number
  constructor(status: number, message: string) { super(message); this.status = status }
}
export interface Call { req: IncomingMessage; res: ServerResponse; url: URL; params: string[]; raw: Buffer; json: () => unknown }
type Handler = (c: Call) => unknown | Promise<unknown>
export type Route = [method: string, path: RegExp, handler: Handler]

const MAX_BODY = 256 * 1024
async function body(req: IncomingMessage) {
  const parts: Buffer[] = []
  let size = 0
  for await (const part of req) {
    size += (part as Buffer).length
    if (size > MAX_BODY) throw new HttpError(413, 'The request is too large.')
    parts.push(part as Buffer)
  }
  return Buffer.concat(parts)
}

/** One line of JSON per event, for any log collector. Phone numbers are shortened before they get here. */
export const log = (level: 'info' | 'warn' | 'error', message: string, fields: Record<string, unknown> = {}) => console.log(JSON.stringify({ at: new Date().toISOString(), level, message, ...fields }))
export const shortPhone = (p: string) => `${p.slice(0, 3)}…${p.slice(-3)}`

const types: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' }

export function serve(port: number, routes: Route[], folder: string) {
  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('X-Frame-Options', 'DENY')
    res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'")
    try {
      for (const [method, path, handler] of routes) {
        const m = req.method === method && path.exec(url.pathname)
        if (!m) continue
        const raw = method === 'GET' ? Buffer.alloc(0) : await body(req)
        const json = () => { try { return JSON.parse(raw.toString('utf8')) as unknown } catch { throw new HttpError(400, 'The request is not valid JSON.') } }
        const out = await handler({ req, res, url, params: m.slice(1), raw, json })
        if (res.writableEnded) return
        if (typeof out === 'string') return void res.writeHead(200, { 'Content-Type': 'text/plain' }).end(out)
        return void res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(out ?? { ok: true }))
      }
      if (req.method === 'GET') {
        const file = normalize(url.pathname === '/' ? '/index.html' : url.pathname)
        const type = types[extname(file)]
        const data = type && !file.includes('..') ? await readFile(join(folder, file)).catch(() => null) : null
        if (data) return void res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' }).end(data)
      }
      throw new HttpError(404, 'There is nothing at this address.')
    } catch (e) {
      const known = e instanceof HttpError
      if (!known) log('error', 'Request failed', { path: url.pathname, error: (e as Error).message })
      if (!res.headersSent) res.writeHead(known ? e.status : 500, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: known ? e.message : 'Something went wrong.' }))
    }
  })
  server.listen(port, () => log('info', 'Listening', { port }))
  const stop = () => server.close(() => process.exit(0))
  process.on('SIGTERM', stop)
  process.on('SIGINT', stop)
  return server
}

export const sign = (secret: string, data: string | Buffer) => `sha256=${createHmac('sha256', secret).update(data).digest('hex')}`
export function same(a: string | undefined, b: string) {
  const [x, y] = [Buffer.from(a ?? ''), Buffer.from(b)]
  return x.length === y.length && timingSafeEqual(x, y)
}
export function env(name: string, fallback?: string) {
  const v = process.env[name] || fallback
  if (v === undefined) { console.error(`The setting ${name} is missing. Run the setup step in the README first.`); process.exit(1) }
  return v
}
