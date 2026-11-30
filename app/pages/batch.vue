<script setup lang="ts">
import { Archive, Download, Files, X } from 'lucide-vue-next'
import { presetLabel, staticProfiles } from '~/lib/config/studioProfiles'
import { formatLabel, sizeLabel } from '~/lib/processing/media'
import type { convertBatchPhoto } from '~/lib/processing/static/batch'

useStudioMeta('Batch photo export — Sticker Studio', 'Convert multiple photos into stickers on your device and download individual exports or a ZIP.', 'batch/')
type Output = Awaited<ReturnType<typeof convertBatchPhoto>> & { url: string }
type Row = { id: number; file: File; output?: Output; error?: string }
const options = staticProfiles.filter(item => item.id !== 'custom')
const preset = ref(options[0]!.id)
const profile = computed(() => options.find(item => item.id === preset.value)!)
const mime = ref(profile.value.preferredFormat)
const rows = shallowRef<Row[]>([])
const job = shallowRef<AbortController>()
const building = ref(false)
const label = ref('')
const author = ref('')
const tag = ref('🙂')
const pack = ref(false)
const picker = useTemplateRef<HTMLInputElement>('picker')
const note = ref('')
const problem = ref('')
const archive = shallowRef<{ url: string; name: string }>()
const count = computed(() => rows.value.filter(item => item.output || item.error).length)
const usable = computed(() => rows.value.filter((row): row is Row & { output: Output } => !!row.output && !row.output.checks.some(check => check.status === 'fail')))
const canMakePack = computed(() => !pack.value || (!!label.value.trim() && !!author.value.trim() && usable.value.length >= 3))
const maximumFiles = 30
const maximumBytes = 120 * 1024 ** 2
let sequence = 0
let revision = 0

function clearArchive() {
  revision++
  if (archive.value) URL.revokeObjectURL(archive.value.url)
  archive.value = undefined
}

function releaseOutputs() {
  clearArchive()
  rows.value = rows.value.map(row => {
    if (row.output) URL.revokeObjectURL(row.output.url)
    return { id: row.id, file: row.file }
  })
}

watch(preset, () => {
  mime.value = profile.value.preferredFormat
  if (preset.value !== 'whatsapp-static-sticker') pack.value = false
})
watch([preset, mime], releaseOutputs, { flush: 'sync' })
watch([label, author, tag, pack], clearArchive, { flush: 'sync' })

function addFiles(event: Event) {
  const field = event.target as HTMLInputElement
  const incoming = [...(field.files ?? [])]
  field.value = ''
  if (!incoming.length) return
  let bytes = rows.value.reduce((value, row) => value + row.file.size, 0)
  const added: Row[] = []
  for (const file of incoming) {
    if (rows.value.length + added.length === maximumFiles) break
    if (bytes + file.size > maximumBytes) continue
    bytes += file.size
    added.push({ id: ++sequence, file })
  }
  problem.value = added.length !== incoming.length ? 'Some files were omitted. The queue holds up to 30 photos and 120 MiB.' : ''
  clearArchive()
  rows.value = [...rows.value, ...added]
}

async function removeRow(row: Row) {
  if (job.value || building.value) return
  if (row.output) URL.revokeObjectURL(row.output.url)
  clearArchive()
  rows.value = rows.value.filter(item => item.id !== row.id)
  await nextTick()
  document.getElementById('batch-add')?.focus()
}

