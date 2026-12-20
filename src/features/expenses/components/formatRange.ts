import type { DateRange } from '@/domain/calculations/dateRange';
import { parseLocalDate } from '@/domain/calculations/calendar';

/** "5 Ara – 10 Ara 2026" / one day "5 Aralık 2026"; built from date parts (no UTC parsing). */
export function formatRange(range: DateRange, locale: string): string {
  const toDate = (s: string) => {
    const { year, month, day } = parseLocalDate(s);
    return new Date(year, month - 1, day);
  };
  const from = toDate(range.from);
  const to = toDate(range.to);
  if (range.from === range.to) {
    return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' }).format(from);
  }
  const short = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' });
  const withYear = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' });
  const sameYear = range.from.slice(0, 4) === range.to.slice(0, 4);
  return `${(sameYear ? short : withYear).format(from)} – ${withYear.format(to)}`;
}
