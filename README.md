# Sticker & Emoji Generator

Sticker & Emoji Generator is a production-oriented, local-first static web application for preparing downloadable stickers and custom emoji. Users can crop, pan, zoom, rotate, flip, erase, remove a sampled background color, add transparent padding, outline and shadow, optimize against a platform profile, inspect the measured result, and download it.

Selected media is processed in the browser. There is no backend, account, database, cloud storage, remote media API, or direct messaging-platform upload. The site bundle, optional analytics/advertising assets added by a future operator, and the lazily requested local FFmpeg asset can still create ordinary website network requests.

Platform requirements were last reviewed on **August 5, 2026**. The site is independent and is not endorsed by WhatsApp, WeChat, Telegram, Slack, Discord, Signal, or Google Chat.

## Screenshots

Run `npm run dev`, open `http://127.0.0.1:5173/` and capture:

1. The homepage hero and platform overview.
2. `/generator/` after a static source has loaded.
3. The compliance report after export.
4. A 390 px-wide mobile editor view.

No fabricated screenshot is committed.

## Architecture

- Vite multi-page static HTML routes; no hash router or production Node process.
- Vanilla strict TypeScript with small modules for configuration, editor behavior, state, validation, encoding, optimization and compliance.
- Tailwind CSS compiled locally, plus project tokens and focused component styles.
- Device-pixel-ratio-aware Canvas preview and exact-dimension export Canvas.
- Separate non-destructive eraser mask and bounded undo/redo history.
- Native Canvas PNG, JPEG and WebP output; WebP uses a bounded quality search.
- `@jsquash/png` is dynamically loaded only when an oversized PNG needs controlled local color reduction.
- `@ffmpeg/ffmpeg` and the single-thread `@ffmpeg/core` are dynamically loaded only for animated work. The core JS/WASM files are copied into `public/ffmpeg/` by `npm run sync:ffmpeg`.
- All source, edit and output data stays in memory. Only theme and non-sensitive editor choices use `localStorage`.

## Routes

- `/` — product, workflow, privacy, limitations and visible FAQ.
- `/generator/` — complete editor and export workflow.
- `/guides/` — substantive platform and manual-upload guidance.
- `/privacy/`, `/terms/`, `/about/` — legal and product explanations.
- `/404.html` — static fallback.

## Supported media

Static input validation accepts PNG, JPEG, WebP and AVIF when the browser can decode it. GIF is routed to the animated workflow. SVG is rejected before rasterization. Animated inputs accept GIF, WebM, MP4 and APNG subject to browser/FFmpeg decoding, signature checks where implemented, dimensions, byte limits and the ten-second decoded-duration policy.

Static output supports PNG, WebP and JPEG where the selected profile permits it. Animated output paths are WebP, GIF and APNG when the bundled capability check succeeds. The quick motion flow turns one video, GIF or APNG into quality, balanced and smaller versions for WhatsApp or WeChat without editor setup. The current build exposes a VP9 encoder, but a real browser smoke check hit a WASM memory-access fault; Telegram VP9 emoji and sticker paths therefore remain disabled, with sticker alpha also unverified. Telegram TGS is not implemented.

## Platform profiles

| Preset                          | Output                                                           | Main rule strength                                      |
| ------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------- |
| WhatsApp static sticker         | 512×512 WebP, transparent, strictly below 100 KB                 | Required                                                |
| WhatsApp animated sticker       | 512×512 animated WebP, transparent, at most 500 KB and 10 s      | Required; pack import remains external                  |
| WeChat animated compatibility   | 240×240 looping GIF, at most 500 KB                              | Unverified compatibility preset                         |
| Telegram static sticker         | PNG/WebP, one side 512, at most 512 KB                           | Required                                                |
| Telegram video sticker          | VP9 WebM, one side 512, 3 s, 30 FPS, 256 KB, alpha               | Disabled until alpha verification                       |
| Telegram static/video emoji     | 100×100 PNG/WebP or VP9 WebM                                     | Required                                                |
| Slack static/animated emoji     | Recommended 128×128, below 128 KB; GIF up to 50 frames           | Recommended                                             |
| Discord static/animated emoji   | 128×128, PNG/WebP/JPEG or GIF, strictly below 256 KB             | Required byte/format; size recommended where documented |
| Discord static/animated sticker | 320×320 PNG or APNG, at most 512 KB                              | Required                                                |
| Signal static/animated sticker  | 512×512 WebP/PNG or APNG, at most 300 KB, 16 px suggested margin | Required with recommended margin/FPS                    |
| Google Chat compatibility emoji | 128×128 PNG or GIF without a claimed official byte limit         | Unverified compatibility preset                         |
| Custom                          | 16–2048 px, format, optional byte limit and safe margin          | User-defined                                            |

