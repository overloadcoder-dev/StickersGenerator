<script setup lang="ts">
import { Clapperboard, LockKeyhole, Play, SkipBack, SkipForward, Square } from 'lucide-vue-next'
import type { MotionClip } from '~/composables/useStickerWorkspace'

const props = defineProps<{ clip?: MotionClip; advanced: boolean }>()
const start = defineModel<number | string>('start', { required: true })
const end = defineModel<number | string>('end', { required: true })
const video = useTemplateRef<HTMLVideoElement>('video')
const preview = useTemplateRef<HTMLCanvasElement>('preview')
const sourcePlaying = ref(false)
const selectionPlaying = ref(false)
const playhead = ref(0)
const decodedImage = ref(false)
const displayingFrame = ref(false)
const thumbnails = shallowRef<Record<number, string>>({})
let decoder: ImageDecoder | undefined
let playback = 0
let paintGeneration = 0
let paintedIndex = -1
const duration = computed(() => props.clip?.info.duration ?? 0)
const frameStarts = computed(() => {
  let time = 0
  return (props.clip?.info.frameDelays ?? []).map(delay => {
    const current = time
    time += delay
    return current
  })
})
const activeFrame = computed(() => frameStarts.value.findLastIndex(time => time <= playhead.value + 1e-9))
const marks = computed(() => {
  const frames = frameStarts.value
  if (frames.length) {
    const count = Math.min(frames.length, 6)
    return Array.from({ length: count }, (_, i) => {
      const index = Math.round(i * (frames.length - 1) / Math.max(1, count - 1))
      return { index, time: frames[index]!, name: `Frame ${index + 1}` }
    })
  }
  return Array.from({ length: 6 }, (_, index) => {
    const time = duration.value * index / 6
    return { index, time, name: `${time.toFixed(2)} seconds` }
  })
})
const max = computed(() => Math.ceil(duration.value * 1000) / 1000)
const validSelection = computed(() => typeof start.value === 'number' && typeof end.value === 'number' &&
  start.value >= 0 && end.value > start.value && end.value <= duration.value + .001)
const canPreviewSelection = computed(() => validSelection.value && (props.clip?.info.video || decodedImage.value))
const roundTime = (value: number) => Math.round(value * 1000) / 1000
const inBounds = (value: number) => Math.max(0, Math.min(duration.value, value))
const cssSelection = computed(() => {
  const from = inBounds(Number(start.value)) / duration.value * 100
  const to = inBounds(Number(end.value)) / duration.value * 100
  return { left: `${from}%`, width: `${Math.max(0, to - from)}%` }
})

async function paintImageFrame(index: number) {
  const reader = decoder
  if (!reader || index < 0 || index === paintedIndex) return
  const generation = ++paintGeneration
  paintedIndex = index
  try {
    const { image } = await reader.decode({ frameIndex: index })
    try {
      const canvas = preview.value
      if (!canvas || generation !== paintGeneration) return
      canvas.width = image.displayWidth
      canvas.height = image.displayHeight
      canvas.getContext('2d')!.drawImage(image, 0, 0)
      displayingFrame.value = true
    } finally { image.close() }
  } catch {
    if (generation === paintGeneration) {
      displayingFrame.value = false
      paintedIndex = -1
    }
  }
}

function capture(source: CanvasImageSource, width: number, height: number) {
  const canvas = document.createElement('canvas')
  const scale = 80 / Math.max(width, height)
  canvas.width = Math.max(1, Math.round(width * scale))
  canvas.height = Math.max(1, Math.round(height * scale))
  canvas.getContext('2d')!.drawImage(source, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/png')
}

function waitForMedia(element: HTMLVideoElement, event: 'loadeddata' | 'seeked', signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted()
    const listeners = new AbortController()
    const finish = (error?: unknown) => {
      listeners.abort()
      if (error) reject(error)
      else resolve()
    }
    const options = { once: true, signal: listeners.signal }
    element.addEventListener(event, () => finish(), options)
    element.addEventListener('error', () => finish(new Error('The clip frame is unavailable.')), options)
    signal.addEventListener('abort', () => finish(signal.reason), options)
  })
}

async function prepareVideoStrip(clip: MotionClip, signal: AbortSignal) {
  const source = document.createElement('video')
  source.preload = 'auto'
  source.muted = true
  source.playsInline = true
  try {
    const loaded = waitForMedia(source, 'loadeddata', signal)
    source.src = clip.url
    await loaded
    for (const mark of marks.value) {
      signal.throwIfAborted()
      if (mark.time !== source.currentTime) {
        const sought = waitForMedia(source, 'seeked', signal)
        source.currentTime = mark.time
        await sought
      }
      signal.throwIfAborted()
      thumbnails.value = { ...thumbnails.value, [mark.index]: capture(source, source.videoWidth, source.videoHeight) }
    }
  } finally {
    source.removeAttribute('src')
    source.load()
  }
}

