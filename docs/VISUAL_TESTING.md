# Visual Testing (Autonomous Visual QA)

How the UI is checked automatically on the web build: layout audits, visual baselines,
screenshots and motion frames. Decision: D-034.

## What it is — and is not
- Playwright (`@playwright/test`, dev dependency) drives the **Expo web build** in the locally
  installed Chrome (`channel: 'chrome'`; no browser download) at phone-sized viewports.
- It is a **proxy**. Results are reported as *web*, never as native iOS/Android. Native font
  metrics, notch/home-indicator safe areas, haptics, gesture physics, Dynamic Type and real
  60 FPS stay **not verified** until checked on a device or emulator.
- Font scaling *is* testable on web: scaling is applied in JS (D-030), and DevTools'
  "Yazı ölçeği" override (1.15 / 1.3 / 1.5 / 2.0) feeds the same code path.

## Viewports (`playwright.config.ts`) × themes (light/dark via `colorScheme`)
| Project | Size | Represents |
|---|---|---|
| iphone-se | 375×667 | iPhone SE 2/3 |
| iphone-11 | 414×896 | iPhone 11 / XR (user report device size) |
| iphone-13 | 390×844 | iPhone 13/14 (doc screenshots) |
| iphone-15-pro | 393×852 | iPhone 15 Pro |
| iphone-15-pro-max | 430×932 | iPhone 15 Pro Max |
| android-360 | 360×800 | small Android |
| android-412 | 412×915 | Pixel-class Android |
| narrow-320 | 320×568 | worst-case narrow width |

Determinism: `page.clock.setFixedTime` (2026-12-15 10:00 +03:00), `reducedMotion: 'reduce'`,
`tr-TR` locale, Europe/Istanbul timezone. Server: reuses the running Metro on :8081, else starts
`npx expo start --web`.

## Commands
| Script | Does |
|---|---|
| `npm run test:e2e` | `e2e/layout.spec.ts`: layout audit + interactions on all 16 projects |
| `npm run test:visual` | `e2e/visual.spec.ts`: compares against `e2e/__baselines__` (1 % pixel tolerance) |
| `npm run test:visual:update` | Rewrites baselines — only after an **intended** design change, then review the diff |
| `npm run capture:screenshots` | `e2e/capture.spec.ts`: screens per project → `e2e/.artifacts/screens/<project>/` |
| `npm run capture:video` | `e2e/video.spec.ts`: full-motion run, `video.webm` + live frames at start/middle/end of each animation → `e2e/.artifacts/motion/` |
| `MOTION_VIDEO=1 npx playwright test e2e/motionVideo.spec.ts --project=iphone-13-light` | Demo video of the real app (README): H.264 MP4 encoded by the local Chrome → `e2e/.artifacts/video/walio-motion.mp4`; copy it to `docs/media/` deliberately |

| `npm run test:pwa` | `e2e/pwa.spec.ts` on the **production** build (`npm run build:web` + `npm run serve:web`, port 8090): manifest/headers, offline cold start and edits, offline category + backup/CSV/restore, browser restart, update flow, interrupted update, second tab, storage errors, full disk, install notice, screen sizes 320×568 → 1440×900 and landscape. `WALIO_PWA_DIR` = build folder (default `dist`), `WALIO_REVIEW_DIR` = optional screenshot folder |

Run one project: `npx playwright test e2e/layout.spec.ts --project=iphone-13-light`.
Artifacts (`e2e/.artifacts/`) are git-ignored; baselines are kept.

## Automated layout audit (`e2e/helpers.ts › auditLayout`)
Flags on visible elements: ellipsis (glyph width vs box, sub-pixel precise), clipped text
(overflow hidden + scroll width), text off screen, **words broken across lines**, interactive
elements under 44×44. Content inside horizontal scrollers is exempt from off-screen checks.
Plus spec checks: last content above the bottom nav, Save button fully in viewport, selected
chip fully visible, no layout shift on theme switch, financial values via `aria-label`.

## Review loop (every UI change)
IMPLEMENT → RUN (`test:e2e`) → INTERACT → CAPTURE (`capture:screenshots`, `capture:video`) →
**open the PNGs and look** (hierarchy, spacing, contrast, clipping, both themes, 320 and 430
widths, text scale 1.3 and 2.0, animation frames) → FIX → RECAPTURE → REGRESSION (`npm test`,
`test:e2e`, `test:visual`). A passing audit does not replace looking at the images.

## Baseline policy
- A diff in `test:visual` is a regression until shown otherwise.
- Intended change: run `test:visual:update`, inspect the new baseline images, and mention the
  update (which screens, why) in the change description.

## Known limits
- Playwright's Windows WebKit has no OPFS sync access handles, so the web database cannot open
  there; web data tests run in Chromium (Chrome). Safari / iOS Home Screen needs a real device.
- Video decoding to frames headlessly returned blank images in Chrome; frames are therefore
  sampled live with `page.screenshot` during the motion run. The `.webm` is for human playback.
- Expo's web dev-tools button (bottom-left) and Expo Go's floating gear on devices are dev-only
  overlays, not app UI.
- Android emulator / ADB capture: not installed (no SDK/JDK, disk 97 % full, hypervisor change
  needs admin). Native checks need a device or emulator.
