import { Easing, FadeIn, FadeInDown, FadeOut, LinearTransition, ReduceMotion } from 'react-native-reanimated';

import { duration, easing, spring, stagger } from '@/theme/tokens/motion';

/** Reanimated configs built from motion tokens. `reduced` forces instant results. */

function reduceMotionFlag(reduced: boolean): ReduceMotion {
  return reduced ? ReduceMotion.Always : ReduceMotion.Never;
}

export function timing(durationMs: number, reduced: boolean) {
  const [x1, y1, x2, y2] = easing.standard;
  return {
    duration: durationMs,
    easing: Easing.bezier(x1, y1, x2, y2),
    reduceMotion: reduceMotionFlag(reduced),
  };
}

export function springConfig(name: keyof typeof spring, reduced: boolean) {
  return { ...spring[name], reduceMotion: reduceMotionFlag(reduced) };
}

/** Staggered list entrance (first `stagger.maxItems` rows only). */
export function listEntrance(index: number, reduced: boolean) {
  const delay = Math.min(index, stagger.maxItems) * stagger.step;
  return FadeInDown.delay(delay)
    .springify()
    .duration(spring.entrance.duration)
    .dampingRatio(spring.entrance.dampingRatio)
    .reduceMotion(reduceMotionFlag(reduced));
}

/** Short cross-fade for overlays; honours the in-app reduced-motion override. */
export function fadeIn(reduced: boolean) {
  return FadeIn.duration(duration.micro).reduceMotion(reduceMotionFlag(reduced));
}

export function fadeOut(reduced: boolean) {
  return FadeOut.duration(duration.micro).reduceMotion(reduceMotionFlag(reduced));
}

/** A row added to a live list (new expense): short fade-down; neighbours slide to make room. */
export function rowEnter(reduced: boolean) {
  return FadeInDown.duration(duration.base).reduceMotion(reduceMotionFlag(reduced));
}

export function rowExit(reduced: boolean) {
  return FadeOut.duration(duration.micro).reduceMotion(reduceMotionFlag(reduced));
}

export function rowLayout(reduced: boolean) {
  return LinearTransition.duration(duration.base).reduceMotion(reduceMotionFlag(reduced));
}

/** Dashboard section entrance (header → hero → categories), played once on mount. */
export function sectionEntrance(order: number, reduced: boolean) {
  return FadeInDown.delay(order * stagger.section)
    .duration(duration.base)
    .reduceMotion(reduceMotionFlag(reduced));
}
