export default defineEventHandler((event) => {
  const { public: { siteURL } } = useRuntimeConfig(event)
  setHeader(event, 'Content-Type', 'text/plain; charset=utf-8')
  return siteURL ? `User-agent: *\nAllow: /\nSitemap: ${siteURL}/sitemap.xml\n` : 'User-agent: *\nDisallow: /\n'
})
