<script setup lang="ts">
import { Crop, Eraser, FlipHorizontal2, FlipVertical2, Paintbrush, Pipette, RotateCcw, RotateCw, SlidersHorizontal, Sparkles } from 'lucide-vue-next'
import type { EditSettings, OutputSize } from '~/lib/editor/render'
import type { Tool } from './PhotoPreview.vue'
const props = defineProps<{ edits: EditSettings; ready: boolean; tool: Tool; brush: number; hardness: number; size?: OutputSize }>()
const opacity = defineModel<number>('opacity', { default: 100 })
const emit = defineEmits<{ edit: [patch: Partial<EditSettings>]; draft: [patch: Partial<EditSettings>]; cancel: []; reset: []; 'update:tool': [value: Tool]; 'update:brush': [value: number]; 'update:hardness': [value: number] }>()
const group = ref('Frame')
const offsetUnit = ref('percent')
const groups = [{ name: 'Frame', icon: Crop }, { name: 'Clean up', icon: Eraser }, { name: 'Style', icon: Sparkles }]
const n = (event: Event) => Number((event.target as HTMLInputElement).value)
const edits = computed(() => props.edits)
function chooseGroup(name: string) {
  group.value = name
  emit('update:tool', name === 'Clean up' ? 'erase' : 'frame')
}
watch(() => props.tool, (tool) => {
  if (tool !== 'frame') group.value = 'Clean up'
  else if (group.value === 'Clean up') group.value = 'Frame'
})

function offsetValue(key: 'x' | 'y') {
  const extent = key === 'x' ? props.size?.width : props.size?.height
  const factor = offsetUnit.value === 'pixels' && extent ? extent / 100 : 1
  return Number((edits.value[key] * factor).toFixed(factor === 1 && offsetUnit.value === 'percent' ? 1 : 2))
}

function setOffset(key: 'x' | 'y', event: Event) {
  const input = event.target as HTMLInputElement
  const extent = key === 'x' ? props.size?.width : props.size?.height
  if (offsetUnit.value !== 'pixels' || !extent) {
    setNumber(key, event)
    return
  }
  if (!Number.isFinite(input.valueAsNumber)) {
    input.value = String(offsetValue(key))
    return
  }
  const bounded = Math.round(Math.min(extent, Math.max(-extent, input.valueAsNumber)) * 100) / 100
  emit('edit', { [key]: bounded / extent * 100 })
  input.value = String(bounded)
}
function setNumber(key: 'zoom' | 'rotation' | 'x' | 'y', event: Event) {
  const input = event.target as HTMLInputElement
  const value = input.valueAsNumber
  if (Number.isFinite(value)) {
    const precision = key === 'x' || key === 'y' ? 10 : 1
    const bounded = Math.min(Number(input.max), Math.max(Number(input.min), value))
    const rounded = Math.round(bounded * precision) / precision
    emit('edit', { [key]: rounded })
    input.value = String(rounded)
  } else input.value = String(edits.value[key])
}
</script>

