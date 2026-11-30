import { staticProfiles, motionProfiles, customProfile, motionEnabled } from '~/lib/config/studioProfiles'
import { History } from '~/lib/editor/history'
import { decodeImage, initialEdits, releaseImage, StickerRenderer, type EditSettings, type SourceImage } from '~/lib/editor/render'
import { frameTiming, identifyFile, inspectMedia, mediaExtension, type MediaInfo } from '~/lib/processing/media'
import { encodeStatic, canvasToBlob } from '~/lib/processing/static/encoder'
import { measureFirstFrame, verifyImage } from '~/lib/processing/static/verify'
import { createComplianceReport, type ComplianceCheck, type OutputFacts } from '~/lib/processing/compliance/report'
import { getQuickVariantPresets, type QuickVariantPreset } from '~/lib/processing/animated/quickVariants'
import type { AnimatedEngine } from '~/lib/processing/animated/engine'
import { normalizeFilename } from '~/lib/utilities/filename'

type Mode = 'photo' | 'animation'
export interface DownloadResult { url: string; filename: string; facts: OutputFacts; checks: ComplianceCheck[]; label: string; actions: string[]; looping?: boolean; variantId?: QuickVariantPreset['id'] }
interface Job { controller: AbortController; stop?: () => void }
interface Photo { file: File; source: SourceImage; info: MediaInfo; url: string }
export interface MotionClip { file: File; info: MediaInfo; url: string; poster?: string }

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

