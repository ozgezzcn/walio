import { donutModel, segmentAt, segmentGap, UNALLOCATED_ID } from './donutGeometry';

describe('donutModel', () => {
  it('uses true ratios of the limit and a neutral unallocated segment', () => {
    const model = donutModel(
      [
        { id: 'a', amountMinor: 1_000_000 },
        { id: 'b', amountMinor: 1_000_000 },
      ],
      4_000_000,
    );
    expect(model.over).toBe(false);
    expect(model.segments.map((s) => [s.id, s.startDeg, s.sweepDeg])).toEqual([
      ['a', 0, 90],
      ['b', 90, 90],
      [UNALLOCATED_ID, 180, 180],
    ]);
  });

  it('over the limit: the circle is the allocated total, no neutral segment', () => {
    const model = donutModel(
      [
        { id: 'a', amountMinor: 3_000 },
        { id: 'b', amountMinor: 1_000 },
      ],
      2_000,
    );
    expect(model.over).toBe(true);
    expect(model.segments.map((s) => s.sweepDeg)).toEqual([270, 90]);
  });

  it('skips zero amounts, keeps tiny ones at their true angle, handles a zero limit', () => {
    const model = donutModel(
      [
        { id: 'zero', amountMinor: 0 },
        { id: 'tiny', amountMinor: 1 },
      ],
      3_600_000,
    );
    expect(model.segments.map((s) => s.id)).toEqual(['tiny', UNALLOCATED_ID]);
    expect(model.segments[0]?.sweepDeg).toBeCloseTo(0.0001, 6);
    expect(donutModel([], 0)).toEqual({ segments: [], over: false });
  });

  it('segment gap never exceeds a third of the segment', () => {
    expect(segmentGap(90, 2)).toBe(2);
    expect(segmentGap(3, 2)).toBe(1);
  });
});

describe('segmentAt', () => {
  const model = donutModel(
    [
      { id: 'a', amountMinor: 1 },
      { id: 'b', amountMinor: 1 },
    ],
    4,
  );
  const ring = { size: 100, strokeWidth: 10, slop: 0 };
  it('finds the segment clockwise from 12 o’clock; hole and outside are null', () => {
    expect(segmentAt(model, { x: 50 + 45 * Math.SQRT1_2, y: 50 - 45 * Math.SQRT1_2 }, ring)).toBe('a'); // 45°
    expect(segmentAt(model, { x: 50 + 45 * Math.SQRT1_2, y: 50 + 45 * Math.SQRT1_2 }, ring)).toBe('b'); // 135°
    expect(segmentAt(model, { x: 5, y: 50 }, ring)).toBe(UNALLOCATED_ID); // 270°
    expect(segmentAt(model, { x: 50, y: 50 }, ring)).toBeNull();
    expect(segmentAt(model, { x: 120, y: 50 }, ring)).toBeNull();
  });
});
