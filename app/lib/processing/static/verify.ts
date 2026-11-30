import { decodeImage, releaseImage } from '../../editor/render'
import type { OutputFacts } from '../compliance/report'
import { inspectMedia } from '../media'

export async function verifyImage(blob: Blob, mime: string, width: number, height: number): Promise<OutputFacts> {
  const media = inspectMedia(new Uint8Array(await blob.arrayBuffer()))
  if (!media || media.mime !== mime || media.animated) throw new Error('The browser returned a different format. Choose PNG if your preset allows it.')
  const transparent = await measureFirstFrame(blob, width, height)
  return { mime, width, height, bytes: blob.size, transparent }
}

export async function measureFirstFrame(blob: Blob, width: number, height: number): Promise<boolean> {
  const decoded = await decodeImage(blob)
  try {
    if (decoded.width !== width || decoded.height !== height) throw new Error('The exported image dimensions could not be verified.')
    const canvas = document.createElement('canvas')
    canvas.width = decoded.width
    canvas.height = decoded.height
    const context = canvas.getContext('2d', { willReadFrequently: true })!
    context.drawImage(decoded, 0, 0)
    const pixels = context.getImageData(0, 0, decoded.width, decoded.height).data
    let transparent = false
    for (let i = 3; !transparent && i < pixels.length; i += 4) transparent = pixels[i]! < 255
    return transparent
  } finally { releaseImage(decoded) }
}
