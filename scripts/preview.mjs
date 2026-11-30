import { createServer } from 'node:http'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../.output/public', import.meta.url))
const base = process.env.STICKER_BASE || '/'
const port = Number(process.env.PORT || 4173)
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.xml': 'application/xml', '.txt': 'text/plain', '.svg': 'image/svg+xml', '.png': 'image/png', '.gif': 'image/gif', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2' }

createServer(async (request, response) => {
  let relative
  let search
  try {
    const url = new URL(request.url, 'http://localhost')
    relative = decodeURIComponent(url.pathname)
    search = url.search
  } catch {
    response.writeHead(400).end()
    return
  }
  let path = relative.startsWith(base) ? resolve(root, './' + relative.slice(base.length)) : ''
  if (path !== root && !path.startsWith(root + sep)) path = ''
  let status = 200
  try {
    const info = await stat(path)
    if (info.isDirectory()) {
      if (!relative.endsWith('/')) { response.writeHead(308, { Location: relative + '/' + search }).end(); return }
      path = resolve(path, 'index.html')
      await stat(path)
    }
  } catch {
    status = 404
    path = resolve(root, '404.html')
  }
  const headers = {
    'Content-Type': types[extname(path)] || 'application/octet-stream',
    'Cache-Control': /^_nuxt\/[^/]+\.(?:js|css|wasm|woff2)$/.test(relative.slice(base.length)) && status === 200
      ? 'public, max-age=31536000, immutable' : 'no-cache',
  }
  if (process.env.STICKER_PREVIEW_CSP === '1') {
    headers['Content-Security-Policy'] = "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; connect-src 'self' blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'self'"
  }
  response.writeHead(status, headers)
  if (request.method === 'HEAD') { response.end(); return }
  createReadStream(path).on('error', () => response.end()).pipe(response)
}).listen(port, '127.0.0.1', () => console.log(`Sticker Studio preview at http://127.0.0.1:${port}${base}`))
