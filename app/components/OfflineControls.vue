<script setup lang="ts">
const base = useRuntimeConfig().app.baseURL
const registration = shallowRef<ServiceWorkerRegistration>()
const state = ref<'disabled' | 'loading' | 'enabled' | 'update' | 'unavailable'>('unavailable')
const notice = ref('')
let observer: AbortController | undefined

function refresh() {
  const item = registration.value
  if (!item) { state.value = 'disabled'; return }
  if (item.waiting) state.value = 'update'
  else if (item.active) state.value = 'enabled'
  else if (item.installing) state.value = 'loading'
  else state.value = 'disabled'
}

function observe(item: ServiceWorkerRegistration) {
  observer?.abort()
  observer = new AbortController()
  const { signal } = observer
  registration.value = item
  const watchInstall = () => {
    item.installing?.addEventListener('statechange', () => {
      refresh()
      if (!item.active && !item.waiting && !item.installing) notice.value = 'The offline files could not be saved. Try again when your connection is stable.'
    }, { signal })
    refresh()
  }
  item.addEventListener('updatefound', watchInstall, { signal })
  navigator.serviceWorker.addEventListener('controllerchange', refresh, { signal })
  watchInstall()
}

onMounted(async () => {
  if (import.meta.dev || !('serviceWorker' in navigator)) return
  try {
    const item = await navigator.serviceWorker.getRegistration(base)
    const exactScope = item?.scope === new URL(base, location.origin).href
    const script = (item?.installing || item?.waiting || item?.active)?.scriptURL
    if (item && exactScope && script === new URL(base + 'sticker-offline.js', location.origin).href) {
      observe(item)
      void item.update().catch(() => {})
    } else if (item && exactScope) {
      notice.value = 'Another offline installation already uses this site scope.'
    } else state.value = 'disabled'
  } catch {
    notice.value = 'Offline storage is unavailable in this browser.'
  }
})

async function enable() {
  state.value = 'loading'
  notice.value = ''
  try {
    const item = await navigator.serviceWorker.register(base + 'sticker-offline.js', { scope: base, updateViaCache: 'none' })
    observe(item)
  } catch {
    state.value = 'disabled'
    notice.value = 'Offline access could not be enabled. Check your connection or browser settings and try again.'
  }
}

async function removeOffline() {
  const item = registration.value
  if (!item) return
  state.value = 'loading'
  try {
    const prefix = 'sticker-studio-offline:' + new URL(item.scope).pathname + ':'
    await item.unregister()
    await Promise.all((await caches.keys()).filter(name => name.startsWith(prefix)).map(name => caches.delete(name)))
    observer?.abort()
    registration.value = undefined
    state.value = 'disabled'
    notice.value = 'Offline app files removed.'
  } catch {
    refresh()
    notice.value = 'The offline files could not be removed. Try again or clear this site’s browser data.'
  }
}

function applyUpdate() {
  if (!registration.value?.waiting) return
  navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true })
  registration.value.waiting.postMessage('apply-update')
}

onBeforeUnmount(() => observer?.abort())
</script>

<template>
  <section class="dialog-section" aria-labelledby="offline-heading">
    <h3 id="offline-heading">Offline access</h3>
    <p class="field-note">Save the photo editor, batch tools, guides, and examples on this device. Animation tools still need a connection if they are outside the browser’s normal cache.</p>
    <div v-if="state !== 'unavailable'" class="dialog-actions">
      <button v-if="state === 'disabled' || state === 'loading'" type="button" class="button button-secondary" :disabled="state === 'loading'" @click="enable">{{ state === 'loading' ? 'Saving app files…' : 'Enable offline access' }}</button>
      <button v-if="state === 'update'" type="button" class="button button-secondary" @click="applyUpdate">Apply update and reload</button>
      <button v-if="state === 'update' || state === 'enabled'" type="button" class="text-button" @click="removeOffline">Remove offline files</button>
    </div>
    <p class="field-note" role="status">{{ notice || (state === 'enabled' ? 'Ready for offline photo editing.' : state === 'unavailable' ? 'Available on the published build in supported browsers.' : state === 'update' ? 'A new version is ready. Save any current work before reloading.' : '') }}</p>
  </section>
</template>