async function processQueue() {
  if (job.value || building.value) return
  const controller = new AbortController()
  const { signal } = controller
  job.value = controller
  problem.value = ''
  clearArchive()
  try {
    const { convertBatchPhoto } = await import('~/lib/processing/static/batch')
    const target = profile.value
    const format = mime.value
    for (const row of rows.value.filter(item => !item.output)) {
      note.value = `Converting ${row.file.name}`
      await new Promise(resolve => setTimeout(resolve, 0))
      if (signal.aborted) break
      let updated: Row
      try {
        const output = await convertBatchPhoto(row.file, target, format, signal)
        signal.throwIfAborted()
        updated = { id: row.id, file: row.file, output: { ...output, url: URL.createObjectURL(output.blob) } }
      } catch (error) {
        if (signal.aborted) break
        updated = { id: row.id, file: row.file, error: error instanceof Error ? error.message : 'Could not convert this image.' }
      }
      rows.value = rows.value.map(item => item.id === row.id ? updated : item)
    }
    note.value = signal.aborted ? 'Batch stopped. Keep or download the files already converted.' : `${usable.value.length} of ${rows.value.length} files ready for ZIP.`
  } catch {
    problem.value = 'Could not load the batch editor. Try again.'
  } finally {
    if (job.value === controller) job.value = undefined
  }
}

async function makeArchive() {
  if (!usable.value.length || !canMakePack.value || building.value) return
  const ready = [...usable.value]
  const usePack = pack.value
  const name = label.value.trim() || 'Sticker collection'
  const publisher = author.value.trim()
  const emoji = tag.value.trim()
  const graphemes = [...new Intl.Segmenter().segment(emoji)]
  if (usePack && (graphemes.length !== 1 || !/\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u.test(emoji))) {
    problem.value = 'Enter one emoji to tag these stickers, such as 🙂.'
    return
  }
  clearArchive()
  problem.value = ''
  const current = revision
  building.value = true
  try {
    const { strToU8, zipSync } = await import('fflate')
    const filenames = ready.map(({ output }, index) => String(index + 1).padStart(2, '0') + '-' + output.filename)
    const files: Record<string, Uint8Array> = {}
    for (const [index, { output }] of ready.entries()) files[filenames[index]!] = new Uint8Array(await output.blob.arrayBuffer())
    const json = (data: unknown) => strToU8(JSON.stringify(data, null, 2))
    files['collection.json'] = json({ version: 1, name, author: publisher, destination: profile.value.id, files: ready.map(({ output }, index) => ({ name: filenames[index], ...output.facts })) })
    if (usePack) {
      const { trayImage } = await import('~/lib/processing/static/batch')
      files['tray.png'] = new Uint8Array(await (await trayImage(ready[0]!.output.blob)).arrayBuffer())
      files['contents.json'] = json({ sticker_packs: [{
        identifier: crypto.randomUUID(), name, publisher, tray_image_file: 'tray.png', image_data_version: '1', animated_sticker_pack: false,
        stickers: filenames.map(filename => ({ image_file: filename, emojis: [emoji] })),
      }] })
    }
    if (revision !== current) return
    const zipped = zipSync(files, { level: 0 })
    const url = URL.createObjectURL(new Blob([new Uint8Array(zipped)], { type: 'application/zip' }))
    const filename = name.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70)
    archive.value = { url, name: `${filename || 'sticker-collection'}.zip` }
    note.value = 'The ZIP is ready to download.'
  } catch (error) {
    if (revision === current) problem.value = error instanceof Error ? error.message : 'Could not create the ZIP.'
  } finally {
    building.value = false
  }
}

onBeforeUnmount(() => {
  job.value?.abort()
  releaseOutputs()
})
</script>

