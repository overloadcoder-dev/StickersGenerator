import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const transparentPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);
const tinyGif = Buffer.from('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==', 'base64');

test('static upload, keyboard edit, export and reset work', async ({ page }) => {
  await page.goto('/generator/');
  await page
    .locator('#file-input')
    .setInputFiles({ name: 'Private Photo.png', mimeType: 'image/png', buffer: transparentPng });
  await expect(page.locator('#source-meta')).toContainText('Static image');
  await page.locator('#editor-canvas').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('+');
  await expect(page.locator('#editor-canvas')).toHaveAttribute('aria-label', /position 1, 0/);
  await page.locator('#eraser-mode button[data-value="erase"]').click();
  const canvasBox = await page.locator('#editor-canvas').boundingBox();
  expect(canvasBox).not.toBeNull();
  await page.mouse.move(canvasBox!.x + canvasBox!.width / 2, canvasBox!.y + canvasBox!.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    canvasBox!.x + canvasBox!.width / 2 + 12,
    canvasBox!.y + canvasBox!.height / 2 + 12,
  );
  await page.mouse.up();
  await expect(page.locator('#undo')).toBeEnabled();
  await page.locator('#sample-color').click();
  await page
    .locator('#editor-canvas')
    .click({ position: { x: canvasBox!.width / 2, y: canvasBox!.height / 2 } });
  await page.locator('#apply-color').click();
  await page.locator('#export-button').click();
  await expect(page.locator('#results')).toBeVisible();
  await expect(page.locator('#download-link')).toHaveAttribute('href', /^blob:/);
  await expect(page.locator('#compliance-list')).toContainText('Dimensions: 512 × 512 px');
  const firstUrl = await page.locator('#download-link').getAttribute('href');
  await page.locator('#platform-profile').selectOption('discord-static-sticker');
  await page.locator('#export-button').click();
  await expect(page.locator('#compliance-list')).toContainText('Dimensions: 320 × 320 px');
  await expect(page.locator('#download-link')).toHaveAttribute('download', /discord-sticker\.png$/);
  expect(
    await page.evaluate(async (url) => {
      try {
        await fetch(url!);
        return false;
      } catch {
        return true;
      }
    }, firstUrl),
  ).toBe(true);
  await page.locator('#start-over').click();
  await expect(page.locator('#canvas-empty')).toBeVisible();
  await expect(page.locator('#export-button')).toBeDisabled();
});

test('drag-and-drop and unsupported SVG recovery are honest', async ({ page }) => {
  await page.goto('/generator/');
  await page.locator('#file-input').setInputFiles({
    name: 'unsafe.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),
  });
  await expect(page.locator('#global-error')).toBeVisible();
  await expect(page.locator('#error-message')).toContainText('SVG input is not accepted');
  await page.locator('#dismiss-error').click();
  await page.locator('#drop-zone').evaluate(
    (zone, bytes) => {
      const file = new File([new Uint8Array(bytes)], 'drop.png', { type: 'image/png' });
      const transfer = new DataTransfer();
      transfer.items.add(file);
      zone.dispatchEvent(new DragEvent('drop', { bubbles: true, dataTransfer: transfer }));
    },
    [...transparentPng],
  );
  await expect(page.locator('#source-meta')).toContainText('Static image');
});

test('Google Chat static output remains a compatibility warning', async ({ page }) => {
  await page.goto('/generator/');
  await page.locator('#kind-switch button[data-value="emoji"]').click();
  await page.locator('#platform-profile').selectOption('google-chat-static-emoji');
  await page
    .locator('#file-input')
    .setInputFiles({ name: 'chat.png', mimeType: 'image/png', buffer: transparentPng });
  await page.locator('#export-button').click();
  await expect(page.locator('#result-summary')).toContainText('Compatibility preset generated');
  await expect(page.locator('#download-link')).toContainText('review warnings');
  await expect(page.locator('#compliance-list')).toContainText(
    'Profile assurance: Compatibility preset generated; acceptance cannot be verified',
  );
});

test('mobile workspace has no page-level horizontal overflow and ad slots stay outside controls', async ({
  page,
}) => {
  await page.goto('/generator/');
  const dimensions = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }));
  expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.client + 1);
  await expect(page.locator('.drop-zone .ad-slot')).toHaveCount(0);
  await expect(page.locator('.canvas-wrap .ad-slot')).toHaveCount(0);
});

test('reduced motion is respected and homepage contains matching content', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('h1')).toHaveCount(1);
  await expect(page.getByText('Are my images or videos uploaded?')).toBeVisible();
  await expect(page.locator('.ad-slot').first()).toBeVisible();
  const duration = await page
    .locator('.btn')
    .first()
    .evaluate((element) => getComputedStyle(element).transitionDuration);
  expect(Number.parseFloat(duration)).toBeLessThanOrEqual(0.00001);
});