export function useStickerWorkspace(initialMode: Mode, requestedPreset?: string) {
  const base = useRuntimeConfig().app.baseURL
  const mode = ref<Mode>(initialMode)
  const photoPreset = ref(staticProfiles.find(p => p.id === requestedPreset)?.id || staticProfiles[0]!.id)
  const motionPreset = ref(motionProfiles.find(p => p.id === requestedPreset)?.id || 'wechat-animated-emoji')
  const profile = computed(() => (mode.value === 'photo' ? staticProfiles.find(p => p.id === photoPreset.value) : motionProfiles.find(p => p.id === motionPreset.value))!)
  const mime = ref(staticProfiles.find(p => p.id === photoPreset.value)!.preferredFormat)
  const customWidth = ref(512)
  const customHeight = ref(512)
  const locked = ref(true)
  const flatten = ref('#ffffff')
  const reducePng = ref(true)
  const size = computed(() => profile.value.id === customProfile.id ? { width: customWidth.value, height: customHeight.value } : { width: profile.value.outputWidth, height: profile.value.outputHeight })
  const photo = shallowRef<Photo>()
  const clip = shallowRef<MotionClip>()
  const history = new History<EditSettings>(initialEdits(), value => ({ ...value }))
  const edits = shallowRef(history.value)
  const canUndo = ref(false)
  const canRedo = ref(false)
  const dragEdits = shallowRef<EditSettings>()
  const importError = ref('')
  const importing = ref(false)
  const photoResults = shallowRef<DownloadResult[]>([])
  const quickResults = shallowRef<DownloadResult[]>([])
  const trimmedResults = shallowRef<DownloadResult[]>([])
  const advanced = ref(false)
  const motionResults = computed(() => advanced.value ? trimmedResults.value : quickResults.value)
  const photoStage = ref('')
  const motionStage = ref('')
  const photoError = ref('')
  const motionError = ref('')
  const photoJob = shallowRef<Job>()
  const motionJob = shallowRef<Job>()
  const status = ref('')
  const start = ref<number | string>(0)
  const end = ref<number | string>(3)
  const fps = ref(18)
  const motionDurationLimit = computed(() => profile.value.maxDurationSeconds ?? 6)
  const motionVariants = computed(() => getQuickVariantPresets(profile.value))
  const effectiveFps = computed(() => Math.min(fps.value, profile.value.maxFps ?? fps.value))
  const motionQuickNote = computed(() => {
    const target = profile.value
    const limit = motionDurationLimit.value
    const duration = clip.value?.info.duration
    const baseNote = duration === undefined ? `Quick export uses up to the first ${limit} s.`
      : `Quick export starts at 0 s and uses up to ${Math.min(duration, limit).toFixed(2)} s.`
    if (!target.maxFrames) return baseNote
    const longest = Math.min(duration ?? limit, limit)
    const shortened = motionVariants.value.filter(variant => target.maxFrames! / variant.fps < longest - 1e-9)
    if (!shortened.length) return baseNote
    return `${baseNote} The ${target.maxFrames}-frame limit shortens ${shortened.map(variant => `${variant.recommended ? 'Recommended' : variant.label} to ${(target.maxFrames! / variant.fps).toFixed(2)} s at ${variant.fps} FPS`).join(', ')}.`
  })
  const trimIssue = computed(() => {
    const sourceDuration = clip.value?.info.duration
    if (sourceDuration === undefined) return ''
    if (typeof start.value !== 'number' || typeof end.value !== 'number' ||
      !Number.isFinite(start.value) || !Number.isFinite(end.value) ||
      start.value < 0 || end.value <= start.value || end.value > sourceDuration + 0.001) {
      return 'Enter a start and end within the source clip. The end must be after the start.'
    }
    const duration = end.value - start.value
    if (duration > motionDurationLimit.value + 1e-9) return `Select ${motionDurationLimit.value} seconds or less for this preset.`
    if (duration <= 1 / effectiveFps.value) return 'Select a longer range or raise the target frame rate to export at least two frames.'
    const frameLimit = profile.value.maxFrames
    if (frameLimit && duration * effectiveFps.value > frameLimit + 1e-9) return `Select a shorter range or lower the target frame rate to fit the ${frameLimit}-frame limit.`
    return ''
  })
  let importJob: AbortController | undefined
  let engine: AnimatedEngine | undefined

  function syncHistory() {
    edits.value = history.value
    dragEdits.value = undefined
    canUndo.value = history.canUndo
    canRedo.value = history.canRedo
  }

  function updateEdits(patch: Partial<EditSettings>, commit = true) {
    const next = { ...edits.value, ...patch }
    if (commit) { history.push(next); syncHistory() }
    else dragEdits.value = next
  }
  function undo() { history.undo(); syncHistory() }
  function selectPreset(which: Mode, id?: string) {
    if (which === 'photo' && id && staticProfiles.some(p => p.id === id)) photoPreset.value = id
    if (which === 'animation' && id && motionProfiles.some(p => p.id === id)) motionPreset.value = id
  }
  function redo() { history.redo(); syncHistory() }
  function resetEdits() { history.push(initialEdits()); syncHistory() }

  function releaseResults(results: typeof photoResults) {
    for (const result of results.value) URL.revokeObjectURL(result.url)
    results.value = []
  }

  function invalidate(which: Mode, scope: 'both' | 'quick' | 'trimmed' = 'both') {
    const job = which === 'photo' ? photoJob : motionJob
    job.value?.controller.abort()
    job.value?.stop?.()
    job.value = undefined
    if (which === 'photo') {
      releaseResults(photoResults)
      photoStage.value = ''
      photoError.value = ''
    } else {
      if (scope !== 'trimmed') releaseResults(quickResults)
      if (scope !== 'quick') releaseResults(trimmedResults)
      motionStage.value = ''
      motionError.value = ''
    }
  }

  function cancel(which: Mode) {
    const job = which === 'photo' ? photoJob : motionJob
    job.value?.controller.abort()
    job.value?.stop?.()
    job.value = undefined
    if (which === 'photo') photoStage.value = ''
    else motionStage.value = ''
    status.value = 'Export cancelled. You can try again.'
  }

  watch([edits, photoPreset, mime, customWidth, customHeight, flatten, reducePng], () => invalidate('photo'), { flush: 'sync' })
  watch(motionPreset, () => invalidate('animation'), { flush: 'sync' })
  watch([start, end, fps], () => invalidate('animation', 'trimmed'), { flush: 'sync' })
  watch(advanced, () => {
    if (motionJob.value) cancel('animation')
    motionError.value = ''
  }, { flush: 'sync' })
  watch(photoPreset, (id) => {
    mime.value = staticProfiles.find(p => p.id === id)!.preferredFormat
  })

  function setDimension(axis: 'width' | 'height', raw: number) {
    if (!Number.isFinite(raw)) return
    const field = axis === 'width' ? customWidth : customHeight
    const other = axis === 'width' ? customHeight : customWidth
    const ratio = other.value / field.value
    const value = Math.round(clamp(raw, locked.value ? Math.max(16, 16 / ratio) : 16, locked.value ? Math.min(2048, 2048 / ratio) : 2048))
    field.value = value
    if (locked.value) other.value = Math.round(value * ratio)
  }

  function releaseClip() {
    if (!clip.value) return
    URL.revokeObjectURL(clip.value.url)
    if (clip.value.poster) URL.revokeObjectURL(clip.value.poster)
    clip.value = undefined
  }

  function releasePhoto() {
    if (!photo.value) return
    releaseImage(photo.value.source)
    URL.revokeObjectURL(photo.value.url)
    photo.value = undefined
  }

  async function nextImport(loadFile: (signal: AbortSignal) => Promise<File>) {
    importJob?.abort()
    const operation = new AbortController()
    importJob = operation
    const { signal } = operation
    importing.value = true
    importError.value = ''
    let url: string | undefined
    let poster: string | undefined
    let decoded: SourceImage | undefined
    try {
      const file = await loadFile(signal)
      signal.throwIfAborted()
      const info = await identifyFile(file, matchMedia('(pointer: coarse)').matches)
      const filename = file.name.replace(/\.[^.]*$/, '') + '.' + mediaExtension[info.mime]
      const normalized = new File([file], filename, { type: info.mime === 'image/apng' ? 'image/png' : info.mime })
      url = URL.createObjectURL(normalized)
      if (info.video) {
        const video = document.createElement('video')
        video.muted = true
        video.preload = 'metadata'
        video.src = url
        try {
          await new Promise<void>((resolve, reject) => {
            video.onloadedmetadata = () => resolve()
            video.onerror = () => reject(new Error('This browser cannot preview the clip. Try converting it to MP4 (H.264) or GIF.'))
            signal.addEventListener('abort', () => reject(signal.reason), { once: true })
          })
          if (!Number.isFinite(video.duration) || video.duration > 10) throw new Error('Choose a clip that is 10 seconds or shorter.')
          if (Math.max(video.videoWidth, video.videoHeight) > 4096) throw new Error('Resize the clip to 4096 px per side or smaller.')
          Object.assign(info, { duration: video.duration, width: video.videoWidth, height: video.videoHeight })
        } finally { video.removeAttribute('src'); video.load() }
      } else {
        decoded = await decodeImage(normalized)
        if (Math.max(decoded.width, decoded.height) > 4096) throw new Error('Resize the image to 4096 px per side or smaller.')
        Object.assign(info, { width: decoded.width, height: decoded.height })
        if (info.animated) {
          const canvas = document.createElement('canvas')
          const scale = Math.min(1, 360 / Math.max(decoded.width, decoded.height))
          canvas.width = Math.max(1, Math.round(decoded.width * scale))
          canvas.height = Math.max(1, Math.round(decoded.height * scale))
          canvas.getContext('2d')!.drawImage(decoded, 0, 0, canvas.width, canvas.height)
          poster = URL.createObjectURL(await canvasToBlob(canvas, 'image/png'))
        }
      }
      signal.throwIfAborted()
      if (info.animated) {
        invalidate('animation')
        releaseClip()
        clip.value = { file, info, url, poster }
        start.value = 0
        const motionTarget = motionProfiles.find(p => p.id === motionPreset.value)!
        const frameLimit = motionTarget.maxFrames ?? Infinity
        const defaultDuration = Math.min(info.duration ?? 3, 3, motionTarget.maxDurationSeconds ?? Infinity, frameLimit / Math.min(fps.value, motionTarget.maxFps ?? fps.value))
        end.value = Math.floor(defaultDuration * 1000 + 1e-9) / 1000
        mode.value = 'animation'
        poster = undefined
      } else if (decoded) {
        invalidate('photo')
        releasePhoto()
        photo.value = { file, source: decoded, info, url }
        decoded = undefined
        history.reset(initialEdits())
        syncHistory()
        mode.value = 'photo'
      }
      url = undefined
      status.value = `${file.name} is ready.`
    } catch (error) {
      if (!signal.aborted) importError.value = error instanceof Error ? error.message : 'Could not open this file.'
    } finally {
      releaseImage(decoded)
      if (url) URL.revokeObjectURL(url)
      if (poster) URL.revokeObjectURL(poster)
      if (operation === importJob) { importing.value = false; importJob = undefined }
    }
  }

  async function exportPhoto() {
    if (!photo.value || photoJob.value) return
    const current = photo.value
    const target = { ...profile.value, outputWidth: size.value.width, outputHeight: size.value.height }
    const format = mime.value
    const currentEdits = structuredClone(edits.value)
    invalidate('photo')
    const job = { controller: new AbortController() }
    photoJob.value = job
    const { signal } = job.controller
    photoStage.value = 'Rendering sticker…'
    const renderer = new StickerRenderer()
    try {
      await new Promise<void>(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)))
      signal.throwIfAborted()
      const canvas = document.createElement('canvas')
      renderer.draw(canvas, current.source, currentEdits, size.value, format === 'image/jpeg' ? flatten.value : undefined)
      photoStage.value = 'Encoding and checking the file…'
      const result = await encodeStatic(canvas, format, target.maxBytes, target.byteComparison, signal, reducePng.value)
      signal.throwIfAborted()
      const facts = await verifyImage(result.blob, format, target.outputWidth, target.outputHeight)
      signal.throwIfAborted()
      photoResults.value = [{
        url: URL.createObjectURL(result.blob), filename: normalizeFilename(current.file.name, target.platform, target.assetKind, facts.mime),
        facts, checks: createComplianceReport(target, facts), actions: result.actions, label: 'Sticker export',
      }]
      status.value = 'Sticker export is ready to download.'
    } catch (error) {
      if (!signal.aborted) photoError.value = error instanceof Error ? error.message : 'Could not create a sticker.'
    } finally {
      renderer.clear()
      if (job === photoJob.value) { photoJob.value = undefined; photoStage.value = '' }
    }
  }

  async function exportMotion(alternatives = false) {
    if (!clip.value || motionJob.value || !motionEnabled(profile.value)) return
    const current = clip.value
    const target = { ...profile.value }
    const trimmed = advanced.value
    const outputs = trimmed ? trimmedResults : quickResults
    if (trimmed && trimIssue.value) { motionError.value = trimIssue.value; return }
    const sourceDuration = current.info.duration ?? 3
    const trimStart = trimmed ? Number(start.value) : 0
    const duration = Math.min(trimmed ? Number(end.value) - trimStart : sourceDuration, sourceDuration - trimStart, motionDurationLimit.value)
    if (!Number.isFinite(duration) || duration <= 0) { motionError.value = 'Choose a longer clip or trim range.'; return }
    const variants = motionVariants.value
    const requests = trimmed ? [{ id: 'balanced' as const, label: 'Trimmed export', fps: fps.value, colors: 128 }]
      : alternatives ? variants.filter(variant => !variant.recommended && !outputs.value.some(output => output.variantId === variant.id))
        : variants.filter(variant => variant.recommended).map(variant => ({ ...variant, label: 'Recommended' }))
    if (!requests.length) return
    motionError.value = ''
    const job: Job = { controller: new AbortController(), stop: () => { engine?.cancel(); engine = undefined } }
    motionJob.value = job
    const { signal } = job.controller
    const stage = (message: string) => { if (!signal.aborted) motionStage.value = message + '…' }
    stage('Preparing animation tools')
    try {
      const { AnimatedEngine } = await import('~/lib/processing/animated/engine')
      signal.throwIfAborted()
      engine ??= new AnimatedEngine(base)
      const worker = engine
      await worker.load(stage)
      signal.throwIfAborted()
      const input = new File([current.file], 'clip.' + mediaExtension[current.info.mime], { type: current.info.mime })
      for (const request of requests) {
        try {
          const requestFps = Math.min(request.fps, target.maxFps ?? request.fps)
          const requestedDuration = Math.min(duration, (target.maxFrames ?? Infinity) / requestFps)
          const rendered = await worker.transcode(input, target, { trimStart, duration: requestedDuration, fps: requestFps, colors: request.colors, onStage: stage })
          stage('Verifying animation bytes')
          const measured = inspectMedia(new Uint8Array(await rendered.blob.arrayBuffer()))
          signal.throwIfAborted()
          if (!measured || measured.mime !== target.preferredFormat || !measured.animated || !measured.frames || measured.frames < 2 || !measured.width || !measured.height || !measured.frameDelays || rendered.frames !== measured.frames) throw new Error('The export did not verify as a multi-frame animation. Try a longer selection or a higher frame rate.')
          const timing = frameTiming(measured.frameDelays)
          if (!timing.duration) throw new Error('The exported animation has no usable frame delays. Try a different target frame rate.')
          const browserBlob = measured.mime === 'image/apng' ? new Blob([rendered.blob], { type: 'image/png' }) : rendered.blob
          const transparentFrames = rendered.transparentFrames
          const transparent = transparentFrames === undefined
            ? await measureFirstFrame(browserBlob, measured.width, measured.height)
            : transparentFrames > 0
          signal.throwIfAborted()
          const facts: OutputFacts = {
            mime: measured.mime, bytes: rendered.blob.size, width: measured.width, height: measured.height, duration: timing.duration,
            fps: timing.averageFps, peakFps: timing.peakFps, zeroDelayFrames: timing.zeroDelayFrames, frames: measured.frames,
            audioRemoved: rendered.audioRemoved, transparent, transparentFrames,
            transparencyScope: transparentFrames === undefined ? 'first-frame' : 'all-frames',
          }
          const checks = createComplianceReport(target, facts)
          checks.push({ label: 'Looping', detail: measured.looping ? 'Loops continuously' : 'Continuous loop missing', status: measured.looping ? 'pass' : 'fail' })
          const previous = outputs.value.find(output => output.variantId === request.id)
          const actions = [`Requested ${requestFps} FPS over ${trimStart.toFixed(3)}–${(trimStart + requestedDuration).toFixed(3)} s of the source.`]
          if (requestedDuration < duration - 1e-9) actions.push(`The ${target.maxFrames}-frame limit shortened the source range.`)
          if (transparentFrames === undefined && (target.requiresTransparency || target.recommendsTransparency)) actions.push('Transparency checks sample the first exported frame in this browser.')
          outputs.value = [...outputs.value.filter(output => output !== previous), {
            url: URL.createObjectURL(browserBlob), filename: normalizeFilename(current.file.name, target.platform, trimmed ? target.assetKind : `${target.assetKind}-${request.id}`, measured.mime),
            label: request.label, variantId: request.id, facts, checks, looping: measured.looping, actions,
          }]
          if (previous) URL.revokeObjectURL(previous.url)
          status.value = `${request.label} is ready to download.`
        } catch (error) {
          if (signal.aborted || !alternatives) throw error
          motionError.value = `Some alternatives could not be generated. ${error instanceof Error ? error.message : ''}`
        }
      }
    } catch (error) {
      if (!signal.aborted) {
        motionError.value = error instanceof Error ? error.message : 'Could not export the clip.'
        job.stop?.()
      }
    } finally {
      if (job === motionJob.value) { motionJob.value = undefined; motionStage.value = '' }
    }
  }

  function remove(which: Mode) {
    importJob?.abort()
    importError.value = ''
    invalidate(which)
    if (which === 'photo') { releasePhoto(); history.reset(initialEdits()); syncHistory() }
    else { releaseClip(); engine?.cancel(); engine = undefined }
  }

  onBeforeUnmount(() => { remove('photo'); remove('animation') })

  return { mode, profile, photoPreset, motionPreset, mime, customWidth, customHeight, locked, size, flatten, reducePng, edits, dragEdits, canUndo, canRedo, updateEdits, undo, redo, resetEdits, setDimension, selectPreset, photo, clip, importing, importError, nextImport, remove, photoResults, motionResults, photoStage, motionStage, photoError, motionError, photoJob, motionJob, exportPhoto, exportMotion, cancel, status, start, end, fps, advanced, motionDurationLimit, trimIssue, motionQuickNote }
}