<template>
  <section class="shell content-page batch-page">
    <h1>Batch photo export</h1>
    <p>Convert up to 30 still images with the same destination preset. Save individual stickers or collect them in one ZIP.</p>
    <div class="batch-layout">
      <section class="editor-panel batch-queue" aria-labelledby="batch-files">
        <header class="dialog-header">
          <div><h2 id="batch-files">Photo queue</h2><p>{{ rows.length }} / {{ maximumFiles }} files</p></div>
          <input ref="picker" class="sr-only" type="file" tabindex="-1" aria-label="Choose batch photos" accept=".png,.jpg,.jpeg,.webp,.avif,.gif" multiple @change="addFiles">
          <button id="batch-add" type="button" class="button button-secondary" :disabled="!!job || building" @click="picker?.click()"><Files :size="17" /> Add photos</button>
        </header>
        <p v-if="!rows.length" class="batch-empty field-note">Choose PNG, JPG, WebP, AVIF, or a single-frame GIF. Use the photo editor to adjust a single file before export.</p>
        <ul v-else class="batch-rows">
          <li v-for="row in rows" :key="row.id">
            <span class="batch-file">
              <strong>{{ row.file.name }}</strong>
              <small v-if="row.output">{{ formatLabel(row.output.facts.mime) }} · {{ sizeLabel(row.output.facts.bytes) }}</small>
              <small v-else-if="row.error" class="batch-error">{{ row.error }}</small>
              <small v-else>Queued</small>
              <small v-for="check in row.output?.checks.filter(item => item.status === 'fail')" :key="check.label" class="batch-error">{{ check.label }} · {{ check.detail }}</small>
            </span>
            <a v-if="row.output" class="button button-secondary" :download="row.output.filename" :href="row.output.url" :aria-label="'Download ' + row.output.filename"><Download :size="16" /></a>
            <button type="button" class="icon-button" :aria-label="'Remove ' + row.file.name" :disabled="!!job || building" @click="removeRow(row)"><X :size="17" /></button>
          </li>
        </ul>
      </section>
      <section class="editor-panel batch-settings" aria-labelledby="batch-settings">
        <h2 id="batch-settings">Output settings</h2>
        <StudioSelect v-model="preset" label="Batch preset" :disabled="!!job || building"><option v-for="item in options" :key="item.id" :value="item.id">{{ presetLabel(item) }}</option></StudioSelect>
        <StudioSelect v-if="profile.allowedFormats.length > 1" v-model="mime" label="Batch file format" :disabled="!!job || building"><option v-for="format in profile.allowedFormats" :key="format" :value="format">{{ formatLabel(format) }}</option></StudioSelect>
        <p class="field-note">{{ profile.outputWidth }} × {{ profile.outputHeight }} px · {{ formatLabel(mime) }}<template v-if="mime === 'image/jpeg'"> · white background</template></p>
        <button v-if="job" type="button" class="button button-secondary" @click="job.abort()">Stop batch</button>
        <button v-else type="button" class="button button-primary" :disabled="!rows.some(row => !row.output) || building" @click="processQueue">{{ count ? 'Process remaining photos' : 'Convert photos' }}</button>
        <details>
          <summary>ZIP and pack options</summary>
          <div class="batch-pack">
            <label>Collection name<input v-model="label" type="text" maxlength="128" placeholder="Sticker collection" :disabled="building"></label>
            <label>Author or publisher<input v-model="author" type="text" maxlength="128" :disabled="building"></label>
            <template v-if="preset === 'whatsapp-static-sticker'">
              <label class="check-row"><input v-model="pack" type="checkbox" :disabled="building"> Include WhatsApp Android sample app assets</label>
              <template v-if="pack">
                <label>Shared emoji tag<input v-model="tag" type="text" maxlength="16" :disabled="building"></label>
                <p class="field-note">Include 3–30 verified stickers, a collection name, and a publisher. The first verified sticker supplies the 96 px tray image. Add these assets to the Android sample app to install the pack.</p>
                <a class="text-link" href="https://github.com/WhatsApp/stickers/blob/main/Android/README.md">WhatsApp Android instructions</a>
              </template>
            </template>
          </div>
        </details>
        <p class="field-note">{{ usable.length }} eligible for ZIP. Files outside the preset limit can still be downloaded individually.</p>
        <button type="button" class="button button-secondary" :disabled="!usable.length || !!job || building || !canMakePack" @click="makeArchive"><Archive :size="17" /> {{ building ? 'Building ZIP…' : 'Build ZIP' }}</button>
        <a v-if="archive" class="button button-primary" :href="archive.url" :download="archive.name"><Download :size="17" /> Download ZIP</a>
        <p v-if="problem" class="inline-error" role="alert">{{ problem }}</p>
        <p class="field-note" role="status">{{ note }}</p>
      </section>
    </div>
    <NuxtLink class="text-link mt-5" to="/generator/">Open the single-file editor</NuxtLink>
  </section>
</template>
