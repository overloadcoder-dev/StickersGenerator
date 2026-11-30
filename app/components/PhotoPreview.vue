<script setup lang="ts">
import { Columns2, Crop, Eraser, Focus, Grid2X2, ImagePlus, Paintbrush, Pipette, Redo2, ScanLine, Undo2 } from 'lucide-vue-next'
import { outputBrushSize, sampleSource, sourcePoint, StickerRenderer, type EditSettings, type OutputSize, type SourceImage } from '~/lib/editor/render'
import type { MaskPoint, MaskStroke } from '~/lib/editor/eraserMask'
import type { SampledColor } from '~/lib/editor/colorRemoval'

export type Tool = 'frame' | 'erase' | 'restore' | 'sample'
const props = defineProps<{
  source?: SourceImage; size: OutputSize; edits: EditSettings; tool: Tool;
  brush: number; hardness: number; opacity?: number; flatten?: string; margin: number; grid: boolean;
  canUndo: boolean; canRedo: boolean; destination: string;
}>()
const background = defineModel<string>('background', { required: true })
const emit = defineEmits<{
  edit: [patch: Partial<EditSettings>, commit: boolean]
  cancel: []
  sample: [color: SampledColor]
  undo: []
  redo: []
  'toggle-guides': []
  'update:tool': [value: Tool]
}>()
const canvas = useTemplateRef<HTMLCanvasElement>('preview')
const originalCanvas = useTemplateRef<HTMLCanvasElement>('original')
const { layer: preparedColor, updating: updatingColor } = usePreviewColor(() => props.source, () => props.edits)
const cursor = ref({ x: 0.5, y: 0.5 })
const keyCursor = ref(false)
const pointerCursor = ref(false)
const actualSize = ref(false)
const comparing = ref(false)
const split = ref(50)
const navigationTools = [
  { key: 'frame', label: 'Move', icon: Crop },
  { key: 'erase', label: 'Erase', icon: Eraser },
  { key: 'restore', label: 'Restore', icon: Paintbrush },
  { key: 'sample', label: 'Sample', icon: Pipette },
] as const
let renderer: StickerRenderer | undefined
let originalRenderer: StickerRenderer | undefined
let observer: ResizeObserver | undefined
let frame = 0
let gesture: { id: number; x: number; y: number; edits: EditSettings; stroke?: MaskStroke; moved: boolean; sample?: boolean } | undefined
let pinch: { edits: EditSettings; midpoint: MaskPoint; distance: number; patch?: Partial<EditSettings> } | undefined
const touches = new Map<number, MaskPoint>()
const ratio = computed(() => props.size.width / props.size.height)
const inspectionMode = computed(() => actualSize.value || comparing.value)
const frameStyle = computed(() => ({
  width: actualSize.value ? `${props.size.width}px`
    : background.value === 'chat' ? `min(100%, ${104 * Math.min(1, ratio.value)}px)`
      : `min(100%, ${Math.min(750, 425 * ratio.value)}px)`,
  aspectRatio: String(ratio.value),
}))
const cursorStyle = computed(() => ({
  left: `${cursor.value.x * 100}%`, top: `${cursor.value.y * 100}%`,
  width: props.source && props.tool !== 'sample' ? `${outputBrushSize(props.source, props.edits, props.size, props.brush) / props.size.width * 100}%` : '15px',
}))

function queue() {
  if (!import.meta.client || frame) return
  frame = requestAnimationFrame(() => {
    frame = 0
    if (!canvas.value || !props.source) return
    renderer ??= new StickerRenderer()
    const rect = canvas.value.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const dpr = Math.min(devicePixelRatio || 1, 2)
    const bitmapSize = actualSize.value ? props.size : { width: Math.max(1, Math.round(rect.width * dpr)), height: Math.max(1, Math.round(rect.height * dpr)) }
    renderer.draw(canvas.value, props.source, props.edits, bitmapSize, props.flatten, props.size, preparedColor.value)
    if (!originalCanvas.value) return
    originalRenderer ??= new StickerRenderer()
    originalRenderer.draw(originalCanvas.value, props.source, {
      ...props.edits, sampledColor: undefined, strokes: [], outline: 0, shadow: false,
    }, bitmapSize, props.flatten, props.size)
  })
}

