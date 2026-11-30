<script setup lang="ts">
import { ArrowDown, ArrowRight, ArrowUpRight, Check, CirclePlay, Download, FileImage, ImagePlus, LoaderCircle, LockKeyhole, Settings2, UploadCloud, X } from 'lucide-vue-next'
import type { Tool } from './PhotoPreview.vue'
import { motionEnabled, motionProfiles, presetLabel, profileLink, staticProfiles } from '~/lib/config/studioProfiles'
import { PROCESSING_LIMITS } from '~/lib/config/processingLimits'
import { formatLabel, sizeLabel } from '~/lib/processing/media'
import type { CustomPreset, ProjectDraft } from '~/lib/utilities/projectStorage'

const route = useRoute()
const base = useRuntimeConfig().app.baseURL
const {
  mode, profile, photoPreset, motionPreset, mime, customWidth, customHeight, locked, size, flatten, reducePng, edits, dragEdits, canUndo, canRedo,
  updateEdits, undo, redo, resetEdits, setDimension, photo, clip, importing, importError, nextImport, remove, photoResults, motionResults,
  photoStage, motionStage, photoError, motionError, photoJob, motionJob, exportPhoto, exportMotion, cancel, status, start, end, fps, advanced,
  selectPreset, motionDurationLimit, trimIssue, motionQuickNote,
} = useStickerWorkspace('photo')
const picker = useTemplateRef<HTMLInputElement>('picker')
const exportPanel = useTemplateRef<HTMLElement>('exportPanel')
const toolbar = useTemplateRef<HTMLElement>('exportToolbar')
const toolbarVisible = ref(true)
const compactViewport = ref(false)
const dragging = ref(false)
const tool = ref<Tool>('frame')
const brush = ref(8)
const hardness = ref(100)
const opacity = ref(100)
const background = ref('checker')
const grid = ref(false)
const incoming = computed(() => mode.value === 'photo' ? photo.value : clip.value)
const running = computed(() => mode.value === 'photo' ? !!photoJob.value : !!motionJob.value)
const stage = computed(() => mode.value === 'photo' ? photoStage.value : motionStage.value)
const failure = computed(() => mode.value === 'photo' ? photoError.value : motionError.value)
const results = computed(() => mode.value === 'photo' ? (dragEdits.value ? [] : photoResults.value) : motionResults.value)
const resultSort = ref('settings')
const sortedResults = computed(() => resultSort.value === 'bytes' ? [...results.value].sort((a, b) => a.facts.bytes - b.facts.bytes) : results.value)
const smallest = computed(() => results.value.length > 1 ? Math.min(...results.value.map(result => result.facts.bytes)) : undefined)
const enabled = computed(() => mode.value === 'photo' || motionEnabled(profile.value))
const maxEnd = computed(() => clip.value?.info.duration ?? 3)
const guideLink = computed(() => profileLink(profile.value))
const motionFormats = motionProfiles.filter(motionEnabled)
const deferredFormats = motionProfiles.filter(item => !motionEnabled(item))
const sourceTypes = computed(() => mode.value === 'photo'
  ? `PNG, JPG, WebP, AVIF · up to ${sizeLabel(PROCESSING_LIMITS.staticMaxBytes)}`
  : `GIF, APNG, MP4, WebM · up to ${PROCESSING_LIMITS.maxDecodedDurationSeconds} s`)
const readyToExport = computed(() => !!incoming.value && enabled.value && !importing.value && !dragEdits.value && (mode.value !== 'animation' || !advanced.value || !trimIssue.value))
const exportHint = computed(() => {
  if (!enabled.value) return 'Choose an available preset to export.'
  if (importing.value) return 'Reading your file…'
  if (!incoming.value) return 'Add a file to enable export.'
  if (dragEdits.value) return 'Finish the current edit to export.'
  if (mode.value === 'animation' && advanced.value && trimIssue.value) return 'Adjust the trim range to export.'
  return ''
})
const presetValue = computed({
  get: () => mode.value === 'photo' ? photoPreset.value : motionPreset.value,
  set: (value: string) => { if (mode.value === 'photo') photoPreset.value = value; else motionPreset.value = value },
})
const actionLabel = computed(() => mode.value === 'photo' ? (results.value.length ? 'Regenerate sticker' : 'Generate sticker') : advanced.value ? 'Export trimmed clip' : (results.value.length ? 'Regenerate animation' : 'Generate animation'))
const availability = computed(() => profile.value.platform === 'WhatsApp' ? 'Animated WebP is paused while output verification is improved. The WhatsApp photo preset is available.' : 'Telegram VP9 export is unavailable until the browser encoder can verify the output.')