async function prepareImageStrip(clip: MotionClip, signal: AbortSignal) {
  const type = clip.info.mime === 'image/apng' ? 'image/png' : clip.info.mime
  if (typeof ImageDecoder !== 'function' || !await ImageDecoder.isTypeSupported(type)) return
  const data = await clip.file.arrayBuffer()
  signal.throwIfAborted()
  const width = clip.info.width ?? 360
  const height = clip.info.height ?? 360
  const scale = Math.min(1, 540 / Math.max(width, height))
  const reader = new ImageDecoder({
    data, type, preferAnimation: true,
    desiredWidth: Math.max(1, Math.round(width * scale)),
    desiredHeight: Math.max(1, Math.round(height * scale)),
  })
  const release = () => { reader.close() }
  signal.addEventListener('abort', release, { once: true })
  try {
    await reader.tracks.ready
    signal.throwIfAborted()
    if (reader.tracks.selectedTrack?.frameCount !== frameStarts.value.length) return
    decoder = reader
    decodedImage.value = true
    await paintImageFrame(activeFrame.value)
    for (const mark of marks.value) {
      signal.throwIfAborted()
      const { image } = await reader.decode({ frameIndex: mark.index })
      try {
        signal.throwIfAborted()
        thumbnails.value = { ...thumbnails.value, [mark.index]: capture(image, image.displayWidth, image.displayHeight) }
      } finally { image.close() }
    }
  } finally {
    if (decoder !== reader && !signal.aborted) {
      signal.removeEventListener('abort', release)
      reader.close()
    }
  }
}

function stopSelection() {
  selectionPlaying.value = false
  if (playback) cancelAnimationFrame(playback)
  playback = 0
  video.value?.pause()
}

function seek(seconds: number) {
  stopSelection()
  sourcePlaying.value = false
  playhead.value = inBounds(seconds)
  if (video.value) video.value.currentTime = playhead.value
  else void paintImageFrame(activeFrame.value)
}

function stepFrame(direction: number) {
  const times = frameStarts.value
  const index = Math.max(0, Math.min(times.length - 1, activeFrame.value + direction))
  seek(times[index] ?? 0)
}

function setTrimEdge(edge: 'start' | 'end', event: Event) {
  const input = event.currentTarget as HTMLInputElement
  const value = inBounds(input.valueAsNumber)
  if (edge === 'start') start.value = roundTime(value)
  else end.value = roundTime(value)
  seek(value)
}

async function previewSelection() {
  if (selectionPlaying.value) { stopSelection(); return }
  if (!canPreviewSelection.value) return
  const from = Number(start.value)
  const to = Math.min(Number(end.value), duration.value)
  seek(from)
  selectionPlaying.value = true
  const player = video.value
  if (player) {
    try { await player.play() } catch { stopSelection(); return }
    if (!selectionPlaying.value) { player.pause(); return }
  }
  const epoch = performance.now()
  const tick = (now: number) => {
    const position = player ? player.currentTime : from + (now - epoch) / 1000
    if (position >= to || player?.ended) { seek(to); return }
    playhead.value = position
    if (!player) void paintImageFrame(activeFrame.value)
    playback = requestAnimationFrame(tick)
  }
  playback = requestAnimationFrame(tick)
}

function toggleSource() {
  stopSelection()
  sourcePlaying.value = !sourcePlaying.value
  if (!sourcePlaying.value && props.advanced) {
    paintedIndex = -1
    void paintImageFrame(activeFrame.value)
  }
}

watch(() => props.clip, () => {
  stopSelection()
  sourcePlaying.value = false
  playhead.value = 0
})
watch([() => props.clip, () => props.advanced], ([clip, advanced], _, onCleanup) => {
  const operation = new AbortController()
  onCleanup(() => operation.abort())
  stopSelection()
  sourcePlaying.value = false
  decoder = undefined
  decodedImage.value = false
  displayingFrame.value = false
  paintedIndex = -1
  paintGeneration++
  thumbnails.value = {}
  if (!clip || !advanced || !duration.value) return
  if (clip.info.video) {
    void prepareVideoStrip(clip, AbortSignal.any([operation.signal, AbortSignal.timeout(8000)])).catch(() => undefined)
  } else {
    void prepareImageStrip(clip, operation.signal).catch(() => undefined)
  }
}, { flush: 'post', immediate: true })
watch([start, end], () => { if (selectionPlaying.value) stopSelection() })
onBeforeUnmount(() => stopSelection())
</script>

