import { PROCESSING_LIMITS } from '../config/processingLimits.ts'

export interface MediaInfo {
  mime: string
  animated: boolean
  video?: boolean
  width?: number
  height?: number
  frames?: number
  duration?: number
  frameDelays?: number[]
  looping?: boolean
}

const ascii = (data: Uint8Array, start: number, length: number) =>
  String.fromCharCode(...data.subarray(start, start + length))

export function frameTiming(delays: readonly number[]) {
  let duration = 0
  let shortest = Infinity
  let zeroDelayFrames = 0
  for (const delay of delays) {
    duration += delay
    if (delay === 0) zeroDelayFrames++
    else shortest = Math.min(shortest, delay)
  }
  const peakFps = delays.length && !zeroDelayFrames ? 1 / shortest : undefined
  return { duration, zeroDelayFrames, peakFps, averageFps: duration > 0 ? delays.length / duration : undefined }
}

export function inspectMedia(bytes: Uint8Array): MediaInfo | undefined {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const size = bytes.length
  if (size < 12) return
  if (bytes[0] === 137 && ascii(bytes, 1, 7) === 'PNG\r\n\x1a\n' && size >= 33 && ascii(bytes, 12, 4) === 'IHDR') {
    const info: MediaInfo = { mime: 'image/png', animated: false, width: view.getUint32(16), height: view.getUint32(20) }
    const delays: number[] = []
    let ended = false
    for (let i = 8; i + 12 <= size;) {
      const length = view.getUint32(i)
      const type = ascii(bytes, i + 4, 4)
      if (i + length + 12 > size) return
      if (type === 'acTL' && length === 8) {
        info.mime = 'image/apng'
        info.animated = true
        info.frames = view.getUint32(i + 8)
        info.looping = view.getUint32(i + 12) === 0
      }
      if (type === 'fcTL' && length === 26) {
        delays.push(view.getUint16(i + 28) / (view.getUint16(i + 30) || 100))
      }
      if (type === 'IEND') { ended = true; break }
      i += length + 12
    }
    if (!ended || (info.animated && (!delays.length || delays.length !== info.frames))) return
    if (info.animated) {
      info.frameDelays = delays
      info.duration = delays.reduce((sum, delay) => sum + delay, 0)
    }
    return info
  }
  if (['GIF87a', 'GIF89a'].includes(ascii(bytes, 0, 6)) && size >= 14) {
    const info: MediaInfo = { mime: 'image/gif', animated: true, width: view.getUint16(6, true), height: view.getUint16(8, true) }
    const table = (flags: number) => flags & 128 ? 3 * 2 ** ((flags & 7) + 1) : 0
    let offset = 13 + table(bytes[10]!)
    const delays: number[] = []
    let delay = 0
    let ended = false
    function blocks() {
      while (offset < size) {
        const length = bytes[offset++]!
        if (!length) return true
        offset += length
      }
      return false
    }
    while (offset < size) {
      const marker = bytes[offset++]
      if (marker === 0x3b) { ended = true; break }
      if (marker === 0x21) {
        const label = bytes[offset++]
        if (label === 0xf9 && bytes[offset] === 4 && offset + 5 < size) delay = view.getUint16(offset + 2, true) / 100
        if (label === 0x01) delay = 0
        if (label === 0xff && offset + 16 < size && bytes[offset] === 11 && ['NETSCAPE2.0', 'ANIMEXTS1.0'].includes(ascii(bytes, offset + 1, 11))) {
          info.looping = bytes[offset + 12] === 3 && bytes[offset + 13] === 1 && view.getUint16(offset + 14, true) === 0
        }
      } else if (marker === 0x2c && offset + 8 < size) {
        delays.push(delay)
        delay = 0
        offset += 10 + table(bytes[offset + 8]!)
      } else return
      if (!blocks()) return
    }
    if (!ended || !delays.length) return
    return { ...info, animated: delays.length > 1, frames: delays.length, duration: delays.reduce((sum, delay) => sum + delay, 0), frameDelays: delays }
  }
  if (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WEBP') {
    const info: MediaInfo = { mime: 'image/webp', animated: false }
    const limit = view.getUint32(4, true) + 8
    if (limit > size) return
    const read24 = (i: number) => bytes[i]! + bytes[i + 1]! * 256 + bytes[i + 2]! * 65536
    const delays: number[] = []
    for (let i = 12; i + 8 <= limit;) {
      const chunk = ascii(bytes, i, 4)
      const length = view.getUint32(i + 4, true)
      if (i + length + 8 > limit) return
      if (chunk === 'VP8X' && length >= 10) {
        info.animated = Boolean(bytes[i + 8]! & 2)
        info.width = read24(i + 12) + 1
        info.height = read24(i + 15) + 1
      }
      if (chunk === 'ANIM' && length >= 6) info.looping = view.getUint16(i + 12, true) === 0
      if (chunk === 'ANMF' && length >= 16) delays.push(read24(i + 20) / 1000)
      i += 8 + length + length % 2
    }
    return info.animated && delays.length ? { ...info, frames: delays.length, duration: delays.reduce((sum, delay) => sum + delay, 0), frameDelays: delays } : info
  }
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) {
    const sizeMarkers = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf])
    for (let i = 2; i + 3 < size;) {
      if (bytes[i++] !== 255) return
      while (bytes[i] === 255) i++
      const marker = bytes[i++]!
      if (marker === 0xda || marker === 0xd9 || i + 2 > size) return
      const length = view.getUint16(i)
      if (length < 2 || i + length > size) return
      if (sizeMarkers.has(marker) && length >= 8) return { mime: 'image/jpeg', animated: false, width: view.getUint16(i + 5), height: view.getUint16(i + 3) }
      i += length
    }
    return
  }
  if (ascii(bytes, 4, 4) === 'ftyp') {
    const brands = ascii(bytes, 8, Math.min(56, view.getUint32(0) - 8, size - 8))
    if (/(avif|avis)/.test(brands)) return { mime: 'image/avif', animated: brands.slice(0, 4) === 'avis' }
    if (/(isom|iso[2-9]|mp4[12]|avc1|M4V |MSNV|dash)/.test(brands)) return { mime: 'video/mp4', animated: true, video: true }
  }
  if (view.getUint32(0) === 0x1a45dfa3 && ascii(bytes, 0, Math.min(size, 256)).includes('webm')) return { mime: 'video/webm', animated: true, video: true }
}

