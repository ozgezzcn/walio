/**
 * Motion tokens — docs/MOTION_GUIDELINES.md §2. Pure data: Reanimated objects are
 * created from these in src/ui/animations.
 */

/**
 * Ranges: press 80–120, micro 120–180, content 180–250, sheet 220–320, chart 300–500,
 * amount 250–450 ms. Nothing here makes the user wait: every animation is interruptible.
 */
export const duration = {
  micro: 140,
  fast: 200,
  base: 240,
  sheetClose: 260,
  counter: 420,
  chart: 480,
  themeFade: 220,
  /** Quick overshoot step of the category-select pop. */
  pop: 70,
  /** Pause before the success check draws in. */
  checkSettle: 80,
  /** How long the save confirmation stays before the sheet closes. */
  successHold: 420,
  /** Dashboard values start counting once the sheet is mostly gone (hold + ~40 % of close). */
  afterSaveDelay: 520,
} as const;

export const stagger = {
  step: 50,
  /** Delay between dashboard sections (header, hero, categories). */
  section: 75,
  maxItems: 8,
} as const;

/** Duration-based spring configs (Reanimated 4 `withSpring` duration + dampingRatio). */
export const spring = {
  snappy: { duration: 280, dampingRatio: 0.9 },
  bouncy: { duration: 420, dampingRatio: 0.6 },
  press: { duration: 110, dampingRatio: 1 },
  sheet: { duration: 320, dampingRatio: 0.88 },
  entrance: { duration: 392, dampingRatio: 0.9 },
} as const;

/** cubic-bezier control points for `Easing.bezier`. */
export const easing = {
  standard: [0.2, 0, 0, 1],
  emphasizedOut: [0.05, 0.7, 0.1, 1],
} as const;

export const pressScale = 0.96;
/** The FAB is the primary action and presses deeper than other controls. */
export const fabPressScale = 0.9;
export const selectPopScale = 1.08;
/** Opacity removed from a pressed surface. */
export const pressOpacityDrop = 0.1;