function select(file?: File) {
  if (file) void nextImport(async () => file)
}
function input(event: Event) {
  const field = event.target as HTMLInputElement
  select(field.files?.[0])
  field.value = ''
}
function dragOver(event: DragEvent) {
  if (!event.dataTransfer?.types.includes('Files')) return
  event.preventDefault()
  event.dataTransfer.dropEffect = 'copy'
  dragging.value = true
}
function drop(event: DragEvent) {
  dragging.value = false
  select(event.dataTransfer?.files?.[0])
}
function example(which: 'photo' | 'animation' | 'lemon') {
  void nextImport(async (signal) => {
    const name = which === 'photo' ? 'fox.png' : which === 'lemon' ? 'lemon.jpg' : 'orbit.gif'
    const response = await fetch(base + 'examples/' + name, { signal })
    if (!response.ok) throw new Error('The example could not load. Choose a file to continue.')
    return new File([await response.blob()], name)
  })
}
let appliedQuery: string | undefined
let intersection: IntersectionObserver | undefined
function updateViewport() {
  compactViewport.value = !!window.visualViewport && window.visualViewport.height < window.innerHeight * 0.74
}
function applyQuery(query: string) {
  if (query === appliedQuery) return
  appliedQuery = query
  const params = new URLSearchParams(query)
  const id = params.get('preset') || undefined
  const requestedMode = params.get('mode')
  if (requestedMode === 'animation' || (!requestedMode && motionProfiles.some(p => p.id === id))) {
    mode.value = 'animation'
    selectPreset('animation', id)
  } else if (requestedMode === 'photo' || id || ['fox', 'lemon'].includes(params.get('example') ?? '')) {
    mode.value = 'photo'
    selectPreset('photo', id)
  }
  if (params.get('example') === 'fox') example('photo')
  if (params.get('example') === 'lemon') example('lemon')
  if (params.get('example') === 'orbit') { mode.value = 'animation'; example('animation') }
}
onMounted(() => {
  applyQuery(window.location.search)
  intersection = new IntersectionObserver(([entry]) => { toolbarVisible.value = !!entry?.isIntersecting }, { threshold: 0.75 })
  if (toolbar.value) intersection.observe(toolbar.value)
  window.visualViewport?.addEventListener('resize', updateViewport)
  updateViewport()
})
onBeforeUnmount(() => {
  intersection?.disconnect()
  window.visualViewport?.removeEventListener('resize', updateViewport)
})
watch(() => route.fullPath, (path) => {
  if (import.meta.client) applyQuery(new URL(path, window.location.origin).search)
}, { flush: 'post' })

function submit() {
  if (mode.value === 'photo') void exportPhoto()
  else void exportMotion()
  jumpToExport()
}
function jumpToExport() {
  exportPanel.value?.focus({ preventScroll: true })
  exportPanel.value?.scrollIntoView({ block: 'start' })
}
async function removeSource() {
  remove(mode.value)
  await nextTick()
  sourceButton.value?.focus()
}
const sourceButton = useTemplateRef<HTMLButtonElement>('sourceButton')
function chooseMode(next: 'photo' | 'animation') {
  mode.value = next
  importError.value = ''
}
function changeDimension(axis: 'width' | 'height', event: Event) {
  const field = event.target as HTMLInputElement
  setDimension(axis, field.valueAsNumber)
  field.value = String(axis === 'width' ? customWidth.value : customHeight.value)
}
const n = (event: Event) => Number((event.target as HTMLInputElement).value)

const photoSettings = computed(() => ({
  width: customWidth.value, height: customHeight.value, mime: mime.value, locked: locked.value, flatten: flatten.value,
}))
const customSettings = computed(() => mode.value === 'photo' && profile.value.id === 'custom' ? photoSettings.value : undefined)

function applyPhotoSettings(settings: Omit<CustomPreset, 'id' | 'name'>) {
  customWidth.value = settings.width
  customHeight.value = settings.height
  locked.value = settings.locked
  flatten.value = settings.flatten
  if (profile.value.allowedFormats.includes(settings.mime)) mime.value = settings.mime
}

async function activatePreset(preset: CustomPreset) {
  mode.value = 'photo'
  selectPreset('photo', 'custom')
  await nextTick()
  applyPhotoSettings(preset)
}

