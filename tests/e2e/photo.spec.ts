import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { inspectMedia } from '../../app/lib/processing/media'

test('exports actual photo bytes, preserves a failed replacement, and invalidates a stale preset export', async ({ page }) => {
  const requests: string[] = []
  const pageErrors: string[] = []
  page.on('request', request => {
    if (request.url().startsWith('http')) requests.push(`${request.method()} ${request.url()}`)
  })
  page.on('pageerror', error => pageErrors.push(error.message))
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Blocked', 'SecurityError') } })
  })
  await page.goto('./generator/?preset=discord-static-sticker')
  await expect(page.getByRole('heading', { name: 'Sticker editor' })).toBeVisible()
  const picker = page.getByRole('button', { name: 'Choose a file' })
  await expect(picker).toBeVisible()
  expect((await picker.boundingBox())!.y).toBeLessThan(500)
  await expect(page.getByLabel('Platform preset')).toHaveValue('discord-static-sticker')
  await expect(page.locator('select optgroup[label="Custom emoji"]')).toHaveCount(1)
  await page.getByLabel('Choose a local file').setInputFiles({ name: 'private-photo-qa.JPG', mimeType: '', buffer: await readFile('public/examples/fox.png') })
  await expect(page.getByRole('button', { name: 'Generate sticker' })).toBeEnabled()
  await page.getByRole('button', { name: 'Generate sticker' }).click()
  const result = page.getByRole('link', { name: 'Download PNG' })
  await expect(result).toBeVisible()
  const downloadPromise = page.waitForEvent('download')
  await result.click()
  const download = await downloadPromise
  const bytes = await readFile((await download.path())!)
  expect(inspectMedia(bytes)).toMatchObject({ mime: 'image/png', width: 320, height: 320 })
  const outputUrl = await result.getAttribute('href')
  const decoded = await page.evaluate(async url => {
    const image = new Image()
    image.src = url!
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 320
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(image, 0, 0)
    return { width: image.naturalWidth, alpha: ctx.getImageData(0, 0, 1, 1).data[3], center: ctx.getImageData(160, 160, 1, 1).data[3] }
  }, outputUrl)
  expect(decoded).toMatchObject({ width: 320, alpha: 0 })
  expect(decoded.center).toBeGreaterThan(240)
  await page.getByLabel('Choose a local file').setInputFiles({ name: 'bad.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg />') })
  await expect(page.getByRole('alert')).toContainText('SVG')
  await expect(result).toBeVisible()
  await page.getByLabel('Platform preset').selectOption('slack-static-emoji')
  await expect(result).toHaveCount(0)
  await page.getByRole('button', { name: 'Generate sticker' }).click()
  await expect(result).toBeVisible()
  await page.getByLabel('Rotate right 90 degrees').click()
  await expect(result).toHaveCount(0)
  await expect(page.getByLabel('Undo edit')).toBeEnabled()
  await page.getByLabel('Undo edit').click()
  await expect(page.getByLabel('Redo edit')).toBeEnabled()
  expect(requests.some(request => /ffmpeg|private-photo-qa|^POST /i.test(request))).toBe(false)
  expect(pageErrors).toEqual([])
})

test('photo editor reflows at 320 and tablet widths and supports keyboard editing', async ({ page }) => {
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('./generator/')
    await expect(page.getByRole('button', { name: 'Choose a file' })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  }
  await page.getByRole('button', { name: 'Try the fox example' }).click()
  const canvas = page.getByLabel('Sticker canvas')
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(canvas).toBeVisible()
  expect((await canvas.boundingBox())!.y).toBeLessThan(525)
  await page.setViewportSize({ width: 1440, height: 900 })
  await canvas.focus()
  await page.keyboard.press('ArrowRight')
  await page.getByText('Position and padding').click()
  await expect(page.getByLabel('Offset X (%)')).toHaveValue('1')
  await page.getByLabel('Zoom (%)', { exact: true }).fill('124')
  await page.getByLabel('Zoom (%)', { exact: true }).press('Enter')
  await expect(page.getByRole('slider', { name: 'Zoom' })).toHaveValue('124')
  await page.getByRole('button', { name: 'Fill', exact: true }).click()
  await expect(page.getByLabel('Zoom (%)', { exact: true })).toHaveValue('124')
  await expect(page.getByLabel('Offset X (%)')).toHaveValue('1')
  await page.getByLabel('Platform preset').selectOption('custom')
  await page.getByLabel('Lock aspect ratio').uncheck()
  await page.getByLabel('Width (px)').fill('400')
  await page.getByLabel('Width (px)').press('Tab')
  await page.getByLabel('Height (px)').fill('200')
  await page.getByLabel('Height (px)').press('Tab')
  await page.getByLabel('Lock aspect ratio').check()
  await page.getByLabel('Width (px)').fill('600')
  await page.getByLabel('Width (px)').press('Tab')
  await expect(page.getByLabel('Height (px)')).toHaveValue('300')
  await page.getByLabel('Position units').selectOption('pixels')
  await expect(page.getByLabel('Offset X (px)')).toHaveValue('6')
  await page.getByLabel('Offset Y (px)').fill('-13.5')
  await page.getByLabel('Offset Y (px)').press('Enter')
  await page.getByLabel('Position units').selectOption('percent')
  await expect(page.getByLabel('Offset Y (%)')).toHaveValue('-4.5')
})

