# Sticker Studio

Sticker Studio turns photos, illustrations and short clips into stickers and custom emoji. The Nuxt 4, Vue 3, strict TypeScript and Tailwind CSS 4 app generates a static site. Canvas edits and the optional FFmpeg worker process media on the user's device.

## Run locally

Use Node 24 LTS and npm.

```sh
npm ci
npm run dev
```

The development server prints its loopback URL. Open **Sticker editor**, choose a file or load the fox example, select a preset, and generate a download. Open **Convert animation** to try the bundled looping example.

```sh
npm run check
npm exec playwright install chromium firefox webkit
npm run test:e2e
```

`npm run check` runs type checking, ESLint, unit tests and the static build. Playwright tests the generated files through a local static server. On PowerShell hosts that block npm's PowerShell shim, use `npm.cmd` for these commands.

## Deploy the static build

`npm run build` writes `.output/public/`. Deploy that directory as the document root or mount it at the configured subpath. Use directory indexes, serve `.wasm` as `application/wasm`, and use the bundled `404.html` with HTTP 404 for missing routes. `npm run preview` serves the generated output for local verification.

| Environment setting | Root deployment | Existing GitHub Pages project |
| --- | --- | --- |
| `STICKER_BASE` | `/` | `/StickersGenerator/` |
| `STICKER_SITE_URL` | Public HTTPS origin | `https://overloadcoder-dev.github.io/StickersGenerator` |

Set both values before building. Supply the same `STICKER_BASE` when starting the preview or running Playwright. Omitting `STICKER_SITE_URL` creates a preview with noindex metadata and a disallow-all robots file. For a subpath deployment, crawler policy belongs at the hosting origin's `/robots.txt`.

