/**
 * Allocation donut geometry (onboarding). Angles are visual only and never feed back
 * into an amount; amounts stay integer minor units.
 */

export type DonutInput = { id: string; amountMinor: number };
export type DonutSegment = { id: string; startDeg: number; sweepDeg: number; neutral: boolean };
export type DonutModel = { segments: DonutSegment[]; over: boolean };

export const UNALLOCATED_ID = '__unallocated';
const FULL_DEG = 360;

/**
 * True ratios. Within the limit the circle is the monthly limit and the unallocated rest is a
 * neutral segment; over the limit the circle is the allocated total (no neutral part) and the
 * caller shows the over state. Zero amounts get no segment; tiny amounts keep their true (tiny)
 * angle instead of being inflated, so the other ratios stay honest.
 */
export function donutModel(parts: readonly DonutInput[], limitMinor: number): DonutModel {
  const allocated = parts.reduce((sum, p) => sum + Math.max(0, p.amountMinor), 0);
  const over = allocated > limitMinor;
  const total = over ? allocated : limitMinor;
  if (total <= 0) return { segments: [], over: false };
  const all = [
    ...parts.map((p) => ({ id: p.id, amountMinor: Math.max(0, p.amountMinor), neutral: false })),
    ...(over ? [] : [{ id: UNALLOCATED_ID, amountMinor: limitMinor - allocated, neutral: true }]),
  ];
  const segments: DonutSegment[] = [];
  let cursor = 0;
  for (const p of all) {
    if (p.amountMinor <= 0) continue;
    const sweepDeg = (p.amountMinor / total) * FULL_DEG;
    segments.push({ id: p.id, startDeg: cursor, sweepDeg, neutral: p.neutral });
    cursor += sweepDeg;
  }
  return { segments, over };
}

/** Visual gap between neighbours: never more than a third of a segment, so slivers stay visible. */
export function segmentGap(sweepDeg: number, gapDeg: number): number {
  return Math.min(gapDeg, sweepDeg / 3);
}

/** Segment under a touch point (clockwise from 12 o'clock), or null for the hole / outside. */
export function segmentAt(
  model: DonutModel,
  point: { x: number; y: number },
  ring: { size: number; strokeWidth: number; slop: number },
): string | null {
  const c = ring.size / 2;
  const dx = point.x - c;
  const dy = point.y - c;
  const distance = Math.sqrt(dx * dx + dy * dy);
  const outer = c + ring.slop;
  const inner = c - ring.strokeWidth - ring.slop;
  if (distance > outer || distance < inner) return null;
  const angle = ((Math.atan2(dy, dx) * 180) / Math.PI + 90 + FULL_DEG) % FULL_DEG;
  const hit = model.segments.find((s) => angle >= s.startDeg && angle < s.startDeg + s.sweepDeg);
  return hit ? hit.id : null;
}
