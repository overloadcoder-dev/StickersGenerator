import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { identifyFile, inspectMedia } from '../app/lib/processing/media.ts'
import { compareBytes, createComplianceReport } from '../app/lib/processing/compliance/report.ts'
import { PLATFORM_PROFILES } from '../app/lib/config/platformProfiles.ts'

test('detects a real six-frame GIF and measures timing, loop and dimensions', async () => {
  const gif = await readFile('public/examples/orbit.gif')
  const media = inspectMedia(gif)
  assert.equal(media?.mime, 'image/gif')
  assert.equal(media.frames, 6)
  assert.equal(media.width, 42)
  assert.equal(media.height, 42)
  assert.equal(media.looping, true)
  assert.ok(Math.abs(media.duration! - 1.32) < 0.00001)
  assert.equal(inspectMedia(gif.subarray(0, -5)), undefined)
})

test('identifies actual bytes regardless of MIME, case and filename extension', async () => {
  const bytes = new Uint8Array(await readFile('public/examples/fox.png'))
  const actual = await identifyFile(new File([bytes], 'example.JPG', { type: '' }), false)
  assert.deepEqual(actual, { mime: 'image/png', width: 620, height: 620, animated: false })
  await assert.rejects(identifyFile(new File([bytes], 'unsafe.SVG'), false), /SVG files/)
  await assert.rejects(identifyFile(new File(['bad image'], 'bad.png', { type: 'image/png' }), false), /couldn’t read/)
})

test('byte checks retain inclusive versus strict limits and unknown alpha', () => {
  assert.equal(compareBytes(102400, 102400, '<='), true)
  assert.equal(compareBytes(102400, 102400, '<'), false)
  const profile = PLATFORM_PROFILES.find(p => p.id === 'whatsapp-static-sticker')!
  const checks = createComplianceReport(profile, { mime: 'image/webp', width: 512, height: 512, bytes: 500 })
  assert.equal(checks.find(check => check.label === 'Transparency')?.status, 'unverified')
})

test('distinguishes Slack upload frame limits from file-size and transparency recommendations', () => {
  const profile = PLATFORM_PROFILES.find(p => p.id === 'slack-animated-emoji')!
  const checks = createComplianceReport(profile, {
    mime: 'image/gif', width: 128, height: 128, bytes: 128 * 1024, frames: 51,
    transparent: false, transparencyScope: 'first-frame',
  })
  const check = (label: string) => checks.find(item => item.label === label)
  assert.equal(check('Frame count')?.status, 'fail')
  assert.equal(check('File size')?.status, 'warning')
  assert.equal(check('Transparency')?.status, 'warning')
  assert.match(check('Transparency')!.detail, /first frame/)
})