test('matches the JPEG background in preview and downloaded bytes', async ({ page }) => {
  await page.goto('./generator/?preset=custom&example=fox')
  const canvas = page.getByLabel('Sticker canvas')
  await expect(canvas).toBeVisible()
  await page.getByLabel('File format').selectOption('image/jpeg')
  const background = page.getByLabel('JPEG background')
  await background.fill('#2563eb')
  await expect.poll(() => canvas.evaluate(node => {
    const ctx = (node as HTMLCanvasElement).getContext('2d')!
    return Array.from(ctx.getImageData(0, 0, 1, 1).data)
  })).toEqual([37, 99, 235, 255])
  await page.getByLabel('Preview appearance').selectOption('chat')
  await expect.poll(async () => (await canvas.boundingBox())!.width).toBeLessThanOrEqual(105)
  await page.getByRole('button', { name: 'Generate sticker' }).click()
  const result = page.getByRole('link', { name: 'Download JPEG' })
  const jpegCorner = await result.evaluate(async node => {
    const img = new Image()
    img.src = (node as HTMLAnchorElement).href
    await img.decode()
    const probe = document.createElement('canvas')
    const ctx = probe.getContext('2d')!
    ctx.drawImage(img, 0, 0)
    return Array.from(ctx.getImageData(0, 0, 1, 1).data)
  })
  expect(jpegCorner.every((value, index) => Math.abs(value - [37, 99, 235, 255][index]!) <= 3)).toBe(true)
  await expect(page.getByText('File checks passed')).toBeVisible()
  await page.getByRole('button', { name: 'Remove file' }).click()
  await expect(page.getByRole('button', { name: 'Choose a file' })).toBeFocused()
})

test('removes only connected color, compares edits, and feathers the brush independently from opacity', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 950 })
  await page.goto('./generator/?preset=custom')
  const source = await page.evaluate(() => {
    const fixture = document.createElement('canvas')
    fixture.width = fixture.height = 100
    const ctx = fixture.getContext('2d')!
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, 100, 100)
    ctx.fillStyle = '#000'
    ctx.fillRect(46, 0, 8, 100)
    return fixture.toDataURL().split(',')[1]!
  })
  await page.getByLabel('Choose a local file').setInputFiles({ name: 'clean-up.png', mimeType: 'image/png', buffer: Buffer.from(source, 'base64') })
  const canvas = page.getByLabel('Sticker canvas')
  const mobileTools = page.getByRole('group', { name: 'Canvas tool shortcuts' })
  await mobileTools.getByRole('button', { name: 'Sample' }).click()
  await page.getByLabel('Connected area only').check()
  async function pressCanvas(x: number, y: number) {
    const bounds = (await canvas.boundingBox())!
    await canvas.click({ position: { x: bounds.width * x, y: bounds.height * y } })
  }
  const alpha = (x: number, y: number) => canvas.evaluate((node, [left, top]) => {
    const target = node as HTMLCanvasElement
    return target.getContext('2d')!.getImageData(Math.round(target.width * left!), Math.round(target.height * top!), 1, 1).data[3]!
  }, [x, y])

  await pressCanvas(.27, .5)
  await expect.poll(() => alpha(.27, .5)).toBe(0)
  await expect.poll(() => alpha(.73, .5)).toBe(255)
  await page.getByRole('button', { name: 'Compare original and edited' }).click()
  await expect(page.getByLabel('Original and edited split position')).toHaveValue('50')
  const original = page.locator('.original-layer canvas')
  await expect.poll(() => original.evaluate(node => {
    const target = node as HTMLCanvasElement
    return target.getContext('2d')!.getImageData(Math.round(target.width * .27), Math.round(target.height * .5), 1, 1).data[3]!
  })).toBe(255)
  await page.getByRole('button', { name: 'Compare original and edited' }).click()

  await mobileTools.getByRole('button', { name: 'Erase' }).click()
  await page.getByRole('slider', { name: /Brush size/ }).press('End')
  await page.getByRole('slider', { name: /Edge hardness/ }).press('Home')
  const opacity = page.getByRole('slider', { name: /Brush opacity/ })
  await opacity.fill('50')
  await pressCanvas(.73, .5)
  await expect.poll(() => alpha(.73, .5)).toBeLessThanOrEqual(145)
  expect(await alpha(.73, .5)).toBeGreaterThanOrEqual(120)
  expect(await alpha(.82, .5)).toBeGreaterThan(165)
  expect(await alpha(.82, .5)).toBeLessThan(255)
  await page.getByRole('button', { name: 'Undo edit' }).click()
  await expect.poll(() => alpha(.73, .5)).toBe(255)
  await page.getByRole('button', { name: 'View actual pixels' }).click()
  await expect.poll(() => canvas.evaluate(node => (node as HTMLCanvasElement).width)).toBe(512)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
})