test('quick motion creates three downloadable WhatsApp choices without editor setup', async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name.includes('mobile'),
    'Run the 32 MB quick animation workflow once on desktop.',
  );
  test.setTimeout(120_000);
  await page.goto('/generator/');
  await expect(page.locator('#quick-platform-note')).toContainText('animated WebP');
  await page
    .locator('#quick-file')
    .setInputFiles({ name: 'quick.gif', mimeType: 'image/gif', buffer: tinyGif });
  await expect(page.locator('#quick-generate')).toBeEnabled();
  await page.locator('#quick-generate').click();
  await expect(page.locator('.quick-variant')).toHaveCount(3, { timeout: 90_000 });
  await expect(page.locator('.quick-variant[data-variant="balanced"]')).toContainText('Try first');
  await expect(page.locator('.quick-variant-preview')).toHaveCount(3);
  await expect(page.locator('.quick-variant a[download]')).toHaveCount(3);
  await expect(page.locator('.quick-variant[data-variant="balanced"] a')).toHaveAttribute(
    'download',
    /whatsapp-sticker-balanced\.webp$/,
  );
  await expect(page.locator('#quick-status')).toContainText('Three versions are ready');
  await page.locator('#quick-platform').selectOption('wechat-animated-emoji');
  await expect(page.locator('#quick-platform-note')).toContainText('Compatibility preset');
  await expect(page.locator('#quick-results')).toBeHidden();
  await page.locator('#quick-generate').click();
  await expect(page.locator('.quick-variant')).toHaveCount(3, { timeout: 90_000 });
  await expect(page.locator('.quick-variant[data-variant="balanced"] a')).toHaveAttribute(
    'download',
    /wechat-emoji-balanced\.gif$/,
  );
  await expect(page.locator('.quick-fit').first()).toContainText('compatibility target');
});

test('local FFmpeg reports capabilities and creates GIF and APNG outputs when available', async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name.includes('mobile'),
    'Run the 32 MB FFmpeg capability check once on desktop.',
  );
  test.setTimeout(120_000);
  await page.goto('/generator/');
  await page.locator('#kind-switch button[data-value="emoji"]').click();
  await page.locator('#motion-switch button[data-value="animated"]').click();
  await page.locator('#platform-profile').selectOption('slack-animated-emoji');
  await page
    .locator('#file-input')
    .setInputFiles({ name: 'tiny.gif', mimeType: 'image/gif', buffer: tinyGif });
  await page.locator('#prepare-engine').click();
  await expect(page.locator('#engine-capabilities')).toContainText('GIF encoder: found', {
    timeout: 90_000,
  });
  await page.locator('#export-button').click();
  await expect(page.locator('#results')).toBeVisible({ timeout: 8_000 });
  await expect(page.locator('#download-link')).toHaveAttribute('download', /slack-emoji\.gif$/);
  await expect(page.locator('#compliance-list')).toContainText('Dimensions: 128 × 128 px');
  const capabilityText = await page.locator('#engine-capabilities').textContent();
  console.info(`FFmpeg capability evidence: ${capabilityText}`);
  expect(capabilityText).toContain('Required filters: found');
  await page.locator('#platform-profile').selectOption('telegram-video-emoji');
  await expect(page.locator('#engine-capabilities')).toContainText(
    'runtime encoding did not pass the bundled-core browser smoke check',
  );
  await expect(page.locator('#export-button')).toBeDisabled();
  if (capabilityText?.includes('APNG encoder: found')) {
    await page.locator('#kind-switch button[data-value="sticker"]').click();
    await page.locator('#platform-profile').selectOption('signal-animated-sticker');
    await page.locator('#export-button').click();
    await expect(page.locator('#download-link')).toHaveAttribute(
      'download',
      /signal-sticker\.png$/,
      { timeout: 90_000 },
    );
    await expect(page.locator('#compliance-list')).toContainText('Dimensions: 512 × 512 px');
    await expect(page.locator('#compliance-list')).toContainText(
      'Transparency: Alpha channel preserved',
    );
  }
  await page.locator('#platform-profile').selectOption('telegram-video-sticker');
  await expect(page.locator('#engine-capabilities')).toContainText(
    'VP9 alpha and runtime encoding have not been verified reliably',
  );
  await expect(page.locator('#export-button')).toBeDisabled();
});

test('built pages have no serious axe findings and keep FFmpeg out of initial payload', async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name.includes('mobile'),
    'Run the accessibility and payload audit once on desktop.',
  );
  await page.goto('/');
  const homeAudit = await new AxeBuilder({ page }).analyze();
  expect(
    homeAudit.violations.filter((violation) =>
      ['serious', 'critical'].includes(violation.impact ?? ''),
    ),
  ).toEqual([]);
  await page.goto('/generator/');
  const generatorAudit = await new AxeBuilder({ page }).analyze();
  expect(
    generatorAudit.violations.filter((violation) =>
      ['serious', 'critical'].includes(violation.impact ?? ''),
    ),
  ).toEqual([]);
  const payload = await page.evaluate(() => ({
    ffmpeg: performance
      .getEntriesByType('resource')
      .filter((entry) => entry.name.includes('ffmpeg-core')).length,
    resources: performance.getEntriesByType('resource').length,
    domInteractive: performance.getEntriesByType('navigation')[0]
      ? (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming)
          .domInteractive
      : 0,
  }));
  expect(payload.ffmpeg).toBe(0);
  expect(payload.resources).toBeGreaterThan(0);
  expect(payload.domInteractive).toBeGreaterThan(0);
  console.info(
    `Initial generator payload evidence: ${payload.resources} resources, no FFmpeg core request, DOM interactive at ${Math.round(payload.domInteractive)} ms.`,
  );
});
