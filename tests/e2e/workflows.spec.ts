import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { strFromU8, unzipSync } from 'fflate'
import { inspectMedia } from '../../app/lib/processing/media'

test('restores a local draft and preset, and exports a user-chosen name', async ({ page }) => {
  await page.goto('./generator/?preset=custom&example=fox')
  await expect(page.getByLabel('Sticker canvas')).toBeVisible()
  const width = page.getByLabel('Width (px)')
  await width.fill('384')
  await width.press('Tab')
  await page.getByLabel('File format').selectOption('image/jpeg')
  await page.getByRole('button', { name: 'Project', exact: true }).click()
  const project = page.getByRole('dialog', { name: 'Project' })
  await expect(project.getByRole('button', { name: 'Close project' })).toBeFocused()
  await project.getByRole('button', { name: 'Save draft' }).click()
  await expect(project.getByText('Draft saved on this device.')).toBeVisible()
  await project.getByLabel('Preset name').fill('Chat icon')
  await project.getByRole('button', { name: 'Save preset' }).click()
  await expect(project.getByText('Custom preset saved.')).toBeVisible()

  await page.goto('./generator/')
  await page.getByRole('button', { name: 'Project', exact: true }).click()
  await project.getByRole('button', { name: 'Restore draft' }).click()
  await expect(project).toBeHidden()
  await expect(width).toHaveValue('384')
  await expect(page.getByLabel('File format')).toHaveValue('image/jpeg')
  await page.getByRole('button', { name: 'Generate sticker' }).click()
  const result = page.getByRole('link', { name: 'Download JPEG' })
  await expect(result).toBeVisible()
  await page.getByText('Rename download', { exact: true }).click()
  await page.getByRole('textbox', { name: /Filename/ }).fill('My sticker.jpg')
  await expect(result).toHaveAttribute('download', 'My sticker.jpg')

  await page.getByLabel('Platform preset').selectOption('whatsapp-static-sticker')
  await page.getByRole('button', { name: 'Project', exact: true }).click()
  await project.getByRole('button', { name: /Chat icon · 384/ }).click()
  await expect(width).toHaveValue('384')
  await page.getByRole('button', { name: 'Project', exact: true }).click()
  await project.getByRole('button', { name: 'Delete saved draft' }).click()
  await expect(project.getByText('Saved draft deleted.')).toBeVisible()
  await project.getByRole('button', { name: 'Delete preset Chat icon' }).click()
  await expect(project.getByText('Custom preset deleted.')).toBeVisible()
})

test('handles denied draft storage without blocking editing', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'indexedDB', { get() { throw new DOMException('Blocked', 'SecurityError') } }))
  await page.goto('./generator/?example=fox')
  await expect(page.getByLabel('Sticker canvas')).toBeVisible()
  await page.getByRole('button', { name: 'Project', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Local storage is blocked')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Project', exact: true })).toBeFocused()
  await page.getByRole('button', { name: 'Generate sticker' }).click()
  await expect(page.getByRole('link', { name: 'Download WebP' })).toBeVisible()
})

