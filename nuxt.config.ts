import tailwindcss from '@tailwindcss/vite'

const baseURL = process.env.STICKER_BASE || '/'
const siteURL = (process.env.STICKER_SITE_URL || '').replace(/\/$/, '')

export default defineNuxtConfig({
  compatibilityDate: '2026-09-01',
  debug: false,
  telemetry: false,
  devtools: { enabled: false },
  css: ['~/assets/studio.css'],
  typescript: { strict: true },
  // Use one resolution for unctx in the Vite 8 server bundle.
  vite: { plugins: [tailwindcss()], ssr: { noExternal: ['unctx'] } },
  app: {
    baseURL,
    head: { htmlAttrs: { lang: 'en' }, link: [{ rel: 'icon', href: `${baseURL}brand/mark.svg` }] },
  },
  runtimeConfig: { public: { siteURL } },
  experimental: {
    defaults: { nuxtLink: { prefetchOn: { visibility: false, interaction: true } } },
  },
  nitro: {
    prerender: {
      crawlLinks: false,
      failOnError: true,
      routes: ['/', '/generator/', '/batch/', '/guides/', '/about/', '/privacy/', '/terms/', '/sitemap.xml', '/robots.txt'],
    },
  },
})
