import type { EditSettings, SourceImage } from '~/lib/editor/render'
import type { ColorRequest, ColorResponse } from '~/lib/editor/colorWorker'

type Settings = Exclude<ColorRequest, { image: ImageBitmap }>

export function usePreviewColor(source: () => SourceImage | undefined, edits: () => EditSettings) {
  const layer = shallowRef<ImageBitmap | null | undefined>()
  const updating = ref(false)
  let worker: Worker | undefined
  let previousSource: SourceImage | undefined
  let failed = false
  let next: Settings | undefined
  let working = false
  let ready = false
  let timer: ReturnType<typeof setTimeout> | undefined

  function clear() {
    clearTimeout(timer)
    worker?.terminate()
    worker = undefined
    layer.value?.close()
    layer.value = undefined
    next = undefined
    working = ready = updating.value = false
  }

  function fallback() {
    clear()
    failed = true
  }

  function dispatch() {
    if (!worker || !ready || working || !next) return
    working = true
    worker.postMessage(next satisfies ColorRequest)
    next = undefined
  }

  function allocate(image: SourceImage) {
    try {
      const active = new Worker(new URL('../lib/editor/colorWorker.ts', import.meta.url), { type: 'module' })
      worker = active
      active.onerror = () => { if (worker === active) fallback() }
      active.onmessage = ({ data }: MessageEvent<ColorResponse>) => {
        if (worker !== active) {
          if ('image' in data) data.image.close()
          return
        }
        if ('error' in data) { fallback(); return }
        layer.value?.close()
        layer.value = data.image
        working = false
        updating.value = !!next
        dispatch()
      }
      void createImageBitmap(image).then(bitmap => {
        if (worker !== active) { bitmap.close(); return }
        active.postMessage({ image: bitmap } satisfies ColorRequest, [bitmap])
        ready = true
        dispatch()
      }).catch(() => { if (worker === active) fallback() })
    } catch {
      fallback()
    }
  }

  watch([source, () => edits().sampledColor, () => edits().tolerance, () => edits().softness, () => edits().contiguousColor], ([image, color, tolerance, softness, contiguous]) => {
    if (!import.meta.client) return
    if (image !== previousSource) {
      clear()
      failed = false
      previousSource = image
    }
    if (!image || !color) { clear(); return }
    if (failed || image.width * image.height <= 1024 ** 2 || typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') return
    layer.value ??= null
    updating.value = true
    next = { color: { ...color }, tolerance, softness, contiguous: !!contiguous }
    if (!worker) allocate(image)
    clearTimeout(timer)
    timer = setTimeout(dispatch, 65)
  }, { immediate: true, flush: 'post' })

  onBeforeUnmount(clear)
  return { layer, updating }
}
