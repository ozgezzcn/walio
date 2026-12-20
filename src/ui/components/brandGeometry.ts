/**
 * Walio symbol geometry (D-059), shared by the in-app BrandMark and the asset generator
 * (assets/brand/generate.mjs imports this file directly). Pure math, no React.
 *
 * One continuous stroke: a "W" drops from the top of the budget ring and rejoins it, the ring
 * runs on around the bottom like a progress arc and stops with a round cap; the rest of the
 * circle is a faint track — the "what's left" ring and the initial in one mark.
 */

/** Clockwise angles from 12 o'clock (degrees). */
const W_LEFT = 318;
const W_RIGHT = 42;
/** Where the progress arc stops (lower left); from here to W_LEFT is the track. */
const ARC_END = 232;
/** W inner points in ring radii (x right, y down, centre 0,0). */
const W_VALLEY = { x: 0.3, y: 0.2 };
const W_PEAK_Y = -0.38;
/** Stroke width in ring radii. */
export const BRAND_STROKE_RATIO = 0.25;

export type BrandPaths = { stroke: string; track: string; strokeWidth: number };

/** Paths for a symbol of ring radius `r` centred at (`cx`, `cy`). */
export function brandPaths(cx: number, cy: number, r: number): BrandPaths {
  const at = (deg: number) => {
    const rad = (deg * Math.PI) / 180;
    return `${(cx + r * Math.sin(rad)).toFixed(2)} ${(cy - r * Math.cos(rad)).toFixed(2)}`;
  };
  const p = (x: number, y: number) => `${(cx + r * x).toFixed(2)} ${(cy + r * y).toFixed(2)}`;
  const arcSweep = (ARC_END - W_RIGHT + 360) % 360;
  const stroke = [
    `M ${at(W_LEFT)}`,
    `L ${p(-W_VALLEY.x, W_VALLEY.y)}`,
    `L ${p(0, W_PEAK_Y)}`,
    `L ${p(W_VALLEY.x, W_VALLEY.y)}`,
    `L ${at(W_RIGHT)}`,
    `A ${r} ${r} 0 ${arcSweep > 180 ? 1 : 0} 1 ${at(ARC_END)}`,
  ].join(' ');
  const track = `M ${at(ARC_END)} A ${r} ${r} 0 0 1 ${at(W_LEFT)}`;
  return { stroke, track, strokeWidth: r * BRAND_STROKE_RATIO };
}