function captureDraft(): ProjectDraft | undefined {
  const file = incoming.value?.file
  if (!file || importing.value || running.value || dragEdits.value) return
  const entry = { version: 1 as const, source: { blob: file.slice(0, file.size, file.type), name: file.name, lastModified: file.lastModified }, savedAt: Date.now() }
  return mode.value === 'photo'
    ? { ...entry, mode: 'photo', presetId: photoPreset.value, settings: photoSettings.value, edits: structuredClone(toRaw(edits.value)), reducePng: reducePng.value }
    : { ...entry, mode: 'animation', presetId: motionPreset.value, start: start.value, end: end.value, fps: fps.value, advanced: advanced.value }
}

async function restoreDraft(draft: ProjectDraft) {
  const file = new File([draft.source.blob], draft.source.name, { type: draft.source.blob.type, lastModified: draft.source.lastModified })
  await nextImport(async () => file)
  if ((draft.mode === 'photo' ? photo.value : clip.value)?.file !== file) throw new Error(importError.value || 'The saved source could not be restored.')
  selectPreset(draft.mode, draft.presetId)
  await nextTick()
  if (draft.mode === 'photo') {
    applyPhotoSettings(draft.settings)
    reducePng.value = draft.reducePng
    updateEdits(draft.edits)
  } else {
    start.value = draft.start
    end.value = draft.end
    fps.value = draft.fps
    advanced.value = draft.advanced
  }
  status.value = `Restored draft for ${file.name}.`
}
</script>