watch(() => [props.source, props.size, props.edits, background.value, props.flatten, actualSize.value, comparing.value], queue)
watch(preparedColor, queue)
watch(() => props.source, () => {
  if (gesture || pinch) emit('cancel')
  gesture = undefined
  pinch = undefined
  touches.clear()
  pointerCursor.value = false
  comparing.value = false
  actualSize.value = false
})
watch(originalCanvas, (item) => { if (!item) originalRenderer?.clear() })
watch(canvas, (item) => {
  observer?.disconnect()
  if (item) {
    observer = new ResizeObserver(queue)
    observer.observe(item)
    queue()
  } else renderer?.clear()
})
onBeforeUnmount(() => {
  observer?.disconnect()
  if (frame) cancelAnimationFrame(frame)
  renderer?.clear()
  originalRenderer?.clear()
})

const bound = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v))
function position(event: PointerEvent) {
  const rect = canvas.value!.getBoundingClientRect()
  return { x: (event.clientX - rect.left) / rect.width, y: (event.clientY - rect.top) / rect.height }
}
function paintPoint(point: MaskPoint, edits: EditSettings) {
  return sourcePoint(props.source!, edits, props.size, point)
}
function sample(point: MaskPoint) {
  const color = sampleSource(props.source!, paintPoint(point, props.edits))
  if (color) emit('sample', color)
}
function makeStroke(point: MaskPoint, edits: EditSettings): MaskStroke {
  return {
    mode: props.tool === 'restore' ? 'restore' : 'erase', size: props.brush / 100,
    hardness: props.hardness / 100, opacity: (props.opacity ?? 100) / 100, points: [paintPoint(point, edits)],
  }
}

function touchGeometry() {
  const [first, second] = [...touches.values()]
  const rect = canvas.value?.getBoundingClientRect()
  if (!first || !second || !rect) return
  return {
    midpoint: { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 },
    distance: Math.hypot((first.x - second.x) * rect.width, (first.y - second.y) * rect.height),
  }
}

function align(value: number, length: number, event: PointerEvent) {
  const bounded = bound(value, -100, 100)
  if (!props.grid || event.altKey) return bounded
  const stop = [-100 / 6, 0, 100 / 6].find(candidate => Math.abs(candidate - bounded) * length / 100 <= 6)
  return stop ?? bounded
}

function framedPosition(base: NonNullable<typeof gesture>, point: MaskPoint, event: PointerEvent) {
  const { width, height } = canvas.value!.getBoundingClientRect()
  return {
    x: align(base.edits.x + (point.x - base.x) * 100, width, event),
    y: align(base.edits.y + (point.y - base.y) * 100, height, event),
  }
}