The GitHub Pages workflow checks and builds the project subpath on pushes to `main`. The build copies the pinned FFmpeg core from npm for same-origin delivery. The core identifies as GPL-2.0-or-later. Keep its package metadata with the assets and verify source and license obligations for your distribution at deployment. [FFmpeg.wasm source and build project](https://github.com/ffmpegwasm/ffmpeg.wasm)

## Editor behavior

- The photo editor supports PNG, JPEG, WebP, AVIF and single-frame GIF import where the browser can decode them. A selected platform determines supported output formats. The export preview and file checks use the bytes available for download.
- Changing a photo preset preserves framing adjustments, style and source-space cleanup. It recalculates fit or fill for the new dimensions and clears the previous download. Failed replacements preserve the active project and its export.
- The animation editor supports GIF and APNG plus browser-decodable MP4 and WebM with usable metadata. Quick export offers a recommended version and optional alternatives. Trim has numeric fields and keyboard-operable handles. The timeline uses exact frame times for GIF and APNG when browser decoding is available, and approximate time steps for browser video. Exports measure encoded delays and report where the alpha check was able to inspect the full sequence.
- The first motion export loads about 31 MiB of tools. Navigation, cancellation and source replacement invalidate outstanding work. The active editor keeps work in memory. **Project** can save one local draft and up to eight custom presets in this browser. An explicit save is required.
- **Batch** converts up to 30 still images locally and offers verified individual files and ZIPs. A WhatsApp Android sample asset ZIP can include an independently checked 96 px PNG tray icon, a manifest, and three to 30 verified static stickers.
- **Project → Offline access** saves the generated site, photo tools, batch, guides and built-in examples when enabled. The animation engine uses normal browser caching. Update and remove controls operate on Studio’s cache for this URL scope. Browser storage can be removed by the browser or user.
- WhatsApp animated WebP, Telegram VP9 video and TGS, and animated WebP/AVIF and HEIC imports remain gated. Static WhatsApp WebP remains available. WeChat and Google Chat presets are compatibility targets.

## UI, UX, and feature accuracy review

The editor now puts the loaded preview directly after the source on phones. The desktop keeps source and destination on the left, preview in the center, and editing tools on the right. A desktop shortcut jumps to the export controls. The mobile bar gives access to the current export or progress. Import instructions open separately so users can keep editing.

The preset, file format, and preview appearance controls follow the shadcn-vue Native Select pattern. The app uses grouped options, a visible focus ring, and 44 px targets while preserving device pickers and platform keyboard behavior. If the preset count grows enough to make scanning difficult, use a searchable Combobox. Use Dropdown Menu for actions such as Duplicate, Rename, and Reset. [shadcn-vue Native Select](https://www.shadcn-vue.com/docs/components/native-select) · [Combobox](https://www.shadcn-vue.com/docs/components/combobox) · [Dropdown Menu](https://www.shadcn-vue.com/docs/components/dropdown-menu)

| Area | Findings and changes |
| --- | --- |
| File input | Shows the detected format and file size. Removing the file returns focus to the picker. The closed source view uses a compact replacement control. |
| Framing | Fit and Fill preserve zoom and position. Center acts on position. Zoom, rotation, and offsets can be entered directly. Outline width is measured in output pixels, with the preview scaled to match. |
| Preview | Appearance and alignment guides sit with the canvas. Chat size is a small visual sample. JPEG preview renders the selected background color. |
| Animation | Quick export identifies which part of the clip it uses. Trim validates missing, reversed, and out-of-range values before starting. Animated output reports measured average and peak timing. Transparency reports distinguish a full decoded scan from a first-frame sample. |
| Export | Cards lead with measured format, dimensions, and file size. The download remains visible when an export falls outside its target. Custom exports report their own file checks. Compatibility presets ask users to try the destination app. |
| Presets and guides | Available and unavailable motion formats are grouped. Guides distinguish published limits, recommendations, and Studio defaults. Byte values that use powers of 1024 are labeled KiB or MiB. |

### Platform rules checked

- **WhatsApp** allows a static 512 × 512 transparent WebP up to and including its 100 KB pack limit. The editor produces individual files. The pack rules also cover sticker count, animation timing, and tray artwork. [WhatsApp sticker repository](https://github.com/WhatsApp/stickers/blob/main/Android/README.md)
- **Telegram** documents 100 × 100 PNG or WebP for static emoji. The creator page does not establish a 256 KB limit for static emoji. That published limit applies to VP9 video. Static sticker import has its own size and transparency rules. [Telegram sticker creator guide](https://core.telegram.org/stickers) · [Telegram sticker import](https://core.telegram.org/import-stickers)
- **Slack** gives a 50-frame maximum for GIFs. Square framing, transparency, and staying below 128 KB are recommendations. The checks now reflect both levels. [Slack custom emoji help](https://slack.com/help/articles/206870177-Add-custom-emoji-and-aliases-to-your-workspace)
- **Discord** specifies 320 × 320 PNG or APNG for stickers, a size limit, and an animated sticker frame-rate cap. Sticker transparency is guidance. For Discord emoji, the 128 × 128 canvas is a Studio output choice. [Discord sticker FAQ](https://support.discord.com/hc/en-us/articles/4402687377815-Tips-for-Sticker-Creators-FAQ) · [Discord custom emoji help](https://support.discord.com/hc/en-us/articles/360036479811-How-to-Add-Custom-Emojis-on-Discord)
- **Signal** publishes a 300 KB sticker limit and a three-second animation limit. Transparency, a 16 px margin, seamless loops, and 30 or 60 FPS are recommendations. Studio trim supports up to 30 FPS. [Signal sticker requirements and recommendations](https://support.signal.org/hc/en-us/articles/360031836512-Stickers#stickers_creating)
- **Google Chat and WeChat** remain compatibility profiles. Google Chat restricts custom emoji to eligible work and school accounts. WeChat personal favorites and creator submissions need separate import checks. [Google Chat custom emoji help](https://support.google.com/chat/answer/12800149) · [WeChat creator portal](https://sticker.weixin.qq.com/)

### Prioritized enhancement backlog

| Priority | Area | Enhancement and acceptance criteria |
| --- | --- | --- |
| P0 | Real-world compatibility | Build an import matrix for each supported profile, file type, account tier, and import route. Run smoke imports in current iOS, Android, and desktop clients. Record the client, exact exported file, import response, and date. |
| P0 | Output accuracy | Add synthetic fixtures for clipping, outline width, EXIF rotation, transparent borders, byte thresholds, high DPI, fast frame delays, and variable frame timing. Measure maximum per-frame rate, per-frame alpha where relevant, and decoded duration. Compare source, preview, and generated file. |
| P0 | Accessibility | Test keyboard focus after generation and failed imports, live announcements and sticky-bar overlap with VoiceOver, TalkBack and NVDA. Test increased text size, 200% and 400% zoom, forced colors, and reduced motion. |
| P0 | Runtime and hosting | Test slow first-time animation downloads, low memory and storage, repeated cancellation, and background-tab resume on real phones. Verify production cache headers, WASM MIME, CSP, the project subpath, and 404 behavior at the actual host. |
| P1 | Mobile editing | Bring the active tool closer to the canvas with a toolbar or an accessible sheet. Keep enough of the canvas visible while the user edits and preserve native vertical scrolling outside it. Test two-finger zoom and pan independently from brush strokes. |
| P1 | Photo cleanup | Add a brush cursor during pointer use, true edge hardness, and split original/export comparison. Add a contiguous-color mode and optional on-device subject selection only after validating edge quality and device performance. |
| P1 | Precision tools | Offer output-pixel offsets, a reusable keyboard shortcut reference, full-size and 1:1 zoom, adaptive snapping, and a margin overlay based on the selected preset. Test rectangular output, flips, and brush placement under rotation. |
| P1 | Motion editing | Add an accessible filmstrip with synchronized playhead, numeric trim fields, keyboard-operable range handles, and one-frame stepping. Show explicitly when frame budgets shorten quick export, and preview the exact exported interval. |
| P1 | Export recovery | Show per-variant byte headroom and why a size or duration check failed. Keep successful variants while retrying a failed one. Label quality and size choices by their settings and rank them by measured outputs after encoding. |
| P1 | Discoverability | Add preset search once scanning grouped options becomes slow. Make sticker versus emoji and compatibility versus supported export apparent in the guide index. Add more original examples showing transparent, photographic, and animated content. |
| P1 | Performance | Profile long tasks for large images and rapid sampled-color changes on a low-end phone. Consider worker rendering with a compatible fallback. Measure initial motion download, heap peak, interaction delay, and repeat export separately. |
| P2 | Workflow | Consider local-only project drafts with visible save and clear controls, reusable custom presets, named exports, and optional batch processing. Test browser storage denial and quota recovery. |
| P2 | Additional formats | Gate WhatsApp animated WebP, Telegram VP9 and TGS, animated WebP/AVIF input, and phone photo formats such as HEIC on fixture coverage, independent verification, and a successful import. |
| P2 | Packs and sharing | Add pack metadata, supported native sharing, and zip or tray artwork only for flows with documented import handoffs. Keep downloaded assets available when sharing APIs are unavailable. |
| P2 | Content and navigation | Improve direct import instructions by platform and device. Add a way to find the correct guide from outside the editor and test long translations. Add offline asset support only with explicit cache and update behavior. |

### Review verification

The current root production build passed type checking, ESLint, four unit tests and 16 Playwright tests across Chromium, Firefox, WebKit and iPhone emulation. A pixel probe measured a 6 px outline in a 128 × 128 PNG. The browser tests confirmed that the JPEG background color in the live preview matches decoded export pixels within a small JPEG compression tolerance. They also covered invalid trim input, fit and fill preserving adjustments, and focus returning to the picker after removal.

Axe reported zero violations in seven Chromium states covering the landing page, guides, empty and loaded editors, a desktop export and dark tablet animation. The loaded canvas work area began at 433 CSS px in the 390 × 844 phone layout and 442 CSS px at 320 × 900, with no horizontal overflow in the tested layouts. Manual assistive-technology, physical-device, and in-app import checks remain open. The WeChat creator portal was unavailable during this review.

### Backlog implementation

| Area | Implemented | Remaining evidence |
| --- | --- | --- |
| Mobile editing and precision | Canvas tool shortcuts, live brush cursor, two-finger framing, pixel offsets, center and thirds snapping with guides, keyboard shortcuts, and a scrollable actual-pixel preview. | Physical touch gestures, finger occlusion, and device-assisted input. |
| Photo cleanup | Separate brush opacity and edge hardness, contiguous sampled-color removal, and an original/edit split preview. A worker processes large sampled-color previews in supported browsers, with a Canvas fallback. The generated lemon photograph provides a sample for selecting by color. | Subject segmentation quality and memory on real phones. |
| Motion editing | Decoded frame and selection previews where supported, timeline thumbnails, frame stepping, synchronized time controls, frame-budget messaging, output delay and alpha checks, and retry without deleting successful alternatives. | Physical-device playback, background-tab resume on mobile, and codec parity across native apps. |
| Downloads and packs | Reusable presets, saved draft, named single downloads, compatible native sharing, byte headroom, measured sort order, and static batch ZIPs including an optional WhatsApp Android sample asset manifest. | Native share destinations and installed WhatsApp sample app import. |
| Guides and release | Searchable guides, a device/account/import matrix, scoped opt-in offline assets and update controls, and production-preview headers for deployment checks. | Current browser build on the public host, manual assistive technology, long translated copy, and platform imports. |

The [destination import matrix](docs/IMPORT_MATRIX.md) records source files, test routes, account requirements, and the public host baseline. The [lemon example](public/examples/lemon.jpg) was generated with the built-in ImageGen tool using the prompt below, then resized and encoded for the site.

> Generate a single original, photorealistic studio product photograph for a browser sticker editor demo. A ripe yellow lemon in front of one small cut lemon half with a clear visible silhouette, and one small dark green stem leaf, centered in a square 1:1 composition. Entire objects are within the center 70% of the image with ample uniform background around every edge. Solid very pale mint-green seamless matte studio backdrop and surface, smooth evenly lit with a very soft minimal contact shadow. Tactile natural dimpled lemon rind, convincing citrus texture, even daylight. Straightforward editorial product photography, no text, no lettering, no logos, no graphics or watermarks. The backdrop should be easy to select by color while the leaf stays dark enough to remain intact.

In a local Playwright Chromium run at 390 × 844 with 4× CPU throttling, six connected-color tolerance changes on a 2048 × 2048 synthetic image reached the second animation callback in a median 33 ms after moving the preview work to a worker. The same probe previously measured 983 ms. It recorded six main-thread long tasks before the change and zero afterward. The timing measures responsiveness while the worker updates the preview. One post-change run took 2.36 seconds for the first Orbit GIF export and 0.60 seconds for a repeat on the local preview. The worker loaded the 32,232,419-byte FFmpeg WASM once.

The updated root build passed type checking, lint, six unit tests and 38 Playwright tests. Ten automated Chromium accessibility scans found zero violations, including forced-colors and reduced-motion states, the photo editor, motion timeline, project dialog, batch and guides. The production-configured subpath preview exercised 12 Chromium tests with CSP enabled. Its Batch canonical URL and sitemap entry, WASM MIME type, service-worker cache header, and HTTP 404 response were also checked.

## Baseline verification from the initial rebuild

The root build passed 12 production-preview browser tests with Chromium, Firefox, WebKit and an emulated phone. Six Chromium tests passed on the GitHub Pages subpath. Coverage included real transparent PNG and WebP output, GIF variants, APNG trim and re-import, cancellation and retry, and converting a real MP4 with audio into a silent GIF. The subpath preview also passed the canonical URL, sitemap, WASM MIME and local CSP checks. The CSP run exercised WebP and GIF exports with same-origin resources, blob previews and workers, inline hydration and styles, and WASM compilation enabled. Axe reported zero violations on the landing page, initial phone editor and desktop export state. The photo picker started 304 CSS px from the top at 390 × 844.

Mobile Lighthouse 13.6 lab run against the production-configured subpath build on Windows with Headless Chrome 158 and an Intel Core i5-8250U. The transfer figures reflect the local static preview.

| Route | Performance | Accessibility | Best practices | SEO | LCP | TBT | CLS | Transfer |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Landing page | 96 | 100 | 100 | 100 | 2.7 s | 70 ms | 0 | 294 KiB |
| Editor | 99 | 100 | 100 | 100 | 0.9 s | 130 ms | 0 | 336 KiB |

The lighter hero image and interaction-based link prefetch reduced the landing-page transfer from 422 KiB to 294 KiB in two runs on the same setup. The landing page's 2.7 s lab LCP remains above the 2.5 s target. On the same machine, 20 pointer samples per tool took about 17 ms median from the pointer event to the second animation-frame callback. One cancel-to-ready measurement took 51 ms. These are local interaction timings using the fox example.

Physical iOS and Android devices, manual screen-reader sessions, import within messaging apps, and live-host caching and CSP remain to be verified.

## Previews and migration references

- [Landing page](docs/previews/home-desktop.png)
- [Desktop editor with a verified export](docs/previews/editor-desktop.png)
- [Phone editor before upload](docs/previews/editor-mobile.png)
- [Phone editor with a photo loaded](docs/previews/editor-mobile-loaded.png)
- [Original site review](SITE_REVIEW.md)
- [Rebuild prompt](REBUILD_PROMPT.md)

The fox is original generated artwork. The orbit GIF and the video test pattern were generated for this project.
