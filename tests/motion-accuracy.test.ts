import assert from 'node:assert/strict'
import { test } from 'node:test'
import { crc32, deflateSync } from 'node:zlib'
import { frameTiming, inspectMedia } from '../app/lib/processing/media.ts'
import { PLATFORM_PROFILES } from '../app/lib/config/platformProfiles.ts'
import { createComplianceReport } from '../app/lib/processing/compliance/report.ts'

function pngChunk(type: string, data = Buffer.alloc(0)) {
  const chunk = Buffer.alloc(data.length + 12)
  chunk.writeUInt32BE(data.length, 0)
  chunk.write(type, 4)
  data.copy(chunk, 8)
  chunk.writeUInt32BE(crc32(chunk.subarray(4, -4)), chunk.length - 4)
  return chunk
}

function animatedPng(delays: [number, number][]) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(1)
  header.writeUInt32BE(1, 4)
  header[8] = 8
  header[9] = 6
  const animationControl = Buffer.alloc(8)
  animationControl.writeUInt32BE(delays.length)
  let sequence = 0
  const frames = delays.flatMap(([numerator, denominator], index) => {
    const control = Buffer.alloc(26)
    control.writeUInt32BE(sequence++)
    control.writeUInt32BE(1, 4)
    control.writeUInt32BE(1, 8)
    control.writeUInt16BE(numerator, 20)
    control.writeUInt16BE(denominator, 22)
    const pixels = deflateSync(Buffer.from([0, 214, 51, 20, index === 0 ? 255 : 127]))
    if (index === 0) return [pngChunk('fcTL', control), pngChunk('IDAT', pixels)]
    const data = Buffer.alloc(pixels.length + 4)
    data.writeUInt32BE(sequence++)
    pixels.copy(data, 4)
    return [pngChunk('fcTL', control), pngChunk('fdAT', data)]
  })
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', header), pngChunk('acTL', animationControl), ...frames, pngChunk('IEND'),
  ])
}

test('reads individual APNG delays and reports peaks independent of the average', () => {
  const output = animatedPng([[1, 100], [21, 0], [3, 10]])
  const media = inspectMedia(output)
  assert.deepEqual(media?.frameDelays, [.01, .21, .3])
  assert.equal(media?.frames, 3)
  assert.equal(media?.looping, true)
  const timing = frameTiming(media!.frameDelays!)
  assert.ok(Math.abs(timing.duration - .52) < 1e-9)
  assert.ok(timing.averageFps! < 6)
  assert.equal(timing.peakFps, 100)
  const profile = PLATFORM_PROFILES.find(item => item.id === 'discord-animated-sticker')!
  const checks = createComplianceReport(profile, {
    mime: media!.mime, width: 320, height: 320, bytes: output.length, frames: media!.frames,
    fps: timing.averageFps, peakFps: timing.peakFps, duration: timing.duration,
  })
  assert.equal(checks.find(check => check.label === 'Frame rate')?.status, 'fail')
})

test('records zero-delay frames and leaves peak rate unverified', () => {
  const media = inspectMedia(animatedPng([[0, 100], [1, 5]]))
  const timing = frameTiming(media!.frameDelays!)
  assert.equal(timing.duration, .2)
  assert.equal(timing.peakFps, undefined)
  assert.equal(timing.zeroDelayFrames, 1)
})
