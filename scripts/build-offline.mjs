import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'

const output = new URL('../.output/public/', import.meta.url)
const routes = ['', 'generator/', 'batch/', 'guides/', 'about/', 'privacy/', 'terms/']
const entries = [...await readdir(new URL('_nuxt/', output), { recursive: true })]
const files = entries.filter(file => /\.(?:js|css|json|wasm|woff2)$/.test(file)).map(file => '_nuxt/' + file.replaceAll('\\', '/'))
files.push('brand/mark.svg', 'examples/fox.webp', 'examples/fox-440.webp', 'examples/fox.png', 'examples/lemon.jpg', 'examples/orbit.gif')
for (const route of routes) files.push(route + '_payload.json')

const revision = createHash('sha256')
for (const filename of [...files, ...routes.map(route => route + 'index.html')].sort()) {
  revision.update(filename)
  revision.update(await readFile(new URL(filename, output)))
}

const serviceWorker = `
const base = new URL(self.registration.scope)
const prefix = 'sticker-studio-offline:' + base.pathname + ':'
const cacheName = prefix + ${JSON.stringify(revision.digest('hex').slice(0, 16))}
const paths = ${JSON.stringify([...routes, ...files])}
const urls = new Set(paths.map(path => new URL(path, base).href))

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll([...urls].map(url => new Request(url, { cache: 'reload' }))))
    .catch(async error => { await caches.delete(cacheName); throw error }))
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys()
    await Promise.all(names.filter(name => name.startsWith(prefix) && name !== cacheName).map(name => caches.delete(name)))
    await self.clients.claim()
  })())
})

self.addEventListener('message', event => {
  if (event.data === 'apply-update') event.waitUntil(self.skipWaiting())
})

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return
  const url = new URL(event.request.url)
  url.search = ''
  if (!urls.has(url.href)) return
  event.respondWith(caches.match(url.href, { cacheName }).then(response => response || fetch(event.request)))
})
`
await writeFile(new URL('sticker-offline.js', output), serviceWorker)
