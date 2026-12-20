import { z } from '@/data/zod';

import {
  CATEGORY_COLOR_KEYS,
  CATEGORY_ICON_KEYS,
  DEFAULT_CATEGORIES,
  PRESELECTED_CATEGORY_KEYS,
} from '@/features/categories/categoryVisuals';
import { newId } from '@/utils/ids';

/** Four screens (D-047): name + currency live on the welcome screen, and the plan is
 * created from the allocation screen (the separate summary step was removed). */
export const ONBOARDING_STEPS = ['welcome', 'limit', 'categories', 'allocate'] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

/** Drafts saved by the six-step flow resume on the screen that now holds the same content. */
const LEGACY_STEPS: Record<string, OnboardingStep> = { profile: 'welcome', summary: 'allocate' };
const stepSchema = z.preprocess(
  (value) => (typeof value === 'string' ? (LEGACY_STEPS[value] ?? value) : value),
  z.enum(ONBOARDING_STEPS),
);

const draftCategorySchema = z.object({
  id: z.string().min(1),
  /** Default category key (name comes from i18n) or null for a custom one. */
  key: z.string().nullable(),
  name: z.string(),
  icon: z.enum(CATEGORY_ICON_KEYS),
  color: z.enum(CATEGORY_COLOR_KEYS),
  selected: z.boolean(),
  limitMinor: z.number().int().nonnegative(),
});

/** Persisted after every step so onboarding survives an app restart (B3). Validated on read. */
export const onboardingDraftSchema = z.object({
  version: z.literal(1),
  step: stepSchema,
  userName: z.string(),
  currency: z.enum(['TRY', 'USD', 'EUR', 'GBP']),
  limitMinor: z.number().int().nonnegative(),
  categories: z.array(draftCategorySchema),
});

export type OnboardingDraft = z.infer<typeof onboardingDraftSchema>;
export type DraftCategory = z.infer<typeof draftCategorySchema>;

export function initialDraft(nameOf: (key: string) => string): OnboardingDraft {
  const preselected = new Set<string>(PRESELECTED_CATEGORY_KEYS);
  const order: readonly string[] = PRESELECTED_CATEGORY_KEYS;
  const rank = (key: string) => (preselected.has(key) ? order.indexOf(key) : order.length);
  return {
    version: 1,
    step: 'welcome',
    userName: '',
    currency: 'TRY',
    limitMinor: 0,
    // Preselected first, in the order above, so the eight starters form the top of the grid.
    categories: [...DEFAULT_CATEGORIES]
      .sort((x, y) => rank(x.key) - rank(y.key))
      .map((c) => ({
        id: newId(),
        key: c.key,
        name: nameOf(c.key),
        icon: c.icon,
        color: c.color,
        selected: preselected.has(c.key),
        limitMinor: 0,
      })),
  };
}
