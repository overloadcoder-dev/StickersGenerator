# Destination import test matrix

Reviewed November 30, 2026. The formats below describe Studio’s presets. A successful local export verifies the generated file against Studio’s checks. App import results are still pending for each destination in this matrix.

## Test files

| ID | Input and purpose | SHA-256 |
| --- | --- | --- |
| P | [Fox PNG](../public/examples/fox.png), a static cutout with transparent pixels | `2ad9545d94156fb8cff502982e6cbf5502c45100e5567206223d18568cd31373` |
| A | [Orbit GIF](../public/examples/orbit.gif), a six-frame loop with measurable timing | `45712c8c24766a17746e474752eac9522ab2f4763c84fc8f5fecb8585df7475b` |
| V | [Video with audio](../tests/fixtures/test-pattern-with-audio.mp4), for testing conversion from a clip with an audio track | `3ae3843fe977f82d67b8c8731d4f0a85bd6cd77425417e625989a9404f0a9b42` |

## Profiles and import routes

Use P for every static output format in a row. Use A for each animated format and repeat with V when testing video conversion. Save the exported file and its hash for each run because browsers may encode the same input differently.

| Preset ID | Studio output | Creation route, device, and account | App import evidence |
| --- | --- | --- | --- |
| `whatsapp-static-sticker` | 512 × 512 transparent WebP | Android and iOS via a compatible sticker-pack app. Test gallery creation on Android and iOS as a separate flow because WhatsApp may re-encode the file. | Pending Android and iOS pack and gallery trials |
| `whatsapp-animated-sticker` | Animated WebP export gated | Same pack route with an animated-only pack. Validate short frame delays, looping, and first-frame appearance before enabling. | Blocked by encoder verification |
| `telegram-static-sticker` | 512 × 512 WebP or PNG | Open @Stickers in Telegram. Create or select a static sticker pack, upload the file, assign emoji, and publish in a test account. | Pending desktop, Android, and iOS |
| `telegram-static-emoji` | 100 × 100 WebP or PNG | Use @Stickers with a custom emoji set. Compare creation on a standard account with adding and using the set on Premium. | Pending desktop, Android, and iOS |
| `telegram-video-sticker` | VP9 WebM export gated | Use @Stickers with a video sticker pack. Validate no audio, dimensions, duration, and the documented alpha requirement for imports before enabling. | Blocked by encoder verification |
| `telegram-video-emoji` | 100 × 100 VP9 WebM export gated | Use @Stickers with a video emoji set. Verify plan eligibility separately from file acceptance. | Blocked by encoder verification |
| `slack-static-emoji` | 128 × 128 PNG or JPEG | Emoji picker on Slack desktop or iOS with permission to add custom emoji. Confirm the Android app’s documented creation boundary separately from display. | Pending desktop and iOS uploads, Android playback |
| `slack-animated-emoji` | 128 × 128 GIF | Same Slack route. Check upload and playback with a GIF within the 50-frame cap, then verify frame-limit handling. | Pending desktop and iOS uploads, Android playback |
| `discord-static-sticker` | 320 × 320 PNG | Desktop or web, Server Settings → Stickers. Use a test server with a free slot and a user who can create expressions. Assign a matching emoji. | Pending desktop and web upload, Android and iOS display |
| `discord-animated-sticker` | 320 × 320 APNG | Same sticker settings route. Check alpha, animation, and matching emoji. APNG may carry a `.png` filename. | Pending desktop and web upload, Android and iOS playback |
| `discord-static-emoji` | 128 × 128 PNG, WebP, or JPEG | Desktop or web, Server Settings → Emoji with expression permissions and a free slot. If available, try the separate desktop or web Emoji Studio route. | Pending desktop and web upload, Android and iOS display |
| `discord-animated-emoji` | 128 × 128 GIF | Same Emoji settings route with a free animated slot. Check server or subscriber entitlement separately. | Pending desktop and web upload, Android and iOS playback |
| `signal-static-sticker` | 512 × 512 PNG or WebP | Linked Signal Desktop, File → Create/Upload Sticker Pack. Enter title and author, assign emoji, and add optional cover artwork. Install and check the resulting pack on linked devices. | Pending Windows or macOS creation, Android and iOS display |
| `signal-animated-sticker` | 512 × 512 APNG | Same Signal Desktop route. Confirm animation, alpha, margin, and loop after installing on linked devices. | Pending desktop creation, Android and iOS playback |
| `google-chat-static-emoji` | 128 × 128 PNG compatibility target | Google Chat or Gmail on a computer. Use a work or school account with admin-enabled custom emoji. Create from the emoji picker in a conversation. | Pending desktop upload and organization-scoped display |
| `google-chat-animated-emoji` | 128 × 128 GIF compatibility target | Same Google Chat route. Test acceptance and retained animation separately. Google’s public help leaves file limits unspecified. | Pending desktop upload and organization-scoped playback |
| `wechat-animated-emoji` | 240 × 240 GIF compatibility target | Try personal favorites on Android and iOS before a separate creator portal trial. Account eligibility and submission requirements need verification. | Pending mobile trials and creator portal access |
| `custom` | User-selected width, height, PNG, WebP, or JPEG | Open in a local viewer and verify the requested properties. For an app import, use that destination’s specific route and limits. | Destination-specific |

