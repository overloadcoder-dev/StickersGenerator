export default defineEventHandler((event) => {
  const { public: { siteURL } } = useRuntimeConfig(event)
  const routes = ['', 'generator/', 'batch/', 'guides/', 'about/', 'privacy/', 'terms/']
  setHeader(event, 'Content-Type', 'application/xml; charset=utf-8')
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${siteURL ? routes.map(route => `<url><loc>${new URL(route, siteURL + '/').href.replaceAll('&', '&amp;').replaceAll('<', '&lt;')}</loc></url>`).join('') : ''}</urlset>`
})