export async function identifyFile(file: File, mobile: boolean): Promise<MediaInfo> {
  if (!file.size) throw new Error('This file is empty. Choose another file.')
  if (file.type === 'image/svg+xml' || /\.svgz?$/i.test(file.name)) throw new Error('Choose a PNG or WebP instead. SVG files are unsupported.')
  const motionLimit = mobile ? PROCESSING_LIMITS.animatedMobileMaxBytes : PROCESSING_LIMITS.animatedDesktopMaxBytes
  if (file.size > Math.max(motionLimit, PROCESSING_LIMITS.staticMaxBytes)) throw new Error('This file is too large. Choose a smaller image or a shorter clip.')
  const info = inspectMedia(new Uint8Array(await file.arrayBuffer()))
  if (!info) throw new Error('We couldn’t read this file. Choose a PNG, JPEG, WebP, AVIF, GIF, APNG, MP4 or WebM.')
  if (file.size > (info.animated ? motionLimit : PROCESSING_LIMITS.staticMaxBytes)) throw new Error('This file is too large for this device. Choose a smaller file.')
  if (Math.max(info.width || 0, info.height || 0) > PROCESSING_LIMITS.maxImportedDimension) throw new Error('Resize your image to 4096 px per side or smaller.')
  if (info.duration !== undefined && info.duration > PROCESSING_LIMITS.maxDecodedDurationSeconds) throw new Error('Choose a clip that is 10 seconds or shorter.')
  if (info.frames && info.frames > 600) throw new Error('Choose an animation with 600 frames or fewer.')
  if (info.animated && info.mime === 'image/webp') throw new Error('Convert animated WebP to GIF or APNG before importing.')
  if (info.animated && info.mime === 'image/avif') throw new Error('Convert animated AVIF to GIF or MP4 before importing.')
  return info
}

export function sizeLabel(bytes: number) {
  if (bytes < 1024) return `${bytes} ${bytes === 1 ? 'byte' : 'bytes'}`
  const unit = bytes >= 1024 ** 2 ? 'MiB' : 'KiB'
  const value = bytes / (unit === 'MiB' ? 1024 ** 2 : 1024)
  return `${Number(value.toFixed(value < 10 ? 1 : 0))} ${unit}`
}
export const formatLabel = (mime: string) => mime === 'image/webp' ? 'WebP' : mime === 'video/webm' ? 'WebM' : mime.split('/').at(-1)?.toUpperCase() ?? mime

export const mediaExtension: Record<string, string> = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/apng': 'png', 'image/avif': 'avif',
  'image/gif': 'gif', 'image/webp': 'webp', 'video/mp4': 'mp4', 'video/webm': 'webm',
}
