import { removeSampledColor, type SampledColor } from './colorRemoval'
import { EraserMask, type MaskPoint, type MaskStroke } from './eraserMask'
import { fitScale, fillScale } from './transforms'

export interface EditSettings {
  x: number
  y: number
  zoom: number
  rotation: number
  flipX: boolean
  flipY: boolean
  padding: number
  fill: boolean
  sampledColor?: SampledColor
  contiguousColor?: boolean
  tolerance: number
  softness: number
  outline: number
  outlineColor: string
  shadow: boolean
  strokes: MaskStroke[]
}
export type SourceImage = ImageBitmap | HTMLImageElement
export interface OutputSize { width: number; height: number }
export const initialEdits = (): EditSettings => ({
  x: 0, y: 0, zoom: 100, rotation: 0, flipX: false, flipY: false,
  padding: 8, fill: false, tolerance: 30, softness: 22,
  outline: 0, outlineColor: '#ffffff', shadow: false, strokes: [],
})

export async function decodeImage(blob: Blob): Promise<SourceImage> {
  if (typeof createImageBitmap === 'function') {
    try { return await createImageBitmap(blob) } catch { /* Allow browser image decoder fallback. */ }
  }
  const url = URL.createObjectURL(blob)
  const image = new Image()
  try {
    image.src = url
    await image.decode()
    return image
  } catch {
    throw new Error('Your browser could not decode this image. Try another file or convert it to PNG.')
  } finally { URL.revokeObjectURL(url) }
}

export function releaseImage(source?: SourceImage) {
  if (source && 'close' in source) source.close()
}

function canvasAt(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}

function transform(source: SourceImage, e: EditSettings, size: OutputSize) {
  const scaleFor = e.fill ? fillScale : fitScale
  const scale = scaleFor(source.width, source.height, size.width, size.height, e.padding / 100) * e.zoom / 100
  const angle = e.rotation * Math.PI / 180
  const x = size.width * (0.5 + e.x / 100)
  const y = size.height * (0.5 + e.y / 100)
  return { x, y, scale, angle, flipX: e.flipX ? -1 : 1, flipY: e.flipY ? -1 : 1 }
}

export function outputBrushSize(source: SourceImage, edits: EditSettings, size: OutputSize, percentage: number) {
  return Math.min(source.width, source.height) * transform(source, edits, size).scale * percentage / 100
}

export function sourcePoint(source: SourceImage, e: EditSettings, size: OutputSize, point: MaskPoint): MaskPoint {
  const t = transform(source, e, size)
  const x = point.x * size.width - t.x
  const y = point.y * size.height - t.y
  const c = Math.cos(t.angle)
  const s = Math.sin(t.angle)
  return {
    x: 0.5 + (x * c + y * s) / (t.scale * source.width) * t.flipX,
    y: 0.5 + (-x * s + y * c) / (t.scale * source.height) * t.flipY,
  }
}

export function sampleSource(source: SourceImage, point: MaskPoint): SampledColor | undefined {
  if (point.x < 0 || point.x >= 1 || point.y < 0 || point.y >= 1) return
  const sample = canvasAt(1, 1).getContext('2d', { willReadFrequently: true })!
  sample.drawImage(source, Math.floor(point.x * source.width), Math.floor(point.y * source.height), 1, 1, 0, 0, 1, 1)
  const pixel = sample.getImageData(0, 0, 1, 1).data
  if (pixel[3]) return { r: pixel[0]!, g: pixel[1]!, b: pixel[2]!, x: point.x, y: point.y }
}

export class StickerRenderer {
  private readonly layer = canvasAt(1, 1)
  private readonly cutout = canvasAt(1, 1)
  private readonly silhouette = canvasAt(1, 1)
  private readonly mask = new EraserMask(1, 1)
  private colorBuffer?: HTMLCanvasElement
  private colorKey = ''
  private source?: SourceImage

  clear() {
    this.source = undefined
    this.colorBuffer = undefined
    this.colorKey = ''
    this.mask.resize(1, 1)
    for (const canvas of [this.layer, this.cutout, this.silhouette]) canvas.width = canvas.height = 1
  }

