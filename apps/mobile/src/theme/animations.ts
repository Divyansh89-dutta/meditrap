import { Easing } from "react-native-reanimated";

/** Spring presets for `withSpring`. */
export const springs = {
  snappy: { damping: 15, stiffness: 150 },
  gentle: { damping: 20, stiffness: 120 },
  bouncy: { damping: 8, stiffness: 180 },
} as const;

/** Durations (ms) for `withTiming`. */
export const durations = { fast: 200, normal: 300, slow: 500 } as const;

export const easing = {
  standard: Easing.bezier(0.2, 0, 0, 1),
  decelerate: Easing.out(Easing.cubic),
  accelerate: Easing.in(Easing.cubic),
} as const;

/**
 * Delay for list item `index` (ms). Only the first `max` items stagger; items scrolled into view later
 * enter immediately (otherwise row 40 would wait 2 seconds).
 */
export const staggerDelay = (index: number, step = 50, max = 10) => (index < max ? index * step : 0);