Telegram TGS targets vector animation and has no Studio preset. A raster video or GIF fixture alone cannot verify TGS export.

## Documented limits and scope

- **WhatsApp.** The Android packaging reference gives inclusive limits of 100 KB for static and 500 KB for animated stickers, with 512 × 512 WebP, a minimum 8 ms frame duration for animated stickers, and a maximum ten seconds for animation. The Android packaging route has pack count and tray-icon requirements. The consumer guide describes the separate built-in photo creator. [Android packaging reference](https://github.com/WhatsApp/stickers/blob/main/Android/README.md#sticker-art-and-app-requirements) · [WhatsApp consumer guide](https://faq.whatsapp.com/1056840314992666/?locale=en_US)
- **Telegram.** PNG and WebP are documented for static sticker and emoji uploads. A sticker must have one 512 px side and its other side may be smaller. A custom emoji must be 100 × 100 px. The sticker import page specifies 512 KB and transparency for static sticker imports. Video limits include VP9 in WebM, no audio, at most three seconds, 30 FPS, and 256 KB. The import page calls video alpha a temporary requirement, so verify the intended route before encoding. [Telegram creator guide](https://core.telegram.org/stickers) · [Sticker import documentation](https://core.telegram.org/import-stickers) · [VP9 encoding guidance](https://core.telegram.org/stickers/webm-vp9-encoding)
- **Slack.** The published GIF limit is 50 frames. Square framing, a transparent background, and a file under 128 KB are recommendations. Custom uploads are available on all plans subject to permissions. [Slack custom emoji guide](https://slack.com/help/articles/206870177-Add-custom-emoji-and-aliases-to-your-workspace)
- **Discord.** Custom stickers use 320 × 320 PNG or APNG and a maximum of 512 KB, with a 60 FPS animation cap. Sticker transparency is guidance. Custom emoji have a separate under-256-KB limit and separate static and animated slots. [Discord sticker requirements](https://support.discord.com/hc/en-us/articles/4402687377815-Tips-for-Sticker-Creators-FAQ) · [Discord custom emoji instructions](https://support.discord.com/hc/en-us/articles/360036479811-How-to-Add-Custom-Emojis-on-Discord)
- **Signal.** The sticker creator accepts PNG or WebP for static and APNG for animated stickers. Signal lists 300 KB and three seconds for animation, resizes stickers to 512 × 512 px, and recommends transparency, a 16 px margin, and 30 or 60 FPS. [Signal sticker creator guidelines](https://support.signal.org/hc/en-us/articles/360031836512-Stickers#stickers_creating)
- **Google Chat.** The workspace administrator controls the feature. Google’s public guide describes desktop creation and organization-scoped use without exact format, size, or motion guarantees. [Google Chat custom emoji guide](https://support.google.com/chat/answer/12800149)
- **WeChat.** The creator portal could not be opened during this review. Studio’s file size and dimensions are compatibility settings pending app and portal verification. [WeChat creator portal](https://sticker.weixin.qq.com/)

## Record an import trial

1. Run the same commit locally or open the matching deployment. Go to `/guides/`, open the preset, and use the fixture listed above. Try every selectable format and capture the File checks panel for the exported asset.
2. Record the exact downloaded format, dimensions, byte count, SHA-256, and any frame or duration measurements. PowerShell can calculate a hash with `Get-FileHash -Algorithm SHA256 -LiteralPath <downloaded-file>`.
3. Use the route from the matrix in an authorized test account or workspace. Record whether the import UI is available, whether upload succeeds, and whether the asset displays, animates, and loops in chat. Test visibility from another platform or account as permitted. In-app sticker creation, pack creation, and account permission failures are distinct outcomes.
4. Save an anonymized result using the columns below. Record exact user-visible errors and whether the platform resized, re-encoded, or flattened the export. Keep file rejection and unavailable features separate from inconsistent playback.

| Date, Studio commit | Profile and fixture | Output file hash and properties | Device, OS, app version | Account tier, permission, import route | Upload and playback result | Error text or evidence |
| --- | --- | --- | --- | --- | --- | --- |
| YYYY-MM-DD, commit | e.g. Slack static emoji, P | Format, dimensions, bytes, SHA-256 | Device model, OS, app version | Plan, role, desktop/iOS flow | Pass, fail, gated, or unavailable | Sanitized message or private test artifact |

## Public host baseline

Read-only HTTP header checks on November 30, 2026 found that [the project path](https://overloadcoder-dev.github.io/StickersGenerator/), [an editor deep link](https://overloadcoder-dev.github.io/StickersGenerator/generator/?preset=discord-animated-sticker), and [the guides route](https://overloadcoder-dev.github.io/StickersGenerator/guides/) each returned HTTP 200 and `text/html`. An intentionally missing project path returned HTTP 404.

[The animation core](https://overloadcoder-dev.github.io/StickersGenerator/ffmpeg/ffmpeg-core.wasm) returned HTTP 200 with `application/wasm` and a Content-Length of 32,232,419 bytes. The successful responses set `Cache-Control: max-age=600`. The sampled responses lacked a Content-Security-Policy header. GitHub Pages reported the successful resources last modified on August 5, 2026. Repeat these checks against the new build after a deployment and verify in-browser handling of the editor query and animation export.
