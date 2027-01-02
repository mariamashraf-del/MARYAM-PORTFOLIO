// Shows dist/ at http://localhost:4173
import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('./dist/', import.meta.url))
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.mp4': 'video/mp4' }
export const server = createServer((request, response) => {
  let path
  try { path = normalize(decodeURIComponent(new URL(request.url, 'http://x').pathname)) } catch { path = '/404.html' }
  let file = join(root, path)
  if (file.startsWith(root) && existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html')
  const found = file.startsWith(root) && existsSync(file)
  if (!found) file = join(root, '404.html')
  response.writeHead(found ? 200 : 404, { 'content-type': types[extname(file)] ?? 'application/octet-stream' })
  createReadStream(file).pipe(response)
}).listen(Number(process.env.PORT ?? 4173), '127.0.0.1', () => console.log(`http://localhost:${server.address().port}`))
