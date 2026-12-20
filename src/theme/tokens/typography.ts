/** Typography scale — docs/DESIGN_SYSTEM.md §3. Font files load in src/app/_layout.tsx. */

export const fontFamily = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const;

export type TextVariant =
  | 'display'
  | 'title'
  | 'headline'
  | 'body'
  | 'label'
  | 'caption'
  | 'overline'
  | 'metric'
  | 'micro'
  | 'keypad'
  | 'amountXL'
  | 'amountL'
  | 'amountM'
  | 'amountS';

/** How far OS font scaling may enlarge a text role (D-030). Accessibility scaling is never off. */
export type ScaleRole = 'text' | 'amount' | 'control';

type TextStyleToken = {
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
  letterSpacing?: number;
  /** Amounts use tabular figures so columns of numbers align. */
  tabular?: boolean;
  scaleRole: ScaleRole;
};

export const typography: Record<TextVariant, TextStyleToken> = {
  display: { fontFamily: fontFamily.bold, fontSize: 32, lineHeight: 38, scaleRole: 'text' },
  title: { fontFamily: fontFamily.semibold, fontSize: 20, lineHeight: 26, scaleRole: 'text' },
  headline: { fontFamily: fontFamily.semibold, fontSize: 16, lineHeight: 22, scaleRole: 'text' },
  body: { fontFamily: fontFamily.regular, fontSize: 15, lineHeight: 21, scaleRole: 'text' },
  label: { fontFamily: fontFamily.medium, fontSize: 13, lineHeight: 18, scaleRole: 'text' },
  caption: { fontFamily: fontFamily.regular, fontSize: 12, lineHeight: 16, scaleRole: 'text' },
  overline: {
    fontFamily: fontFamily.semibold,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.6,
    scaleRole: 'text',
  },
  /** Value inside a fixed-size graphic (ring centre). Control role: capped at 130 %. */
  metric: {
    fontFamily: fontFamily.semibold,
    fontSize: 16,
    lineHeight: 20,
    tabular: true,
    scaleRole: 'control',
  },
  /** Tab bar labels. */
  micro: { fontFamily: fontFamily.medium, fontSize: 11, lineHeight: 14, scaleRole: 'control' },
  /** Keypad digits: fixed-height keys, so control role. */
  keypad: {
    fontFamily: fontFamily.medium,
    fontSize: 24,
    lineHeight: 30,
    tabular: true,
    scaleRole: 'control',
  },
  /** Hero remaining amount. Fit-scaled to the available width, never truncated. */
  amountXL: { fontFamily: fontFamily.bold, fontSize: 38, lineHeight: 44, tabular: true, scaleRole: 'amount' },
  /** Amount being typed in the expense sheet. */
  amountL: {
    fontFamily: fontFamily.semibold,
    fontSize: 40,
    lineHeight: 48,
    tabular: true,
    scaleRole: 'amount',
  },
  amountM: {
    fontFamily: fontFamily.semibold,
    fontSize: 16,
    lineHeight: 22,
    tabular: true,
    scaleRole: 'amount',
  },
  amountS: {
    fontFamily: fontFamily.medium,
    fontSize: 13,
    lineHeight: 18,
    tabular: true,
    scaleRole: 'amount',
  },
};

/**
 * Upper bounds for OS font scaling per role (D-030). Body text follows Dynamic Type up to 200 %;
 * amounts up to 150 % (they also fit-scale to their row); fixed controls (keypad) up to 130 %.
 */
export const fontScaleCap: Record<ScaleRole, number> = { text: 2, amount: 1.5, control: 1.3 };

/** From this text scale on, label + amount rows stack vertically instead of squeezing words. */
export const stackRowsAboveScale = 1.3;

/** Smallest fit-to-width factor for amounts before the layout must wrap instead. */
export const minAmountFitScale = 0.6;

/** iOS Safari zooms the page when a focused text field's font is below 16 px (web build only). */
export const webMinInputFontSize = 16;