test('converts photos locally and builds a WhatsApp sample asset ZIP', async ({ page }) => {
  await page.goto('./batch/')
  const photo = await readFile('public/examples/fox.png')
  await page.getByLabel('Choose batch photos').setInputFiles([
    ...['fox-a', 'fox-b', 'fox-c'].map(name => ({ name: name + '.png', mimeType: 'image/png', buffer: photo })),
    { name: 'corrupt.png', mimeType: 'image/png', buffer: Buffer.from('invalid') },
  ])
  await page.getByRole('button', { name: 'Convert photos' }).click()
  await expect(page.getByRole('status')).toContainText('3 of 4 files ready for ZIP.')
  await page.getByText('ZIP and pack options', { exact: true }).click()
  await page.getByRole('textbox', { name: 'Collection name' }).fill('Fox pack')
  await page.getByRole('textbox', { name: 'Author or publisher' }).fill('Studio QA')
  await page.getByLabel('Include WhatsApp Android sample app assets').check()
  await page.getByRole('button', { name: 'Build ZIP' }).click()
  const event = page.waitForEvent('download')
  await page.getByRole('link', { name: 'Download ZIP' }).click()
  const download = await event
  expect(download.suggestedFilename()).toBe('fox-pack.zip')
  const files = unzipSync(await readFile((await download.path())!))
  expect(Object.keys(files)).toHaveLength(6)
  const manifest = JSON.parse(strFromU8(files['contents.json']!))
  expect(manifest.sticker_packs[0]).toMatchObject({ name: 'Fox pack', publisher: 'Studio QA', tray_image_file: 'tray.png', animated_sticker_pack: false })
  expect(manifest.sticker_packs[0].stickers).toHaveLength(3)
  expect(files['tray.png']!.byteLength).toBeLessThanOrEqual(50 * 1024)
  expect(inspectMedia(files['tray.png']!)).toMatchObject({ width: 96, height: 96, mime: 'image/png' })
  for (const file of manifest.sticker_packs[0].stickers) {
    expect(inspectMedia(files[file.image_file]!)).toMatchObject({ width: 512, height: 512, mime: 'image/webp' })
  }
})

test('supports opt-in offline photo editing and removes only Studio app caches', async ({ page, context }) => {
  await page.goto('./generator/')
  await page.getByRole('button', { name: 'Project', exact: true }).click()
  await page.getByRole('button', { name: 'Enable offline access' }).click()
  await expect(page.getByText('Ready for offline photo editing.')).toBeVisible({ timeout: 25_000 })
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  await page.evaluate(() => caches.open('different-app-cache'))
  await context.setOffline(true)
  await page.reload()
  await page.getByRole('button', { name: 'Try the fox example' }).click()
  await expect(page.getByLabel('Sticker canvas')).toBeVisible()
  await page.getByRole('button', { name: 'Generate sticker' }).click()
  await expect(page.getByRole('link', { name: 'Download WebP' })).toBeVisible()
  await context.setOffline(false)
  await page.getByRole('button', { name: 'Project', exact: true }).click()
  await page.getByRole('button', { name: 'Remove offline files' }).click()
  await expect(page.getByText('Offline app files removed.')).toBeVisible()
  expect(await page.evaluate(() => caches.keys())).toEqual(['different-app-cache'])
})

test('updates sampled-color preview of a large image in the worker', async ({ page }) => {
  await page.goto('./generator/?preset=custom')
  const fixture = await page.evaluate(() => {
    const output = document.createElement('canvas')
    output.width = output.height = 1200
    const context = output.getContext('2d')!
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, 1200, 1200)
    context.fillStyle = '#101624'
    context.fillRect(720, 0, 480, 1200)
    return output.toDataURL().split(',')[1]!
  })
  await page.getByLabel('Choose a local file').setInputFiles({ name: 'large-cleanup.png', mimeType: 'image/png', buffer: Buffer.from(fixture, 'base64') })
  await page.getByRole('button', { name: 'Clean up', exact: true }).click()
  await page.getByRole('group', { name: 'Cleanup tool' }).getByRole('button', { name: 'Sample', exact: true }).click()
  const preview = page.getByLabel('Sticker canvas')
  const bounds = (await preview.boundingBox())!
  const worker = page.waitForRequest(request => request.url().includes('colorWorker-'))
  await preview.click({ position: { x: bounds.width * .32, y: bounds.height * .5 } })
  await worker
  await expect.poll(() => preview.evaluate(node => {
    const canvas = node as HTMLCanvasElement
    return canvas.getContext('2d')!.getImageData(canvas.width * .32, canvas.height * .5, 1, 1).data[3]
  })).toBe(0)
  await expect(page.getByText('Updating background preview…')).toBeHidden()
})
