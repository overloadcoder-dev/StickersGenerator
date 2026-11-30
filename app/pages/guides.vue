<script setup lang="ts">
import { ArrowRight, ArrowUpRight, Search, X } from 'lucide-vue-next'
import { motionEnabled, motionProfiles, profileLink, staticProfiles } from '~/lib/config/studioProfiles'
import type { PlatformProfile } from '~/lib/config/platformProfiles'
import { formatLabel, sizeLabel } from '~/lib/processing/media'

useStudioMeta('Platform guides — Sticker Studio', 'Find the right sticker or emoji export and learn where to import it in your chat app.', 'guides/')

const query = ref('')
const filter = ref('all')
const ready = ref(false)
const searchInput = useTemplateRef<HTMLInputElement>('searchInput')
onMounted(() => { ready.value = true })
const groups = [
  { id: 'photo-presets', name: 'Photos and illustrations', items: staticProfiles },
  { id: 'animation-presets', name: 'Animations and clips', items: motionProfiles },
]
const destination = {
  WhatsApp: { device: 'Android or iPhone', steps: 'Use a compatible sticker-pack app to import the WebP. WhatsApp’s built-in sticker creator also accepts gallery photos, which it can reprocess.' },
  Telegram: { device: 'Telegram on mobile or desktop', steps: 'Open @Stickers, create or select a video or static sticker pack, upload the matching file, and assign an emoji before publishing.' },
  Slack: { device: 'Slack on desktop or iPhone', steps: 'On desktop, choose Add Emoji in the emoji picker. On iPhone, enter a new name in the picker and select the option to add it. Workspace owners can restrict uploads.' },
  'Discord emoji': { device: 'Discord on desktop or web', steps: 'Open Server Settings, select Emoji, and upload the file. You need permission to create expressions, and the server needs a free emoji slot.' },
  'Discord sticker': { device: 'Discord on desktop or web', steps: 'Open Server Settings, select Stickers, and upload the file. Assign a matching emoji. You need upload permission and an available sticker slot.' },
  Signal: { device: 'Signal Desktop linked to a phone', steps: 'Open File → Create/Upload Sticker Pack. Add the file, pick an emoji for it, and name the pack before uploading.' },
  'Google Chat': { device: 'Google Chat or Gmail on a computer', steps: 'In a conversation, open the emoji picker and choose Create, then upload the image. Use a work or school account with custom emoji enabled.' },
  WeChat: { device: 'WeChat mobile app or creator portal', steps: 'Test the GIF in personal favorites first. Check the creator portal separately for pack submission requirements.' },
  Custom: { device: '', steps: 'Choose a format and size that match your destination’s import requirements.' },
}

function importRoute(item: PlatformProfile) {
  if (item.platform === 'Discord') return destination[`Discord ${item.assetKind}`]
  if (item.id === 'telegram-static-emoji' || item.id === 'telegram-video-emoji') return {
    device: 'Telegram on mobile or desktop',
    steps: 'Open @Stickers and choose a custom emoji set. Telegram’s creator guide lists Premium for adding and using custom sets.',
  }
  return destination[item.platform as keyof typeof destination]
}

const canExport = (item: PlatformProfile) => item.motion === 'static' || motionEnabled(item)
const isCompatibility = (item: PlatformProfile) => item.requirementStrength === 'unverified' && item.id !== 'custom'
const availability = (item: PlatformProfile) => !canExport(item) ? 'Export unavailable' : isCompatibility(item) ? 'Compatibility preset' : 'Export available'
const assetLabel = (item: PlatformProfile) => item.id === 'custom' ? 'Custom size' : `${item.motion === 'static' ? 'Static' : 'Animated'} ${item.assetKind === 'emoji' ? 'custom emoji' : 'sticker'}`
const optionTitle = (item: PlatformProfile) => item.id === 'custom' ? 'Custom size' : `${item.platform} ${assetLabel(item).toLowerCase()}`
const visibleGroups = computed(() => {
  const tokens = query.value.trim().toLowerCase().split(/\s+/).filter(Boolean)
  return groups.map(group => ({
    ...group,
    items: group.items.filter(item => {
      if (filter.value !== 'all' && (item.id === 'custom' || item.assetKind !== filter.value)) return false
      const searchable = [item.platform, assetLabel(item), group.name, item.id, ...item.allowedFormats.map(formatLabel), importRoute(item)?.device].join(' ').toLowerCase()
      return tokens.every(token => searchable.includes(token))
    }),
  })).filter(group => group.items.length)
})
const resultCount = computed(() => visibleGroups.value.reduce((sum, group) => sum + group.items.length, 0))

function clearFilters() {
  query.value = ''
  filter.value = 'all'
  searchInput.value?.focus()
}
</script>

