import { removeSampledColor, type SampledColor } from './colorRemoval'

export type ColorRequest = { image: ImageBitmap } | { color: SampledColor; tolerance: number; softness: number; contiguous: boolean }
export type ColorResponse = { image: ImageBitmap } | { error: true }

let surface: OffscreenCanvas | undefined
let original: ImageData | undefined
const send = (message: ColorResponse, transfers: Transferable[] = []) => self.postMessage(message, { transfer: transfers })

self.addEventListener('message', (event: MessageEvent<ColorRequest>) => {
  try {
    const request = event.data
    if ('image' in request) {
      const { image } = request
      try {
        const scale = Math.min(1, 2048 / Math.max(image.width, image.height))
        surface = new OffscreenCanvas(Math.max(1, Math.round(image.width * scale)), Math.max(1, Math.round(image.height * scale)))
        const context = surface.getContext('2d', { willReadFrequently: true })!
        context.drawImage(image, 0, 0, surface.width, surface.height)
        original = context.getImageData(0, 0, surface.width, surface.height)
      } finally { image.close() }
      return
    }
    if (!surface || !original) throw new Error('Color worker has no source image')
    const pixels = new ImageData(new Uint8ClampedArray(original.data), original.width, original.height)
    const cleaned = removeSampledColor(pixels, request.color, request.tolerance, request.softness, request.contiguous)
    surface.getContext('2d')!.putImageData(cleaned, 0, 0)
    const image = surface.transferToImageBitmap()
    send({ image }, [image])
  } catch {
    send({ error: true })
  }
})