Rules live in `src/config/platformProfiles.ts`; update the source label, `lastReviewed`, dimensions, format, comparison operator and strength together. Update visible guide content and tests in the same change. Do not convert recommendations into mandatory claims.

## Browser and device limitations

- Canvas/WebP/AVIF decoding and encoding support varies by browser. Returned Blob MIME types are checked instead of trusted.
- Large and animated sources can exhaust mobile memory. Defaults cap animated input at 20 MB on likely mobile devices and 40 MB on desktop-class devices, with one animated item at a time.
- Animated processing downloads roughly 32 MB of same-origin FFmpeg core assets on first use and can be slow on low-memory devices.
- Safari and older browsers may differ in `createImageBitmap`, Canvas codecs, pointer gestures and WebAssembly behavior. An image-element fallback is used when `createImageBitmap` is absent.
- PNG color reduction can introduce banding. The app uses bounded steps and reports failure instead of silently changing format.
- Platform rules can change after the review date, and no preset guarantees service acceptance.
- The editor removes image metadata by re-rendering. It does not preserve EXIF or GPS fields.

## Install and run

Node 22 is used in CI.

```powershell
npm.cmd install
npm.cmd run dev
```

Production build and preview:

```powershell
npm.cmd run build
npm.cmd run preview
```

The build output is `dist/`. Set `STICKER_BASE` for subdirectory hosting and `STICKER_SITE_ORIGIN` for canonical, Open Graph, sitemap and robots rewrites:

```powershell
$env:STICKER_BASE='/StickersGenerator/'
$env:STICKER_SITE_ORIGIN='https://example.github.io/StickersGenerator'
npm.cmd run build
```

## Every npm script

| Script                    | Purpose                                                                                   |
| ------------------------- | ----------------------------------------------------------------------------------------- |
| `dev`                     | Start Vite on `127.0.0.1` with route and asset development support.                       |
| `sync:ffmpeg`             | Copy single-thread FFmpeg JS/WASM from installed packages to `public/ffmpeg`.             |
| `prebuild`                | Run the FFmpeg copy automatically before a build.                                         |
| `build`                   | Run strict TypeScript checks and create the multi-page production output.                 |
| `preview`                 | Serve the built output locally.                                                           |
| `typecheck`               | Run strict TypeScript without emitting files.                                             |
| `lint`                    | Run ESLint over project source/configuration while excluding generated FFmpeg assets.     |
| `format` / `format:check` | Write or check Prettier formatting.                                                       |
| `test` / `test:watch`     | Run Vitest once or in watch mode.                                                         |
| `test:e2e`                | Build, start a scoped preview child process, and run desktop/mobile Playwright workflows. |
| `check`                   | Run typecheck, lint, Vitest and a production build.                                       |

Install Playwright Chromium once if it is not already present:

```powershell
npm.cmd exec playwright install chromium
```

## FFmpeg capability verification

The editor runs `ffmpeg -encoders` and `ffmpeg -filters` when quick generation starts or the user selects **Prepare animation tools**. It requires the animated WebP/GIF/APNG/VP9 encoder and FPS, scale, palette-generation and palette-use filters for the corresponding paths. Missing capabilities disable the affected profile with an explanation.

For a repeatable browser check, run `npm run test:e2e`; the desktop animated tests load the local core, create three real WhatsApp WebP and WeChat GIF quick choices, create tiny advanced GIF/APNG outputs, and confirm Telegram VP9 remains disabled. Do not infer working encoding or alpha preservation only from an encoder name.

## Deployment

- **Netlify:** `netlify.toml` sets `npm run build`, `dist`, security headers and cache rules.
- **Cloudflare Pages:** use `npm run build`, output `dist`; `_headers` and `wrangler.toml` provide examples.
- **Vercel:** `vercel.json` configures static output, trailing slashes, headers and caches.
- **GitHub Pages:** `.github/workflows/deploy.yml` tests and builds with a project base, uploads `dist`, and includes `.nojekyll`.

