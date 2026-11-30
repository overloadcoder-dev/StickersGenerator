<script setup lang="ts">
import { FolderOpen, X } from 'lucide-vue-next'
import { readProjectRecord, updateCustomPresets, writeProjectRecord, type CustomPreset, type ProjectDraft } from '~/lib/utilities/projectStorage'

const props = defineProps<{
  hasSource: boolean
  busy: boolean
  customSettings?: Omit<CustomPreset, 'id' | 'name'>
  captureDraft: () => ProjectDraft | undefined
  restoreDraft: (draft: ProjectDraft) => Promise<void>
}>()
const emit = defineEmits<{ preset: [preset: CustomPreset] }>()
const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const draft = shallowRef<ProjectDraft>()
const presets = shallowRef<CustomPreset[]>([])
const presetName = ref('')
const notice = ref('')
const failure = ref('')
const working = ref(false)
const dateLabel = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })
const shown = ref(false)

async function perform(operation: () => Promise<void>) {
  if (working.value) return
  working.value = true
  failure.value = ''
  notice.value = ''
  try {
    await operation()
  } catch (error) {
    if (error instanceof DOMException && error.name === 'QuotaExceededError') failure.value = 'Browser storage is full. Clear the saved draft or free space and try again.'
    else if (error instanceof DOMException && error.name === 'SecurityError') failure.value = 'Local storage is blocked for this site. You can keep editing and downloading.'
    else failure.value = error instanceof Error ? error.message : 'Could not access the local project.'
  } finally {
    working.value = false
  }
}

function open() {
  shown.value = true
  dialog.value?.showModal()
  void perform(async () => {
    const [saved, settings] = await Promise.all([readProjectRecord('draft'), readProjectRecord('presets')])
    draft.value = saved?.version === 1 ? saved : undefined
    presets.value = settings ?? []
  })
}

function saveDraft() {
  void perform(async () => {
    const snapshot = props.captureDraft()
    if (!snapshot) return
    await writeProjectRecord('draft', snapshot)
    draft.value = snapshot
    notice.value = 'Draft saved on this device.'
  })
}

function restore() {
  void perform(async () => {
    if (!draft.value) return
    await props.restoreDraft(draft.value)
    dialog.value?.close()
  })
}

function deleteDraft() {
  void perform(async () => {
    await writeProjectRecord('draft', undefined)
    draft.value = undefined
    notice.value = 'Saved draft deleted.'
  })
}

function savePreset() {
  void perform(async () => {
    const name = presetName.value.trim()
    const settings = props.customSettings
    if (!name || !settings) return
    let replaced = false
    presets.value = await updateCustomPresets(items => {
      const existing = items.find(preset => preset.name.toLowerCase() === name.toLowerCase())
      if (!existing && items.length >= 8) throw new Error('Remove a preset before saving another. Up to eight presets can be saved.')
      const next = { ...settings, id: existing?.id ?? crypto.randomUUID(), name }
      replaced = !!existing
      return existing ? items.map(item => item.id === existing.id ? next : item) : [...items, next]
    })
    presetName.value = ''
    notice.value = replaced ? 'Custom preset updated.' : 'Custom preset saved.'
  })
}

function deletePreset(id: string) {
  void perform(async () => {
    presets.value = await updateCustomPresets(items => items.filter(item => item.id !== id))
    notice.value = 'Custom preset deleted.'
  })
}
</script>

<template>
  <button type="button" class="button button-secondary project-trigger" @click="open"><FolderOpen :size="17" /> Project</button>
  <dialog ref="dialog" class="studio-dialog" aria-labelledby="project-heading" @close="shown = false">
    <header class="dialog-header">
      <div><h2 id="project-heading">Project</h2><p>Save a draft or reuse your own export settings on this device.</p></div>
      <button type="button" class="icon-button" aria-label="Close project" autofocus @click="dialog?.close()"><X :size="18" /></button>
    </header>
    <section class="dialog-section" aria-labelledby="draft-heading">
      <h3 id="draft-heading">Saved draft</h3>
      <p v-if="draft" class="draft-description"><strong>{{ draft.source.name }}</strong><br>{{ dateLabel.format(draft.savedAt) }}</p>
      <p v-else class="field-note">Save one source file and its current settings. Browser storage can be cleared at any time.</p>
      <div class="dialog-actions">
        <button type="button" class="button button-primary" :disabled="!hasSource || busy || working" @click="saveDraft">{{ draft ? 'Update draft' : 'Save draft' }}</button>
        <button v-if="draft" type="button" class="button button-secondary" :disabled="busy || working" @click="restore">Restore draft</button>
        <button v-if="draft" type="button" class="text-button" :disabled="working" @click="deleteDraft">Delete saved draft</button>
      </div>
      <p v-if="draft && hasSource" class="field-note">Restoring replaces the active source and edits.</p>
    </section>
    <section class="dialog-section" aria-labelledby="custom-presets-heading">
      <h3 id="custom-presets-heading">Saved custom presets</h3>
      <form v-if="customSettings" class="preset-form" @submit.prevent="savePreset">
        <label>Preset name<input v-model="presetName" type="text" maxlength="40" placeholder="Chat icon"></label>
        <button type="submit" class="button button-secondary" :disabled="!presetName.trim() || working">Save preset</button>
      </form>
      <p v-else class="field-note">Choose Custom size in the photo editor to save its settings.</p>
      <ul v-if="presets.length" class="custom-preset-list">
        <li v-for="preset in presets" :key="preset.id">
          <button type="button" class="button button-secondary" :disabled="busy || working" @click="emit('preset', preset); dialog?.close()">{{ preset.name }} · {{ preset.width }} × {{ preset.height }}</button>
          <button type="button" class="icon-button" :aria-label="'Delete preset ' + preset.name" :disabled="working" @click="deletePreset(preset.id)"><X :size="16" /></button>
        </li>
      </ul>
    </section>
    <LazyOfflineControls v-if="shown" />
    <p v-if="failure" class="inline-error" role="alert">{{ failure }}</p>
    <p class="field-note dialog-notice" role="status">{{ notice }}</p>
  </dialog>
</template>