function pointerDown(event: PointerEvent) {
  if (event.button !== 0 || !props.source || inspectionMode.value) return
  keyCursor.value = false
  const point = position(event)
  cursor.value = point
  pointerCursor.value = true
  if (event.pointerType === 'touch') {
    if (touches.size >= 2) return
    touches.set(event.pointerId, point)
    canvas.value?.setPointerCapture(event.pointerId)
    const geometry = touchGeometry()
    if (geometry) {
      pinch = { ...geometry, edits: gesture?.edits ?? props.edits }
      if (gesture) emit('cancel')
      gesture = undefined
      pointerCursor.value = false
      return
    }
  }
  if (gesture || pinch) return
  if (props.tool === 'sample') {
    if (event.pointerType === 'touch') gesture = { id: event.pointerId, ...point, edits: props.edits, moved: false, sample: true }
    else sample(point)
    return
  }
  gesture = { id: event.pointerId, ...point, edits: props.edits, moved: false }
  canvas.value?.setPointerCapture(event.pointerId)
  if (props.tool === 'erase' || props.tool === 'restore') {
    gesture.stroke = makeStroke(point, gesture.edits)
    emit('edit', { strokes: [...gesture.edits.strokes, gesture.stroke] }, false)
  }
}
function pointerMove(event: PointerEvent) {
  if (inspectionMode.value || !props.source) return
  const point = position(event)
  cursor.value = point
  pointerCursor.value = !pinch && point.x >= 0 && point.y >= 0 && point.x <= 1 && point.y <= 1 &&
    (event.pointerType !== 'touch' || Boolean(gesture))
  if (touches.has(event.pointerId)) touches.set(event.pointerId, point)
  if (pinch) {
    const geometry = touchGeometry()
    if (!geometry || pinch.distance < 1) return
    const zoom = Math.round(bound(pinch.edits.zoom * geometry.distance / pinch.distance, 15, 400))
    const change = zoom / pinch.edits.zoom
    const x = geometry.midpoint.x - .5 - (pinch.midpoint.x - .5 - pinch.edits.x / 100) * change
    const y = geometry.midpoint.y - .5 - (pinch.midpoint.y - .5 - pinch.edits.y / 100) * change
    pinch.patch = { zoom, x: bound(x * 100, -100, 100), y: bound(y * 100, -100, 100) }
    emit('edit', pinch.patch, false)
    return
  }
  if (!gesture || gesture.id !== event.pointerId) return
  const { stroke, edits } = gesture
  if (gesture.sample) return
  if (stroke) {
    if (stroke.points.length >= 1500) return
    stroke.points.push(paintPoint(point, edits))
    emit('edit', { strokes: [...edits.strokes, stroke] }, false)
  } else {
    gesture.moved = true
    emit('edit', framedPosition(gesture, point, event), false)
  }
}
function pointerEnd(event: PointerEvent, commit: boolean) {
  const wasTouch = touches.delete(event.pointerId)
  if (wasTouch) pointerCursor.value = false
  if (pinch && wasTouch) {
    if (commit && pinch.patch) emit('edit', pinch.patch, true)
    else emit('cancel')
    pinch = undefined
    touches.clear()
    return
  }
  if (!gesture || gesture.id !== event.pointerId) return
  const current = gesture
  gesture = undefined
  if (!commit) { emit('cancel'); return }
  const point = position(event)
  if (current.sample) sample(point)
  else if (current.stroke) emit('edit', { strokes: [...current.edits.strokes, current.stroke] }, true)
  else if (current.moved) emit('edit', framedPosition(current, point, event), true)
}
function keys(event: KeyboardEvent) {
  if (!props.source || inspectionMode.value) return
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
    event.preventDefault()
    if (event.shiftKey) emit('redo')
    else emit('undo')
    return
  }
  if (event.key === 'Enter' || event.key === ' ') {
    if (props.tool === 'frame') return
    event.preventDefault()
    keyCursor.value = true
    if (props.tool === 'sample') sample(cursor.value)
    else emit('edit', { strokes: [...props.edits.strokes, makeStroke(cursor.value, props.edits)] }, true)
    return
  }
  const step = event.shiftKey ? 5 : 1
  const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0
  const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0
  if (!dx && !dy) return
  event.preventDefault()
  if (props.tool === 'frame') emit('edit', { x: bound(props.edits.x + dx, -100, 100), y: bound(props.edits.y + dy, -100, 100) }, true)
  else {
    keyCursor.value = true
    cursor.value = { x: bound(cursor.value.x + dx / 100, 0, 0.999), y: bound(cursor.value.y + dy / 100, 0, 0.999) }
  }
}
</script>