test('a two-pointer pinch changes framing once and drops the initial brush draft', async ({ page }) => {
  await page.goto('./generator/?preset=custom&example=fox')
  const canvas = page.getByLabel('Sticker canvas')
  await expect(canvas).toBeVisible()
  await page.getByRole('button', { name: 'Clean up', exact: true }).click()
  await canvas.evaluate(node => {
    const target = node as HTMLCanvasElement
    const { left, top, width, height } = target.getBoundingClientRect()
    const capture = target.setPointerCapture
    target.setPointerCapture = () => {}
    const send = (type: string, pointerId: number, x: number, y: number) => {
      target.dispatchEvent(new PointerEvent(type, { pointerId, pointerType: 'touch', button: 0, clientX: left + width * x, clientY: top + height * y, bubbles: true }))
    }
    try {
      send('pointerdown', 1, .4, .5)
      send('pointerdown', 2, .6, .5)
      send('pointermove', 1, .3, .54)
      send('pointermove', 2, .7, .54)
      send('pointerup', 2, .7, .54)
      send('pointerup', 1, .3, .54)
    } finally {
      target.setPointerCapture = capture
    }
  })
  await expect(page.getByRole('button', { name: 'Clear brush edits' })).toBeDisabled()
  await page.getByRole('button', { name: 'Frame', exact: true }).click()
  await expect(page.getByLabel('Zoom (%)', { exact: true })).toHaveValue('200')
  await page.getByRole('button', { name: 'Undo edit' }).click()
  await expect(page.getByLabel('Zoom (%)', { exact: true })).toHaveValue('100')
  await expect(page.getByRole('button', { name: 'Undo edit' })).toBeDisabled()
})

test('honors EXIF orientation and exports a six-pixel outline at rectangular output size', async ({ page }) => {
  await page.goto('./generator/?preset=custom')
  const raw = await page.evaluate(() => {
    const fixture = document.createElement('canvas')
    fixture.width = 100
    fixture.height = 50
    const ctx = fixture.getContext('2d')!
    ctx.fillStyle = '#127bde'
    ctx.fillRect(0, 0, 50, 50)
    ctx.fillStyle = '#c4161c'
    ctx.fillRect(50, 0, 50, 50)
    return fixture.toDataURL('image/jpeg', .95).split(',')[1]!
  })
  const base = Buffer.from(raw, 'base64')
  const exif = Buffer.from('ffe1002245786966000049492a0008000000010012010300010000000600000000000000', 'hex')
  await page.getByLabel('Choose a local file').setInputFiles({ name: 'orientation-6.jpg', mimeType: 'image/jpeg', buffer: Buffer.concat([base.subarray(0, 2), exif, base.subarray(2)]) })
  await page.getByLabel('Lock aspect ratio').uncheck()
  await page.getByLabel('Width (px)').fill('128')
  await page.getByLabel('Width (px)').press('Tab')
  await page.getByLabel('Height (px)').fill('160')
  await page.getByLabel('Height (px)').press('Tab')
  await page.getByRole('button', { name: 'Style', exact: true }).click()
  await page.getByRole('slider', { name: /^Outline/ }).fill('6')
  await page.getByRole('button', { name: 'Generate sticker' }).click()
  const exported = await page.getByRole('link', { name: 'Download PNG' }).evaluate(async node => {
    const image = new Image()
    image.src = (node as HTMLAnchorElement).href
    await image.decode()
    const probe = document.createElement('canvas')
    probe.width = image.naturalWidth
    probe.height = image.naturalHeight
    const ctx = probe.getContext('2d')!
    ctx.drawImage(image, 0, 0)
    const row = Array.from({ length: 60 }, (_, x) => ctx.getImageData(x, 55, 1, 1).data)
    const outline = row.findIndex(px => px[3]! >= 100)
    const imageEdge = row.findIndex(px => px[3]! >= 100 && px[0]! < 100)
    return {
      width: probe.width, height: probe.height, outline: imageEdge - outline,
      top: Array.from(ctx.getImageData(64, 40, 1, 1).data),
      bottom: Array.from(ctx.getImageData(64, 110, 1, 1).data),
    }
  })
  expect(exported).toMatchObject({ width: 128, height: 160 })
  expect(Math.abs(exported.outline - 6)).toBeLessThanOrEqual(1)
  expect(exported.top[2]).toBeGreaterThan(160)
  expect(exported.bottom[0]).toBeGreaterThan(160)
})
