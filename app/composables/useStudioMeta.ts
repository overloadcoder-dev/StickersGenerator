export function useStudioMeta(title: string, description: string, path: string) {
  const config = useRuntimeConfig()
  const site = config.public.siteURL
  const canonical = site ? new URL(path, site + '/').href : undefined
  useSeoMeta({
    title, description, ogTitle: title, ogDescription: description,
    ogType: 'website', ogUrl: canonical,
    ogImage: site ? new URL('examples/fox.webp', site + '/').href : undefined,
    robots: site ? 'index, follow' : 'noindex, nofollow',
  })
  if (canonical) useHead({ link: [{ rel: 'canonical', href: canonical }] })
}
