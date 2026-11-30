<script setup lang="ts">
import { ArrowUpRight, Menu, Moon, Sun, X } from 'lucide-vue-next'

const base = useRuntimeConfig().app.baseURL
const route = useRoute()
const dark = ref(false)
const open = ref(false)
const toggle = useTemplateRef<HTMLButtonElement>('menuToggle')
const links = [{ path: '/', label: 'Home' }, { path: '/generator/', label: 'Editor' }, { path: '/batch/', label: 'Batch' }, { path: '/guides/', label: 'Guides' }, { path: '/about/', label: 'About' }]

onMounted(() => {
  try {
    const theme = localStorage.getItem('sticker-studio-theme')
    if (theme === 'dark' || theme === 'light') document.documentElement.dataset.theme = theme
  } catch { /* Theme still works for this session. */ }
  dark.value = document.documentElement.dataset.theme === 'dark' || (!document.documentElement.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches)
})

function changeTheme() {
  dark.value = !dark.value
  const theme = dark.value ? 'dark' : 'light'
  document.documentElement.dataset.theme = theme
  try { localStorage.setItem('sticker-studio-theme', theme) } catch { /* Session only. */ }
}

function closeMenu() {
  open.value = false
  toggle.value?.focus()
}

watch(() => route.fullPath, () => { open.value = false })
</script>

<template>
  <a class="skip-link" href="#main">Skip to content</a>
  <header class="site-header" @keydown.esc="open && closeMenu()">
    <div class="shell header-inner">
      <NuxtLink class="wordmark" to="/">
        <img :src="base + 'brand/mark.svg'" alt="" width="37" height="37">
        <span>Sticker<span class="wordmark-accent"> Studio</span></span>
      </NuxtLink>
      <button ref="menuToggle" class="icon-button mobile-menu" type="button" :aria-expanded="open" aria-controls="site-navigation" :aria-label="open ? 'Close navigation' : 'Open navigation'" @click="open = !open">
        <X v-if="open" :size="21" /><Menu v-else :size="21" />
      </button>
      <nav id="site-navigation" class="site-nav" :class="{ 'is-open': open }" aria-label="Main navigation">
        <NuxtLink v-for="link in links" :key="link.path" :to="link.path" :aria-current="route.path.replace(/\/$/, '') === link.path.replace(/\/$/, '') ? 'page' : undefined">{{ link.label }}</NuxtLink>
      </nav>
      <div class="header-actions">
        <button class="icon-button theme-button" type="button" aria-label="Dark appearance" :aria-pressed="dark" @click="changeTheme">
          <Sun v-if="dark" :size="19" /><Moon v-else :size="19" />
        </button>
        <NuxtLink v-if="route.path.replace(/\/$/, '') !== '/generator'" class="button button-primary header-cta" to="/generator/">Open editor <ArrowUpRight :size="16" /></NuxtLink>
      </div>
    </div>
  </header>
  <main id="main" tabindex="-1">
    <slot />
  </main>
  <footer class="site-footer">
    <div class="shell footer-inner">
      <NuxtLink class="wordmark" to="/"><img :src="base + 'brand/mark.svg'" alt="" width="31" height="31"> Sticker Studio</NuxtLink>
      <nav aria-label="Footer navigation">
        <NuxtLink to="/guides/">Guides</NuxtLink>
        <NuxtLink to="/privacy/">Privacy</NuxtLink>
        <NuxtLink to="/terms/">Terms</NuxtLink>
      </nav>
    </div>
  </footer>
</template>
