# Accessibility

Target: WCAG 2.2 AA for mobile content + platform guidance (Apple HIG, Material).

## Requirements
- Contrast: text >= 4.5:1, large text (>= 18 pt or 14 pt bold) >= 3:1, UI boundaries/states >= 3:1
  (WCAG 2.2 SC 1.4.3, 1.4.11). Token table in `DESIGN_SYSTEM.md` §2.4.
- Touch targets >= 44×44 pt (Apple HIG) — Android guidance is 48 dp; we use 48 for keypad and tab
  bar and >= 44 elsewhere, using `hitSlop` where visuals are smaller.
- Screen readers: every interactive element has `accessibilityRole` (or `role`) and a label.
  Amounts announced in words via formatted currency string ("39.250 Türk lirası kaldı").
- Progress (ring, bars): `accessibilityRole="progressbar"` with `accessibilityValue {min, max, now, text}`
  where `text` is "Market: 7.250 TL left of 8.000 TL".
- Swipe actions duplicated as `accessibilityActions` (delete, edit) with `onAccessibilityAction`.
- Charts: summary label + list alternative (legend rows are focusable).
- Font scaling: support up to 1.3x without clipping; amounts may shrink to 0.7 min scale.
- Reduced motion: `AccessibilityInfo.isReduceMotionEnabled` + `reduceMotionChanged` listener for live
  updates (Reanimated `useReducedMotion` reads only at startup) + in-app override.
- Color is never the only signal: over-budget has icon + text + color.
- Focus order follows visual order; sheets trap focus and return it on close.

## Verification
Automated: label, role and touch-target audits in the Playwright layout suite (web build) and the
token contrast test. A VoiceOver (iOS) and TalkBack (Android) pass on a device is still open.
