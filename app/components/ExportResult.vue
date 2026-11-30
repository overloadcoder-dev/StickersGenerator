<script setup lang="ts">
import { AlertTriangle, Check, Download, Play, Share2, Square } from 'lucide-vue-next'
import { formatLabel, sizeLabel } from '~/lib/processing/media'
import type { DownloadResult } from '~/composables/useStickerWorkspace'
import type { PlatformProfile } from '~/lib/config/platformProfiles'
const props = defineProps<{ output: DownloadResult; original?: string; profile: PlatformProfile; smallest?: boolean }>()
const playing = ref(false)
const comparing = ref(false)
const newName = ref('')
const shareBlob = shallowRef<Blob>()
const shareError = ref('')
const sharing = ref(false)
const failed = computed(() => props.output.checks.some(check => check.status === 'fail'))
const unknown = computed(() => props.output.checks.some(check => check.status === 'unverified'))
const recommended = computed(() => props.output.checks.some(check => check.status === 'warning'))
const checked = computed(() => failed.value ? 'Outside target' : unknown.value ? 'Import needs testing' : recommended.value ? 'Review recommendations' : 'File checks passed')
const motion = computed(() => Boolean(props.output.facts.frames))
const split = computed(() => props.output.filename.lastIndexOf('.'))
const originalBase = computed(() => props.output.filename.slice(0, split.value))
const extension = computed(() => props.output.filename.slice(split.value))
const downloadName = computed(() => {
  let stem = newName.value.normalize('NFKC').replace(/[<>:"/\\|?*\p{Cc}\p{Cf}]/gu, '-').trim().replace(/^\.+|[ .]+$/g, '')
  if (stem.toLowerCase().endsWith(extension.value)) stem = stem.slice(0, -extension.value.length).trim().replace(/[ .]+$/g, '')
  if (/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(stem)) stem = 'sticker-' + stem
  return stem ? stem + extension.value : props.output.filename
})
const file = computed(() => shareBlob.value ? new File([shareBlob.value], downloadName.value, { type: shareBlob.value.type }) : undefined)
const canShare = computed(() => {
  if (!file.value) return false
  try { return navigator.canShare({ files: [file.value] }) } catch { return false }
})
const headroom = computed(() => {
  if (!props.profile.maxBytes) return ''
  const remaining = props.profile.maxBytes - (props.profile.byteComparison === '<' ? 1 : 0) - props.output.facts.bytes
  const target = props.profile.requirementStrength === 'required' ? 'limit' : 'target'
  return remaining < 0 ? `${sizeLabel(-remaining)} over the ${target}` : `${sizeLabel(remaining)} available under the ${target}`
})

function prepareShare() {
  if (!(typeof navigator.share === 'function' && typeof navigator.canShare === 'function')) return
  const url = props.output.url
  void fetch(url).then(response => response.blob()).then(blob => {
    if (props.output.url === url) shareBlob.value = blob
  }).catch(() => {})
}

onMounted(prepareShare)
watch(() => props.output.url, () => {
  playing.value = false
  comparing.value = false
  newName.value = ''
  shareBlob.value = undefined
  prepareShare()
})

async function share() {
  if (!file.value || sharing.value) return
  shareError.value = ''
  sharing.value = true
  try { await navigator.share({ files: [file.value] }) }
  catch (error) {
    if (!(error instanceof DOMException && error.name === 'AbortError')) shareError.value = 'Sharing is unavailable here. Download the file and share it from your device.'
  } finally { sharing.value = false }
}
</script>

<template>
  <article class="result-card">
    <div class="result-head">
      <div>
        <h3>{{ output.label }}</h3>
        <p>{{ formatLabel(output.facts.mime) }} · {{ output.facts.width }} × {{ output.facts.height }} px · {{ sizeLabel(output.facts.bytes) }}</p>
        <p v-if="output.facts.frames">{{ output.facts.frames }} frames · {{ output.facts.duration?.toFixed(2) }} s · {{ output.facts.fps?.toFixed(1) }} FPS avg.</p>
        <p v-if="headroom">{{ headroom }}<template v-if="smallest"> · Smallest file</template></p>
        <p v-else-if="smallest">Smallest file</p>
      </div>
      <span class="verdict" :class="{ caution: failed || unknown || recommended }"><AlertTriangle v-if="failed || unknown || recommended" :size="14" /><Check v-else :size="14" />{{ checked }}</span>
    </div>
    <div class="result-image checkerboard">
      <img v-if="!motion || playing" :src="comparing ? original : output.url" :alt="comparing ? 'Original image' : 'Exported sticker'">
      <button v-if="motion" type="button" class="button button-secondary" :class="{ 'motion-stop': playing }" @click="playing = !playing"><Square v-if="playing" :size="15" /><Play v-else :size="16" />{{ playing ? 'Stop preview' : 'Play export' }}</button>
    </div>
    <div class="result-actions">
      <a class="button" :class="failed ? 'button-secondary' : 'button-primary'" :href="output.url" :download="downloadName"><Download :size="16" /> {{ failed ? 'Download outside target' : 'Download ' + formatLabel(output.facts.mime) }}</a>
      <button v-if="canShare" type="button" class="button button-secondary" :disabled="sharing" @click="share"><Share2 :size="16" /> Share file</button>
      <button v-if="original && !motion" type="button" class="button button-secondary" :aria-pressed="comparing" @click="comparing = !comparing">View original</button>
      <p v-if="shareError" class="inline-error" role="alert">{{ shareError }}</p>
    </div>
    <details class="rename-export">
      <summary>Rename download</summary>
      <label>Filename <span class="filename-controls"><input v-model="newName" type="text" maxlength="80" :placeholder="originalBase"><span>{{ extension }}</span></span></label>
    </details>
    <details :open="failed || undefined">
      <summary>File checks</summary>
      <ul class="result-checks">
        <li v-for="check in output.checks" :key="check.label"><strong>{{ check.label }} · {{ ({ pass: 'Pass', warning: 'Recommendation', fail: 'Failed', unverified: 'Unverified' })[check.status] }}</strong><span>{{ check.detail }}</span></li>
      </ul>
      <p v-for="action in output.actions" :key="action" class="field-note">{{ action }}</p>
      <p v-if="failed" class="field-note">Review the failed checks before importing.</p>
    </details>
  </article>
</template>
