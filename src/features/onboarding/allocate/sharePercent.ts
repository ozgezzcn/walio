import { formatPermille, usedPermille, type PercentLocale } from '@/domain/calculations/percent';
import { toMinor } from '@/domain/models/money';

/** Share of the monthly limit with P6 rounding (per-mille, floored): 9.900 / 40.000 → "%24,7". */
export function shareOfLimit(partMinor: number, limitMinor: number, locale: PercentLocale): string {
  if (limitMinor <= 0) return formatPermille(0, locale, false);
  const permille = usedPermille(toMinor(limitMinor), toMinor(Math.max(0, partMinor)));
  return formatPermille(permille, locale, partMinor > 0);
}