<template>
  <section class="editor-panel tools-panel" aria-labelledby="tools-heading">
    <div class="panel-heading"><SlidersHorizontal :size="17" /><h2 id="tools-heading">Edit sticker</h2></div>
    <div class="tool-groups" role="group" aria-label="Tool groups">
      <button v-for="item in groups" :key="item.name" type="button" :aria-pressed="group === item.name" :disabled="!ready" @click="chooseGroup(item.name)"><component :is="item.icon" :size="15" />{{ item.name }}</button>
    </div>
    <p v-if="!ready" class="tool-empty field-note">Add a photo to crop, clean up the background, or style your sticker.</p>
    <fieldset v-else class="tool-fields" @pointercancel="emit('cancel')">
      <legend class="sr-only">{{ group }} controls</legend>
      <template v-if="group === 'Frame'">
        <div class="framing-controls">
          <div class="segmented" role="group" aria-label="Framing">
            <button type="button" :aria-pressed="!edits.fill" @click="emit('edit', { fill: false })">Fit</button>
            <button type="button" :aria-pressed="edits.fill" @click="emit('edit', { fill: true })">Fill</button>
          </div>
          <button type="button" class="button button-secondary" @click="emit('edit', { x: 0, y: 0 })">Center</button>
        </div>
        <div class="precision-range">
          <label class="range-label">Zoom<input type="range" min="15" max="400" :value="edits.zoom" @input="emit('draft', { zoom: n($event) })" @change="emit('edit', { zoom: n($event) })"></label>
          <input type="number" aria-label="Zoom (%)" min="15" max="400" :value="edits.zoom" @change="setNumber('zoom', $event)" @keydown.enter.prevent="setNumber('zoom', $event)">
        </div>
        <div class="precision-range">
          <label class="range-label">Rotation<input type="range" min="-180" max="180" :value="edits.rotation" @input="emit('draft', { rotation: n($event) })" @change="emit('edit', { rotation: n($event) })"></label>
          <input type="number" aria-label="Rotation (degrees)" min="-180" max="180" :value="edits.rotation" @change="setNumber('rotation', $event)" @keydown.enter.prevent="setNumber('rotation', $event)">
        </div>
        <div class="tool-icon-row" role="group" aria-label="Rotate and flip">
          <button type="button" class="icon-button" aria-label="Rotate left 90 degrees" @click="emit('edit', { rotation: ((edits.rotation + 450) % 360) - 180 })"><RotateCcw :size="18" /></button>
          <button type="button" class="icon-button" aria-label="Rotate right 90 degrees" @click="emit('edit', { rotation: ((edits.rotation + 630) % 360) - 180 })"><RotateCw :size="18" /></button>
          <button type="button" class="icon-button" aria-label="Flip horizontally" :aria-pressed="edits.flipX" @click="emit('edit', { flipX: !edits.flipX })"><FlipHorizontal2 :size="18" /></button>
          <button type="button" class="icon-button" aria-label="Flip vertically" :aria-pressed="edits.flipY" @click="emit('edit', { flipY: !edits.flipY })"><FlipVertical2 :size="18" /></button>
        </div>
        <details>
          <summary>Position and padding</summary>
          <StudioSelect v-if="size" v-model="offsetUnit" label="Position units">
            <option value="percent">Percentage</option><option value="pixels">Output pixels</option>
          </StudioSelect>
          <div class="field-pair mt-2">
            <label>Offset X ({{ offsetUnit === 'pixels' ? 'px' : '%' }})<input type="number" :min="offsetUnit === 'pixels' ? -(size?.width ?? 100) : -100" :max="offsetUnit === 'pixels' ? (size?.width ?? 100) : 100" :step="offsetUnit === 'pixels' ? .01 : .1" :value="offsetValue('x')" @change="setOffset('x', $event)" @keydown.enter.prevent="setOffset('x', $event)"></label>
            <label>Offset Y ({{ offsetUnit === 'pixels' ? 'px' : '%' }})<input type="number" :min="offsetUnit === 'pixels' ? -(size?.height ?? 100) : -100" :max="offsetUnit === 'pixels' ? (size?.height ?? 100) : 100" :step="offsetUnit === 'pixels' ? .01 : .1" :value="offsetValue('y')" @change="setOffset('y', $event)" @keydown.enter.prevent="setOffset('y', $event)"></label>
          </div>
          <label class="range-label"><span>Padding <strong>{{ edits.padding }}%</strong></span><input type="range" min="0" max="45" :value="edits.padding" @input="emit('draft', { padding: n($event) })" @change="emit('edit', { padding: n($event) })"></label>
        </details>
      </template>
      <template v-else-if="group === 'Clean up'">
        <div class="segmented" role="group" aria-label="Cleanup tool">
          <button type="button" :aria-pressed="tool === 'erase'" @click="emit('update:tool', 'erase')"><Eraser :size="15" /> Erase</button>
          <button type="button" :aria-pressed="tool === 'restore'" @click="emit('update:tool', 'restore')"><Paintbrush :size="15" /> Restore</button>
          <button type="button" :aria-pressed="tool === 'sample'" @click="emit('update:tool', 'sample')"><Pipette :size="15" /> Sample</button>
        </div>
        <p class="field-note">{{ tool === 'sample' ? 'Pick a background color in the canvas to remove similar pixels.' : 'Brush edits stay attached to the image as you move or rotate it.' }}</p>
        <template v-if="tool !== 'sample'">
          <label class="range-label"><span>Brush size <strong>{{ brush }}%</strong></span><input type="range" min="1" max="30" :value="brush" @input="emit('update:brush', n($event))"></label>
          <label class="range-label"><span>Edge hardness <strong>{{ hardness }}%</strong></span><input type="range" min="0" max="100" :value="hardness" @input="emit('update:hardness', n($event))"></label>
          <label class="range-label"><span>Brush opacity <strong>{{ opacity }}%</strong></span><input v-model.number="opacity" type="range" min="1" max="100"></label>
          <button type="button" class="text-button" :disabled="!edits.strokes.length" @click="emit('edit', { strokes: [] })">Clear brush edits</button>
        </template>
        <template v-else>
          <label class="range-label"><span>Tolerance <strong>{{ edits.tolerance }}</strong></span><input type="range" min="0" max="180" :value="edits.tolerance" @input="emit('draft', { tolerance: n($event) })" @change="emit('edit', { tolerance: n($event) })"></label>
          <label class="range-label"><span>Softness <strong>{{ edits.softness }}</strong></span><input type="range" min="0" max="120" :value="edits.softness" @input="emit('draft', { softness: n($event) })" @change="emit('edit', { softness: n($event) })"></label>
          <label class="check-row"><input type="checkbox" :checked="edits.contiguousColor" @change="emit('edit', { contiguousColor: ($event.target as HTMLInputElement).checked })"> Connected area only</label>
          <button type="button" class="text-button" :disabled="!edits.sampledColor" @click="emit('edit', { sampledColor: undefined })">Clear sampled color</button>
        </template>
      </template>
      <template v-else>
        <label class="range-label"><span>Outline <strong>{{ edits.outline }} px</strong></span><input type="range" min="0" max="28" :value="edits.outline" @input="emit('draft', { outline: n($event) })" @change="emit('edit', { outline: n($event) })"></label>
        <label class="check-row"><input type="color" :value="edits.outlineColor" @change="emit('edit', { outlineColor: ($event.target as HTMLInputElement).value })"> Outline color</label>
        <label class="check-row"><input type="checkbox" :checked="edits.shadow" @change="emit('edit', { shadow: ($event.target as HTMLInputElement).checked })"> Drop shadow</label>
      </template>
    </fieldset>
    <div v-if="ready" class="tools-footer">
      <button type="button" class="text-button" @click="emit('reset')">Reset edits</button>
    </div>
  </section>
</template>
