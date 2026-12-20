# Motion Guidelines

Motion explains change: where money moved, what was selected, what will happen. Implementation
uses Reanimated 4 (UI-thread worklets), Gesture Handler and Skia. Tokens in `src/theme/tokens/motion.ts`; Reanimated helpers in `src/ui/animations/motion.ts`.

## 1. Principles
1. **Truth first.** Animations interpolate *display* values toward the real value; the real value
   is updated immediately in state. Screen readers always get the final value.
2. **Interruptible.** Every animation can be retargeted mid-flight (springs from current value).
   Never block input until an animation finishes.
3. **UI thread.** Animate transform/opacity/Skia props via shared values. No `setState` per frame.
4. **Restraint.** One focal animation per moment. No infinite loops except the loading shimmer
   (stops when loaded and is disabled in reduced motion).
5. **Reduced motion.** System setting respected by default (`ReduceMotion.System`), plus an in-app
   override (SE-5). Reduced = fades/instant values, no bounces, no counters rolling.

## 2. Tokens (tune on device)
| Token | Value | Use |
|---|---|---|
| `duration.micro` | 140 ms | Press feedback, overlay fade (`fadeIn/fadeOut`) |
| `duration.fast` | 200 ms | Chip select, icon swap, success check fade |
| `duration.base` | 280 ms | Component enter/exit |
| `duration.sheetOpen` / `sheetClose` | 380 / 300 ms | Sheet close uses `sheetClose`; open uses `spring.sheet` |
| `duration.counter` | 700 ms | Amount count-up |
| `duration.chart` | 800 ms | Ring/bar entrance |
| `duration.themeFade` | 260 ms | Theme veil cross-fade (shipped early, D-028) |
| `duration.pop` / `checkSettle` | 70 / 80 ms | Chip pop overshoot step; pause before success check |
| `duration.successHold` / `afterSaveDelay` | 650 / 600 ms | Save confirmation hold; dashboard counters start |
| `stagger.step` / `maxItems` | 50 ms / 8 | List entrance |
| `spring.snappy` | `{ duration: 280, dampingRatio: 0.9 }` | Snap-back, indicators |
| `spring.bouncy` | `{ duration: 420, dampingRatio: 0.6 }` | Category select, success |
| `spring.press` | `{ duration: 160, dampingRatio: 1 }` | Press in/out |
| `spring.sheet` | `{ duration: 420, dampingRatio: 0.86 }` | Sheet open |
| `spring.entrance` | `{ duration: 392, dampingRatio: 0.9 }` | List row entrance |
| `easing.standard` / `emphasizedOut` | `bezier(0.2,0,0,1)` / `bezier(0.05,0.7,0.1,1)` | Timing transitions |
| `pressScale` / `fabPressScale` / `selectPopScale` | 0.96 / 0.9 / 1.08 | Press, FAB press, chip pop |
| `pressOpacityDrop` | 0.1 | Pressed surface opacity |

Reanimated 4 `withSpring` accepts either physics (`damping`, `stiffness`, `mass`) or
duration-based (`duration`, `dampingRatio`) configs — we use duration-based for predictability.
Verified against Reanimated 4.7.1.

## 3. Pattern catalog
| Pattern | Spec | Reduced motion |
|---|---|---|
| Animated number counter | Shared value → derived text via animated props on a `TextInput`/Skia text; ease-out 700 ms; tabular digits | Jump to value |
| Rolling digits | Per-digit vertical translate, changed digits only (P2) | Crossfade |
| Circular progress (ring) | Skia arc `end` 0→ratio, 800 ms; overspend draws a second danger arc segment; glow only Midnight | Static ring |
| Segmented progress | Category bars grow left→right, stagger 50 ms | Static |
| Staggered list entrance | `FadeInDown.springify()` like preset, 8 px offset, first 8 rows | Fade only |
| Spring press | scale 0.97 + opacity 0.9 on press-in | Opacity only |
| Category selection bounce | Selected chip scale 1→1.06→1 (`spring.bouncy`) + selection haptic | Color change |
| Bottom tab bar | Indicator pill slides (`spring.snappy`), icon scales 1.0→1.1 | Instant |
| Bottom sheet | Spring open, drag to dismiss with velocity, backdrop opacity tied to position | Fade |
| Chart scrubbing | Pan gesture → shared index → cursor + tooltip on UI thread; selection haptic per bar | Same (no motion needed) |
| Chart glow | Active bar/segment glow (Midnight) or tint (Aurora) | Tint only |
| Swipe to delete | ReanimatedSwipeable-style row; threshold 40% width or velocity; row height collapses 240 ms | Instant collapse |
| Undo | Snackbar slides up; on undo row re-expands at its index | Fade |
| Success checkmark | Path draw 300 ms + scale bounce, success haptic | Static icon |
| Budget warning | Single shake (3 cycles, 6 px, 300 ms) + warning haptic when a save crosses 80/100% | Color only |
| Theme transition | Crossfade snapshot 250 ms (P2); tokens switch instantly otherwise | Instant |
| Screen transitions | Native stack defaults; sheets for create/edit | Native |

## 4. Haptics (expo-haptics)
| Event | Haptic |
|---|---|
| Keypad digit | `selectionAsync` |
| Category select | `selectionAsync` |
| Expense saved | `notificationAsync(Success)` |
| Crossing 100% of a budget | `notificationAsync(Warning)` |
| Delete confirmed | `impactAsync(Medium)` |
| Validation error | `notificationAsync(Error)` |
All calls go through `src/utils/haptics.ts`, which checks the user setting (SE-4). iOS skips
haptics in Low Power Mode by design.

## 5. Performance rules
- 60 FPS target; profile with the Perf Monitor and React DevTools profiler on a release build.
- Animate only `transform`, `opacity`, and Skia props. No animating `width/height/top` except
  row-collapse (measured once, then height animation on the UI thread).
- No `runOnJS` in per-frame paths; only at gesture end.
- Memoize Skia paths; rebuild only when data changes.
- Cancel animations on unmount; no timers leaking.

## 6. Implemented motion (2026-12-15)
- Dashboard entrance: header → hero → categories, `FadeInDown` with `stagger.section` (75 ms),
  played once on mount; tabs stay mounted, so switching tabs never replays it.
- Rolling digits (`AnimatedAmount`): each digit column slides its 0–9 strip (`duration.counter`)
  on the UI thread; new columns roll up from 0; reduced motion = instant final value.
- Ring: main arc + (over budget) overflow arc delayed by `duration.base`; `duration.chart`.
- Progress bars: fill slides with translateX (keeps rounded ends), staggered per row.
- Bottom nav: active pill springs (`spring.snappy`) between tabs; press scale + selection haptic;
  add button uses `fabPressScale` + light impact haptic.
- Sheet: chip auto-scrolls the selection into view; preview fades in; save label shows the amount.
- Verified on web via live motion frames (`npm run capture:video`); device FPS not verified.