<template>
  <section class="editor-panel preview-panel" aria-labelledby="motion-preview">
    <header class="preview-header">
      <div>
        <h2 id="motion-preview">Clip preview</h2>
        <p v-if="clip">{{ clip.info.width }} × {{ clip.info.height }} px · {{ duration.toFixed(2) }} s<template v-if="clip.info.frames"> · {{ clip.info.frames }} frames</template></p>
        <p v-else>Add a GIF or a short clip</p>
      </div>
    </header>
    <div class="canvas-worktop motion-worktop">
      <video
        v-if="clip?.info.video" :key="clip.url" ref="video" :src="clip.url" playsinline muted controls preload="metadata" aria-label="Source clip preview"
        @timeupdate="playhead = video?.currentTime ?? 0"
      ></video>
      <div v-else-if="clip" class="motion-image checkerboard">
        <canvas v-show="advanced && displayingFrame && !sourcePlaying" ref="preview" aria-label="Current source frame"></canvas>
        <img v-if="sourcePlaying || !advanced || !displayingFrame" :src="sourcePlaying ? clip.url : clip.poster" :alt="sourcePlaying ? 'Playing source animation' : 'Still frame from source animation'">
        <button type="button" class="button button-secondary" @click="toggleSource"><Square v-if="sourcePlaying" :size="16" /><Play v-else :size="16" />{{ sourcePlaying ? 'Stop preview' : 'Play source' }}</button>
      </div>
      <div v-else class="canvas-empty checkerboard"><span class="soft-icon"><Clapperboard :size="28" /></span><strong>Your animation goes here</strong><span>Add a file to preview it.</span></div>
    </div>
    <div v-if="clip && advanced && duration" class="motion-timeline">
      <div class="motion-timeline-heading">
        <h3>Source timeline</h3>
        <output>{{ playhead.toFixed(3) }} s<template v-if="activeFrame >= 0"> · Frame {{ activeFrame + 1 }} of {{ frameStarts.length }}</template></output>
      </div>
      <div class="motion-filmstrip" role="group" aria-label="Jump to source position">
        <button v-for="mark in marks" :key="mark.index" type="button" :aria-label="`Jump to ${mark.name} at ${mark.time.toFixed(2)} s`" @click="seek(mark.time)">
          <img v-if="thumbnails[mark.index]" :src="thumbnails[mark.index]" alt="">
          <span>{{ mark.time.toFixed(2) }} s</span>
        </button>
      </div>
      <div v-if="validSelection" class="motion-selection" aria-hidden="true"><span :style="cssSelection"></span></div>
      <div class="motion-handles">
        <label><span>Playhead</span><input aria-label="Playhead" type="range" min="0" :max="max" step=".001" :value="roundTime(playhead)" @input="seek(($event.target as HTMLInputElement).valueAsNumber)"></label>
        <label><span>Trim start</span><input aria-label="Trim start handle" type="range" min="0" :max="max" step=".001" :value="start" @input="setTrimEdge('start', $event)"></label>
        <label><span>Trim end</span><input aria-label="Trim end handle" type="range" min="0" :max="max" step=".001" :value="end" @input="setTrimEdge('end', $event)"></label>
      </div>
      <div class="motion-transport">
        <template v-if="decodedImage">
          <button type="button" class="icon-button" aria-label="Previous source frame" :disabled="activeFrame <= 0" @click="stepFrame(-1)"><SkipBack :size="17" /></button>
          <button type="button" class="icon-button" aria-label="Next source frame" :disabled="activeFrame >= frameStarts.length - 1" @click="stepFrame(1)"><SkipForward :size="17" /></button>
        </template>
        <button type="button" class="button button-secondary" :disabled="!canPreviewSelection" @click="previewSelection">
          <Square v-if="selectionPlaying" :size="16" /><Play v-else :size="16" />{{ selectionPlaying ? 'Stop selection' : 'Play selection' }}
        </button>
      </div>
      <p class="field-note">{{ !clip.info.video && !decodedImage ? 'Frame previews are unavailable in this browser. The timeline still shows encoded frame times.' : 'Selection playback previews source timing. Export may resample frames to meet the destination settings.' }}</p>
    </div>
    <footer v-else class="preview-footer"><span><LockKeyhole :size="15" /> Playback stays local</span></footer>
  </section>
</template>

<style scoped>
.motion-image canvas { width: 100%; height: 100%; object-fit: contain; }
.motion-timeline { display: grid; gap: 8px; padding: 12px; font-size: .78rem; }
.motion-timeline-heading, .motion-transport { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.motion-timeline-heading { justify-content: space-between; }
.motion-timeline-heading output { color: var(--muted); font-variant-numeric: tabular-nums; }
.motion-filmstrip { display: grid; grid-template-columns: repeat(auto-fit, minmax(41px, 1fr)); gap: 4px; }
.motion-filmstrip button { display: grid; place-items: center; min-width: 0; min-height: 44px; border: 1px solid var(--line); border-radius: 6px; color: var(--ink); background: var(--surface-2); font-size: .68rem; font-variant-numeric: tabular-nums; }
.motion-filmstrip button:hover { border-color: var(--action); }
.motion-filmstrip img { width: 100%; height: 37px; object-fit: contain; }
.motion-selection { display: block; position: relative; height: 5px; overflow: hidden; border-radius: 4px; background: var(--line); }
.motion-selection span { position: absolute; top: 0; height: 100%; background: var(--action); }
.motion-handles { display: grid; gap: 3px; }
.motion-handles label { display: grid; grid-template-columns: 5rem minmax(0, 1fr); align-items: center; color: var(--muted); font-weight: 650; }
.motion-handles label input { min-height: 44px; }
</style>
