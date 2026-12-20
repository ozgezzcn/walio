/** Spacing (4-pt grid), radius scale, icon sizes — docs/DESIGN_SYSTEM.md §4–5. */
export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  '2xl': 32,
  '3xl': 40,
} as const;

/** The only radius values allowed in the app. */
export const radius = {
  sm: 10,
  md: 16,
  lg: 24,
  full: 999,
} as const;

export const iconSize = {
  sm: 16,
  md: 20,
  lg: 24,
} as const;

export const iconStrokeWidth = 1.75;

/** Minimum touch target (pt). Keypad and tab bar use `touchTargetLarge`. */
export const touchTarget = 44;
export const touchTargetLarge = 48;

/**
 * Web on wide screens (tablet, desktop): the phone layout is centred at this width instead of
 * being stretched (D-063). Mirrored by `max-width` of `#root` in public/index.html.
 */
export const webMaxAppWidth = 480;