Serve `ffmpeg-core.wasm` as `application/wasm` and `ffmpeg-core.js` as JavaScript. Cache hashed `/assets/*` immutably; revalidate HTML; cache `/ffmpeg/*` for a shorter period so codec updates can ship. Production must use HTTPS. The canonical origin and sitemap URL must match the deployed host.

Recommended headers are supplied in `public/_headers` and host configs: `X-Content-Type-Options: nosniff`, strict-origin referrer policy, a restrictive Permissions Policy, `frame-ancestors 'none'`, and a practical CSP that allows same-origin WASM/workers/blob media. Real AdSense requires a deliberate CSP expansion for its documented domains.

## Advertising placeholders

Non-clickable, layout-reserved modules labelled **Advertisement** appear below the homepage introduction, below generator support content, and below completed export controls. They do not load scripts, contain credentials, resemble product controls, or sit inside the uploader, Canvas, modal, error or sticky action area. Configure a real publisher ID only in a future isolated advertising component and exclude it in automated tests.

## Privacy and security model

The app does not transmit filenames, file bytes, pixels, frames, generated outputs, edit history, EXIF or exact media facts to a processing service or analytics endpoint. It does not store files in localStorage or IndexedDB. Object URLs are revoked when replaced, on reset and on page hide; ImageBitmaps and FFmpeg virtual files/workers are released after use or cancellation. User filenames are rendered with text-safe DOM APIs and normalized for downloads.

The CSP intentionally excludes advertising and analytics domains. If telemetry is added, allow only broad non-identifying events and never include filenames, exact file sizes, dimensions, media hashes or user content.

## Dependencies and licences

- Vite (MIT): static build and development server.
- Tailwind CSS and its Vite plugin (MIT): local compiled styling.
- TypeScript, ESLint, Prettier, Vitest, Playwright and axe-core (per their published licences): development quality, browser workflows and accessibility audits.
- `@ffmpeg/ffmpeg`/`@ffmpeg/util` (MIT) and `@ffmpeg/core` (GPL-2.0-or-later): lazy browser animation worker and single-thread core. Review redistribution obligations before public release.
- `@jsquash/png` (Apache-2.0): lazy local PNG re-encoding and controlled color reduction.

Use `npm licenses` or your organization’s software-composition tool before distribution; transitive dependency notices remain governed by their packages.

## Troubleshooting

- **WebP error:** choose PNG where the profile permits it; the browser returned a non-WebP MIME type.
- **Animation engine will not load:** confirm `/ffmpeg/ffmpeg-core.js` and `.wasm` exist, are same-origin, have correct MIME types, and are allowed by CSP.
- **Output exceeds a byte limit:** reduce source detail, padding, animation duration/FPS or choose a permitted lossy format. The app stops at bounded quality floors.
- **Mobile tab crashes:** use a smaller source, shorter trim or desktop device; decoded animation memory is much larger than compressed input.
- **GitHub Pages paths are broken:** set both `STICKER_BASE` and `STICKER_SITE_ORIGIN` exactly as shown in the workflow.
- **Playwright server hangs on Windows:** use `npm run test:e2e`; its scoped runner avoids nested npm preview process trees.

## Known limitations and future work

- VP9 runtime encoding must pass without the observed WASM memory-access fault; sticker alpha then needs transparent encode plus stream/pixel verification before Telegram video profiles can be enabled.
- Animation alpha and audio claims are reported as unverified unless the output inspection boundary proves them.
- The quick flow creates three meaningful compression choices but does not yet keep retrying until every complex source falls below a platform byte limit.
- The advanced animated optimizer enforces duration, FPS, scale, padding, palette and output size reporting, but does not yet perform every multi-pass retry ladder for WebP/GIF/APNG/VP9.
- PNG color reduction is channel-level quantization rather than an indexed-palette editor and can show banding on gradients.
- GIF/APNG frame count and decoded memory estimates are conservative; the UI avoids claiming exact decoded memory without inspection.
- Future work: verified VP9-alpha probe, deeper ffprobe result parsing, adaptive multi-pass animated byte optimization, licensed tiny animation fixtures, additional Safari/Firefox runs, and live-host Lighthouse/crawl audits.