<template>
  <section class="shell content-page">
    <h1>Platform guides</h1>
    <p>Find the format for your sticker or emoji and see where to import it. Your app’s permissions, version, and pack rules can affect acceptance.</p>

    <form class="guide-filter" role="search" aria-label="Platform guides" @submit.prevent>
      <label class="guide-search">
        <span>Search guides</span>
        <span class="guide-search-control">
          <Search :size="17" aria-hidden="true" />
          <input ref="searchInput" v-model="query" type="search" placeholder="Platform or format" autocomplete="off" :disabled="!ready">
        </span>
      </label>
      <StudioSelect v-model="filter" label="Asset type" :disabled="!ready">
        <option value="all">All assets</option>
        <option value="sticker">Stickers</option>
        <option value="emoji">Custom emoji</option>
      </StudioSelect>
      <button v-if="query || filter !== 'all'" type="button" class="button button-secondary" @click="clearFilters">
        <X :size="16" aria-hidden="true" /> Clear filters
      </button>
    </form>
    <p class="guide-count" role="status">{{ resultCount }} {{ resultCount === 1 ? 'preset' : 'presets' }}</p>
    <p v-if="!resultCount" class="guide-empty">No guides match your filters. Try a platform name or a format such as GIF.</p>

    <nav v-if="visibleGroups.length > 1" class="guide-nav" aria-label="Guide sections">
      <a v-for="group in visibleGroups" :key="group.id" class="button button-secondary" :href="'#' + group.id">{{ group.name }}</a>
    </nav>
    <section v-for="group in visibleGroups" :key="group.id" class="mt-9" :aria-labelledby="group.id">
      <h2 :id="group.id" class="text-2xl tracking-tight">{{ group.name }}</h2>
      <div class="guide-grid">
        <article v-for="item in group.items" :id="item.id" :key="item.id" class="guide-card">
          <header class="guide-title">
            <h3>{{ item.id === 'custom' ? 'Custom size' : item.platform }}</h3>
            <p v-if="item.id !== 'custom'">{{ assetLabel(item) }}</p>
          </header>
          <p v-if="!canExport(item) || isCompatibility(item)" class="guide-availability" :class="{ unavailable: !canExport(item) }">{{ availability(item) }}</p>
          <p class="guide-output">
            <strong>{{ canExport(item) ? 'Studio output' : 'Platform format' }}</strong>
            <span><template v-if="item.id !== 'custom'">{{ item.outputWidth }} × {{ item.outputHeight }} px · </template>{{ item.allowedFormats.map(formatLabel).join(' / ') }}</span>
          </p>
          <p v-if="item.maxBytes || item.maxFrames || item.maxDurationSeconds" class="field-note">
            <template v-if="item.maxBytes">{{ item.requirementStrength === 'required' ? 'File limit' : 'File target' }} {{ item.byteComparison === '<' ? '<' : '≤' }} {{ sizeLabel(item.maxBytes) }}. </template>
            <template v-if="item.maxFrames">Up to {{ item.maxFrames }} frames. </template>
            <template v-if="item.maxDurationSeconds">Up to {{ item.maxDurationSeconds }} seconds.</template>
          </p>
          <p v-if="importRoute(item)?.device" class="guide-device">{{ importRoute(item)?.device }}</p>
          <p>{{ importRoute(item)?.steps }}</p>
          <p v-if="item.userNotice" class="field-note">{{ item.userNotice }}</p>
          <div class="guide-actions">
            <NuxtLink v-if="canExport(item)" class="text-link" :to="{ path: '/generator/', query: { preset: item.id, mode: item.motion === 'animated' ? 'animation' : 'photo' } }">Open preset<span class="sr-only"> for {{ optionTitle(item) }}</span> <ArrowRight :size="16" aria-hidden="true" /></NuxtLink>
            <a v-if="profileLink(item)" class="text-link" :href="profileLink(item)">Platform instructions<span class="sr-only"> for {{ optionTitle(item) }}</span> <ArrowUpRight :size="15" aria-hidden="true" /></a>
          </div>
        </article>
      </div>
    </section>
  </section>
</template>

<style scoped>
.guide-filter {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 11rem) auto;
  max-width: 46rem;
  align-items: end;
  gap: .65rem;
  margin-top: 1.5rem;
}
.guide-search {
  display: grid;
  min-width: 0;
  gap: 5px;
  color: var(--muted);
  font-size: .79rem;
  font-weight: 650;
}
.guide-search-control {
  position: relative;
}
.guide-search-control svg {
  position: absolute;
  inset-inline-start: .7rem;
  top: 50%;
  transform: translateY(-50%);
  pointer-events: none;
}
.guide-search input {
  width: 100%;
  min-height: 44px;
  padding: .45rem .6rem .45rem 2.2rem;
  border: 1px solid var(--strong-line);
  border-radius: 9px;
  background: var(--surface);
  color: var(--ink);
  font-size: 1rem;
}
.guide-count {
  font-size: .85rem;
  color: var(--muted);
}
.guide-empty {
  border: 1px dashed var(--strong-line);
  border-radius: 12px;
  padding: 1rem;
}
.guide-card {
  min-width: 0;
  overflow-wrap: anywhere;
  grid-template-rows: auto;
  gap: .6rem;
}
.guide-title h3 {
  font-size: 1.2rem;
  letter-spacing: -.025em;
}
.guide-title p, .guide-card .guide-device {
  font-size: .8rem;
  font-weight: 700;
}
.guide-card .guide-availability {
  justify-self: start;
  border: 1px solid var(--strong-line);
  border-radius: .35rem;
  padding: .1rem .4rem;
  color: var(--muted);
  font-size: .77rem;
  font-weight: 700;
}
.guide-card .unavailable {
  color: var(--warning);
}
.guide-output {
  display: grid;
  font-size: .9rem;
}
.guide-card .guide-output strong, .guide-card .guide-device {
  color: var(--ink);
}
.guide-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0 .85rem;
}
.guide-actions .text-link {
  min-height: 44px;
}
@media (max-width: 520px) {
  .guide-filter {
    grid-template-columns: minmax(0, 1fr) auto;
  }
  .guide-search {
    grid-column: 1 / -1;
  }
}
</style>
