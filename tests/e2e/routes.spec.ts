import { expect, test } from '@playwright/test'

test('prerenders public routes and serves a real missing-page status', async ({ page, request }) => {
  for (const [path, heading] of [
    ['./', 'Make it a'], ['generator/', 'Sticker editor'], ['batch/', 'Batch photo export'], ['guides/', 'Platform guides'],
    ['about/', 'About Sticker Studio'], ['privacy/', 'Privacy'], ['terms/', 'Terms of use'],
  ]) {
    const response = await request.get(path)
    expect(response.status()).toBe(200)
    expect(await response.text()).toContain(heading)
  }
  const response = await page.goto('./missing-page-for-a-test/')
  expect(response?.status()).toBe(404)
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
})

test('opens the real default WebP editor straight from the landing page example', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('link', { name: 'Try this example' }).click()
  await page.getByRole('button', { name: 'Generate sticker' }).click()
  await expect(page.getByRole('link', { name: 'Download WebP' })).toBeVisible()
  await expect(page.getByText('File checks passed')).toBeVisible()
})

test('opens the photographic example and serves its JPEG MIME type', async ({ page, request }) => {
  const response = await request.get('./examples/lemon.jpg')
  expect(response.headers()['content-type']).toBe('image/jpeg')
  await page.goto('./generator/?example=lemon')
  await expect(page.getByLabel('Sticker canvas')).toBeVisible()
  await expect(page.getByText('lemon.jpg', { exact: true })).toBeVisible()
})