<template>
  <div class="workspace">
    <div class="workspace-top">
      <div class="mode-picker" role="group" aria-label="Editor mode">
        <button type="button" :aria-pressed="mode === 'photo'" @click="chooseMode('photo')"><FileImage :size="18" /> Photo sticker</button>
        <button type="button" :aria-pressed="mode === 'animation'" @click="chooseMode('animation')"><CirclePlay :size="18" /> Convert animation</button>
      </div>
      <span class="privacy-tag"><LockKeyhole :size="15" /> On-device processing</span>
      <button type="button" class="button button-secondary export-shortcut" @click="jumpToExport">{{ results.length ? 'View exports' : 'Export settings' }} <ArrowDown :size="16" /></button>
    </div>
    <div class="workspace-grid" :class="{ 'motion-workspace': mode === 'animation' }">
      <section class="editor-panel source-panel" aria-labelledby="source-heading">
        <div class="panel-heading source-heading">
          <UploadCloud :size="19" /><h2 id="source-heading">{{ incoming ? 'Source file' : 'Add a file' }}</h2>
          <ProjectControls :has-source="!!incoming" :busy="importing || running || !!dragEdits" :custom-settings="customSettings" :capture-draft="captureDraft" :restore-draft="restoreDraft" @preset="activatePreset" />
        </div>
        <input ref="picker" class="sr-only" type="file" tabindex="-1" aria-label="Choose a local file" accept=".png,.jpg,.jpeg,.webp,.avif,.gif,.apng,.mp4,.webm,image/png,image/jpeg,image/webp,image/avif,image/gif,image/apng,video/mp4,video/webm" @change="input">
        <div class="source-choices" :class="{ 'has-source': incoming }">
          <div v-if="incoming" class="file-chip">
            <span class="file-type-icon"><Check :size="16" aria-hidden="true" /></span>
            <span class="file-chip-info"><strong :title="incoming.file.name">{{ incoming.file.name }}</strong><small>{{ formatLabel(incoming.info.mime) }} · {{ sizeLabel(incoming.file.size) }}</small></span>
            <button type="button" class="icon-button" aria-label="Remove file" title="Remove file" @click="removeSource"><X :size="16" /></button>
          </div>
          <button ref="sourceButton" type="button" class="dropzone" :class="{ dragging, compact: incoming }" :aria-describedby="incoming ? undefined : 'supported-types'" :aria-busy="importing" @click="picker?.click()" @dragover="dragOver" @dragleave="dragging = false" @drop.prevent="drop">
            <span class="soft-icon"><LoaderCircle v-if="importing" class="loading-icon" :size="21" /><ImagePlus v-else :size="21" /></span>
            <strong>{{ importing ? 'Reading file…' : incoming ? 'Replace file' : 'Choose a file' }}</strong>
            <span v-if="!incoming">or drop it here</span>
          </button>
        </div>
        <p v-if="!incoming" id="supported-types" class="file-types">{{ sourceTypes }}</p>
        <p v-if="importError" class="inline-error" role="alert">{{ importError }}</p>
        <div v-if="!incoming" class="source-examples">
          <button type="button" class="text-button example-button" :disabled="importing" @click="example(mode)">Try the {{ mode === 'photo' ? 'fox' : 'animation' }} example <ArrowRight :size="15" /></button>
          <button v-if="mode === 'photo'" type="button" class="text-button example-button" :disabled="importing" @click="example('lemon')">Try the lemon photo <ArrowRight :size="15" /></button>
        </div>
      </section>

      <PhotoPreview
        v-if="mode === 'photo'" v-model:background="background" :source="photo?.source" :size="size" :edits="dragEdits || edits" :tool="tool" :brush="brush" :hardness="hardness" :opacity="opacity" :flatten="mime === 'image/jpeg' ? flatten : undefined" :margin="profile.safeMarginPixels || 0" :grid="grid" :can-undo="canUndo" :can-redo="canRedo" :destination="profile.platform"
        @edit="updateEdits" @cancel="dragEdits = undefined" @sample="updateEdits({ sampledColor: $event })" @undo="undo" @redo="redo" @toggle-guides="grid = !grid" @update:tool="tool = $event"
      />
      <LazyMotionPreview v-else v-model:start="start" v-model:end="end" :clip="clip" :advanced="advanced" />

      <section class="editor-panel destination-panel" aria-labelledby="destination-heading">
        <div class="panel-heading"><Settings2 :size="18" /><h2 id="destination-heading">Destination</h2></div>
        <StudioSelect v-model="presetValue" label="Platform preset" aria-describedby="preset-specs">
          <template v-if="mode === 'photo'">
            <optgroup v-for="kind in (['sticker', 'emoji'] as const)" :key="kind" :label="kind === 'sticker' ? 'Stickers' : 'Custom emoji'">
              <option v-for="item in staticProfiles.filter(p => p.assetKind === kind && p.id !== 'custom')" :key="item.id" :value="item.id">{{ presetLabel(item) }}</option>
            </optgroup>
            <optgroup label="Other"><option value="custom">Custom size</option></optgroup>
          </template>
          <template v-else>
            <optgroup label="Available to export"><option v-for="item in motionFormats" :key="item.id" :value="item.id">{{ presetLabel(item) }}</option></optgroup>
            <optgroup label="Unavailable to export"><option v-for="item in deferredFormats" :key="item.id" :value="item.id">{{ presetLabel(item) }} (unavailable)</option></optgroup>
          </template>
        </StudioSelect>
        <div id="preset-specs" class="preset-caption"><span>{{ size.width }} × {{ size.height }} px</span><span>{{ formatLabel(mode === 'photo' ? mime : profile.preferredFormat) }}</span><span v-if="profile.maxBytes">{{ profile.requirementStrength === 'required' ? 'Limit' : 'Target' }} {{ profile.byteComparison === '<' ? '<' : '≤' }} {{ sizeLabel(profile.maxBytes) }}</span></div>
        <p v-if="profile.userNotice" class="field-note">{{ profile.userNotice }}</p>
        <NuxtLink v-if="guideLink" class="text-link guide-link" :to="{ path: '/guides/', hash: '#' + profile.id }" target="_blank" rel="noopener">Import guide <ArrowUpRight :size="15" /><span class="sr-only">(opens in a new tab)</span></NuxtLink>
        <div v-if="profile.id === 'custom' && mode === 'photo'" class="custom-fields">
          <div class="field-pair">
            <label>Width (px)<input :value="customWidth" type="number" min="16" max="2048" @change="changeDimension('width', $event)"></label>
            <label>Height (px)<input :value="customHeight" type="number" min="16" max="2048" @change="changeDimension('height', $event)"></label>
          </div>
          <label class="check-row"><input v-model="locked" type="checkbox"> Lock aspect ratio</label>
          <button type="button" class="text-button" @click="customHeight = customWidth">Make square</button>
        </div>
      </section>

      <PhotoTools v-if="mode === 'photo'" v-model:tool="tool" v-model:brush="brush" v-model:hardness="hardness" v-model:opacity="opacity" :size="size" :edits="dragEdits || edits" :ready="!!photo" @edit="updateEdits" @draft="updateEdits($event, false)" @cancel="dragEdits = undefined" @reset="resetEdits" />
      <section v-else class="editor-panel tools-panel motion-controls" aria-labelledby="motion-settings">
        <div class="panel-heading"><Settings2 :size="18" /><h2 id="motion-settings">Animation settings</h2></div>
        <div class="tool-fields">
          <p v-if="!enabled" class="inline-error">{{ availability }}</p>
          <p v-else-if="!advanced" class="field-note">{{ motionQuickNote }}</p>
          <label class="check-row"><input v-model="advanced" type="checkbox" :disabled="!enabled"> Trim and export</label>
          <fieldset v-if="advanced" class="trim-fields" :disabled="!clip || !enabled">
            <legend class="sr-only">Trim range</legend>
            <div class="field-pair">
              <label>Start (s)<input v-model="start" type="number" min="0" :max="maxEnd" step=".001" :aria-invalid="!!trimIssue" aria-describedby="trim-note"></label>
              <label>End (s)<input v-model="end" type="number" min="0" :max="maxEnd" step=".001" :aria-invalid="!!trimIssue" aria-describedby="trim-note"></label>
            </div>
            <label class="range-label"><span>Target frame rate <strong>{{ fps }} FPS</strong></span><input type="range" min="6" :max="Math.min(profile.maxFps || 30, 30)" :value="fps" @input="fps = n($event)"></label>
            <p v-if="trimIssue" id="trim-note" class="inline-error" aria-live="polite">{{ trimIssue }}</p>
            <p v-else id="trim-note" class="field-note">Select up to {{ motionDurationLimit }} s. Higher FPS can increase file size.</p>
          </fieldset>
          <details v-if="enabled"><summary>Animation tools</summary><p class="field-note">The first export loads about 31 MiB of animation tools. You can cancel during loading or export.</p></details>
        </div>
      </section>
    </div>
    <section ref="exportPanel" class="editor-panel export-panel" :data-ready="readyToExport" aria-labelledby="export-heading" tabindex="-1">
      <div ref="exportToolbar" class="export-toolbar">
        <div class="export-intro"><span class="soft-icon"><Download :size="20" /></span><div><h2 id="export-heading">Export</h2><p>{{ profile.platform }} · {{ size.width }} × {{ size.height }} px</p></div></div>
        <div v-if="mode === 'photo'" class="export-form">
          <StudioSelect v-if="profile.allowedFormats.length > 1" v-model="mime" label="File format"><option v-for="format in profile.allowedFormats" :key="format" :value="format">{{ formatLabel(format) }}</option></StudioSelect>
          <span v-else class="export-format">{{ formatLabel(mime) }}</span>
          <label v-if="mime === 'image/jpeg'" class="check-row"><input v-model="flatten" type="color"> JPEG background</label>
          <label v-if="mime === 'image/png' && profile.maxBytes" class="check-row"><input v-model="reducePng" type="checkbox"> Reduce PNG colors if needed</label>
        </div>
        <div class="export-primary">
          <button v-if="running" type="button" class="button button-secondary" @click="cancel(mode)">Cancel export</button>
          <button v-else type="button" class="button button-primary" :disabled="!readyToExport" :aria-describedby="exportHint ? 'export-hint' : undefined" @click="submit">{{ actionLabel }} <ArrowRight :size="16" /></button>
          <p v-if="!running && exportHint" id="export-hint" class="field-note">{{ exportHint }}</p>
        </div>
      </div>
      <div v-if="running || failure" class="export-status">
        <p v-if="stage" role="status"><LoaderCircle :size="17" class="loading-icon" /> {{ stage }}</p>
        <p v-if="failure" class="inline-error" role="alert">{{ failure }}</p>
      </div>
      <div v-if="results.length > 1 || (mode === 'animation' && !advanced && results.length && !running)" class="result-options">
        <StudioSelect v-if="results.length > 1" v-model="resultSort" label="Sort exports">
          <option value="settings">Export settings</option><option value="bytes">Smallest file first</option>
        </StudioSelect>
        <button v-if="mode === 'animation' && !advanced && results.length < 3 && !running" type="button" class="button button-secondary" @click="exportMotion(true); jumpToExport()">{{ failure ? 'Retry alternatives' : 'Generate alternatives' }}</button>
      </div>
      <div v-if="results.length" class="export-results">
        <ExportResult v-for="output in sortedResults" :key="output.url" :output="output" :profile="profile" :smallest="smallest === output.facts.bytes" :original="mode === 'photo' ? photo?.url : undefined" />
      </div>
    </section>
    <div v-if="incoming && enabled && !toolbarVisible && !compactViewport" class="mobile-export">
      <button v-if="running" type="button" class="button button-secondary" @click="jumpToExport"><LoaderCircle class="loading-icon" :size="17" /> View export progress</button>
      <button v-else-if="results.length || failure" type="button" class="button button-primary" @click="jumpToExport">View export <ArrowDown :size="16" /></button>
      <button v-else type="button" class="button button-primary" :disabled="!readyToExport" @click="submit">Export {{ mode === 'photo' ? 'sticker' : 'animation' }} <ArrowRight :size="16" /></button>
    </div>
    <p class="sr-only" role="status">{{ status }}</p>
  </div>
</template>
