import type { PlatformProfile } from '../../config/platformProfiles'
import { decodeImage, initialEdits, releaseImage, StickerRenderer } from '../../editor/render'
import { normalizeFilename } from '../../utilities/filename'
import { createComplianceReport } from '../compliance/report'
import { identifyFile } from '../media'
import { encodeStatic } from './encoder'
import { verifyImage } from './verify'

export async function convertBatchPhoto(file: File, target: PlatformProfile, mime: string, signal: AbortSignal) {
  const input = await identifyFile(file, matchMedia('(pointer: coarse)').matches)
  if (input.animated) throw new Error('Use a still image in batch or open this file in the animation editor.')
  signal.throwIfAborted()
  const bitmap = await decodeImage(file.slice(0, file.size, input.mime))
  const renderer = new StickerRenderer()
  try {
    signal.throwIfAborted()
    if (Math.max(bitmap.width, bitmap.height) > 4096) throw new Error('Resize this image to 4096 px per side or smaller.')
    const canvas = document.createElement('canvas')
    renderer.draw(canvas, bitmap, initialEdits(), { width: target.outputWidth, height: target.outputHeight }, mime === 'image/jpeg' ? '#ffffff' : undefined)
    const { blob } = await encodeStatic(canvas, mime, target.maxBytes, target.byteComparison, signal)
    signal.throwIfAborted()
    const facts = await verifyImage(blob, mime, target.outputWidth, target.outputHeight)
    signal.throwIfAborted()
    const checks = createComplianceReport(target, facts)
    return { blob, facts, checks, filename: normalizeFilename(file.name, target.platform, target.assetKind, mime) }
  } finally {
    renderer.clear()
    releaseImage(bitmap)
  }
}

export async function trayImage(blob: Blob) {
  const bitmap = await decodeImage(blob)
  try {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 96
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, 96, 96)
    const { blob: tray, metTarget } = await encodeStatic(canvas, 'image/png', 50 * 1024)
    if (!metTarget) throw new Error('The tray image exceeds WhatsApp’s file limit. Try a simpler image first in the batch.')
    await verifyImage(tray, 'image/png', 96, 96)
    return tray
  } finally {
    releaseImage(bitmap)
  }
}