  draw(canvas: HTMLCanvasElement, source: SourceImage, e: EditSettings, size: OutputSize, flatten?: string, outputSize = size, preparedColor?: ImageBitmap | null) {
    const { width, height } = size
    const props = transform(source, e, size)
    const content = this.editPixels(source, e, preparedColor)
    const layer = this.prepare(this.layer, width, height)
    layer.save()
    layer.translate(props.x, props.y)
    layer.rotate(props.angle)
    layer.scale(props.scale * props.flipX, props.scale * props.flipY)
    layer.drawImage(content, -source.width / 2, -source.height / 2, source.width, source.height)
    layer.restore()
    const ctx = this.prepare(canvas, width, height)
    if (flatten) { ctx.fillStyle = flatten; ctx.fillRect(0, 0, width, height) }
    const ratio = Math.min(width, height) / 512
    if (e.outline > 0) {
      const outline = this.prepare(this.silhouette, width, height)
      outline.drawImage(this.layer, 0, 0)
      outline.globalCompositeOperation = 'source-in'
      outline.fillStyle = e.outlineColor
      outline.fillRect(0, 0, width, height)
      outline.globalCompositeOperation = 'source-over'
      const radius = e.outline * Math.min(width / outputSize.width, height / outputSize.height)
      for (let step = 0; step < 24; step++) {
        const angle = step * Math.PI / 12
        ctx.drawImage(this.silhouette, Math.cos(angle) * radius, Math.sin(angle) * radius)
      }
    }
    if (e.shadow) {
      ctx.save()
      ctx.shadowColor = 'rgba(25, 20, 50, .35)'
      ctx.shadowBlur = 14 * ratio
      ctx.shadowOffsetY = 8 * ratio
      ctx.drawImage(this.layer, 0, 0)
      ctx.restore()
    } else ctx.drawImage(this.layer, 0, 0)
  }

  private prepare(canvas: HTMLCanvasElement, width: number, height: number) {
    if (canvas.width !== width) canvas.width = width
    if (canvas.height !== height) canvas.height = height
    const ctx = canvas.getContext('2d', { willReadFrequently: canvas === this.colorBuffer })!
    ctx.clearRect(0, 0, width, height)
    return ctx
  }

  private editPixels(source: SourceImage, e: EditSettings, preparedColor?: ImageBitmap | null) {
    if (this.source !== source) {
      this.clear()
      this.source = source
    }
    if (!e.sampledColor && !e.strokes.length) return source
    const factor = Math.min(1, 2048 / Math.max(source.width, source.height))
    const width = Math.max(1, Math.round(source.width * factor))
    const height = Math.max(1, Math.round(source.height * factor))
    let pixels: CanvasImageSource = source
    if (e.sampledColor && preparedColor === undefined) {
      const color = e.sampledColor
      const key = [color.r, color.g, color.b, e.tolerance, e.softness, e.contiguousColor, color.x, color.y].join(',')
      if (key !== this.colorKey || !this.colorBuffer) {
        this.colorBuffer ??= canvasAt(width, height)
        const ctx = this.prepare(this.colorBuffer, width, height)
        ctx.drawImage(source, 0, 0, width, height)
        ctx.putImageData(removeSampledColor(ctx.getImageData(0, 0, width, height), color, e.tolerance, e.softness, e.contiguousColor), 0, 0)
        this.colorKey = key
      }
      pixels = this.colorBuffer
    }
    if (e.sampledColor && preparedColor) pixels = preparedColor
    if (!e.strokes.length) return pixels
    if (this.mask.canvas.width !== width || this.mask.canvas.height !== height) this.mask.resize(width, height)
    this.mask.update(e.strokes)
    const ctx = this.prepare(this.cutout, width, height)
    ctx.drawImage(pixels, 0, 0, width, height)
    ctx.globalCompositeOperation = 'destination-out'
    ctx.drawImage(this.mask.canvas, 0, 0)
    ctx.globalCompositeOperation = 'source-over'
    return this.cutout
  }
}