<template>
  <section class="editor-panel preview-panel" aria-labelledby="preview-heading">
    <header class="preview-header">
      <div><h2 id="preview-heading">Preview</h2><p>{{ destination }} · {{ size.width }} × {{ size.height }} px</p></div>
      <div class="flex gap-1">
        <button type="button" class="icon-button" aria-label="Undo edit" title="Undo edit" :disabled="!canUndo" @click="emit('undo')"><Undo2 :size="18" /></button>
        <button type="button" class="icon-button" aria-label="Redo edit" title="Redo edit" :disabled="!canRedo" @click="emit('redo')"><Redo2 :size="18" /></button>
      </div>
    </header>
    <div class="canvas-worktop" :class="{ 'has-image': source, 'chat-worktop': background === 'chat' && source, 'actual-worktop': actualSize }">
      <div v-if="source" class="canvas-frame" :class="['preview-' + background, { checkerboard: background === 'checker' }]" :style="frameStyle">
        <canvas
          ref="preview" class="preview-canvas" :class="['tool-' + tool, { 'inspection-canvas': inspectionMode }]" :tabindex="inspectionMode ? -1 : 0" aria-label="Sticker canvas" aria-describedby="canvas-tips"
          @pointerdown="pointerDown" @pointermove="pointerMove" @pointerup="pointerEnd($event, true)" @pointercancel="pointerEnd($event, false)" @lostpointercapture="pointerEnd($event, false)" @keydown="keys" @blur="keyCursor = false"
          @pointerleave="pointerCursor = false"
        />
        <div v-if="comparing" class="original-layer" :class="['preview-' + background, { checkerboard: background === 'checker' }]" :style="{ clipPath: `inset(0 ${100 - split}% 0 0)` }">
          <canvas ref="original" aria-hidden="true"></canvas>
        </div>
        <span v-if="comparing" class="split-divider" :style="{ left: split + '%' }" aria-hidden="true"></span>
        <span v-if="grid && !comparing" class="guide-thirds" aria-hidden="true"></span>
        <span v-if="grid && margin && !comparing" class="guide-margin" :style="{ inset: `${margin / size.height * 100}% ${margin / size.width * 100}%` }" aria-hidden="true"></span>
        <span v-if="!inspectionMode && (keyCursor || pointerCursor) && tool !== 'frame'" class="canvas-cursor brush-cursor" :style="cursorStyle" aria-hidden="true"></span>
      </div>
      <div v-else class="canvas-empty checkerboard">
        <span class="soft-icon"><ImagePlus :size="29" /></span>
        <strong>Your sticker goes here</strong><span>Add a file to start editing.</span>
      </div>
    </div>
    <div v-if="source && !inspectionMode" class="canvas-tools" role="group" aria-label="Canvas tool shortcuts">
      <button v-for="item in navigationTools" :key="item.key" type="button" class="button button-secondary" :aria-pressed="tool === item.key" @click="emit('update:tool', item.key)">
        <component :is="item.icon" :size="14" aria-hidden="true" />{{ item.label }}
      </button>
    </div>
    <div v-if="comparing" class="comparison-control">
      <label class="range-label"><span><strong>Original</strong><strong>Edited</strong></span><input v-model.number="split" type="range" min="0" max="100" aria-label="Original and edited split position"></label>
    </div>
    <footer class="preview-footer">
      <span id="canvas-tips"><Focus :size="15" /> {{ !source ? 'Waiting for a source file' : updatingColor ? 'Updating background preview…' : comparing ? 'Compare cleanup and style' : actualSize ? 'Scroll to inspect at 1:1' : tool === 'frame' ? 'Drag or use arrow keys to move' : 'Click or use arrows and Enter' }}</span>
      <div class="preview-controls">
        <StudioSelect v-model="background" label="Preview appearance" compact :disabled="!source">
          <option value="checker">Transparency</option><option value="white">Light</option><option value="dark">Dark</option><option value="chat">Chat size</option>
        </StudioSelect>
        <button type="button" class="icon-button" aria-label="Show alignment guides" title="Show alignment guides" :aria-pressed="grid" :disabled="!source" @click="emit('toggle-guides')"><Grid2X2 :size="17" /></button>
        <button v-if="source" type="button" class="icon-button" aria-label="Compare original and edited" title="Compare original and edited" :aria-pressed="comparing" @click="comparing = !comparing"><Columns2 :size="17" /></button>
        <button v-if="source" type="button" class="icon-button" aria-label="View actual pixels" title="View actual pixels" :aria-pressed="actualSize" @click="actualSize = !actualSize"><ScanLine :size="17" /></button>
      </div>
    </footer>
    <details v-if="source" class="canvas-shortcuts">
      <summary>Canvas shortcuts</summary>
      <ul>
        <li><kbd>Arrow keys</kbd> Move the image or cleanup cursor. Hold <kbd>Shift</kbd> for larger steps.</li>
        <li><kbd>Enter</kbd> or <kbd>Space</kbd> Apply the active cleanup tool.</li>
        <li><kbd>Ctrl/Cmd</kbd> + <kbd>Z</kbd> Undo. Add <kbd>Shift</kbd> to redo.</li>
        <li>Pinch with two fingers to zoom around their midpoint. Turn on guides to snap a drag to the center or thirds. Hold <kbd>Alt</kbd> to bypass snapping.</li>
      </ul>
    </details>
  </section>
</template>

<style scoped>
.preview-canvas.inspection-canvas { touch-action: auto; cursor: default; }
.actual-worktop { display: block; overflow: auto; max-height: min(65vh, 580px); min-height: 0; }
.actual-worktop .canvas-frame { margin-inline: auto; }
.original-layer { position: absolute; inset: 0; border-radius: inherit; pointer-events: none; }
.original-layer canvas { width: 100%; height: 100%; }
.split-divider { position: absolute; inset-block: 0; width: 2px; background: #fff; box-shadow: 0 0 0 1px #30234e99; pointer-events: none; }
.brush-cursor { height: auto; aspect-ratio: 1; border-width: 1px; outline-width: 1px; }
.comparison-control { border-bottom: 1px solid var(--line); padding: 9px 14px 3px; }
.canvas-shortcuts { border-top: 1px solid var(--line); padding: 0 14px 4px; }
.canvas-shortcuts ul { padding-block: 0 10px; color: var(--muted); display: grid; gap: 5px; font-size: .78rem; }
.canvas-shortcuts kbd { color: var(--ink); font-weight: 700; }
.canvas-tools { display: none; }
@media (max-width: 700px) {
  .canvas-tools { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 4px; padding: 7px; border-bottom: 1px solid var(--line); }
  .canvas-tools .button { font-size: .71rem; gap: 4px; min-width: 0; padding: 3px; }
}
@media (max-width: 360px) {
  .canvas-tools svg { display: none; }
}
</style>
