import { useEffect, useState } from "react";
import { useAnimatedReaction, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { easing } from "@theme";

/** Counts from 0 to `target` (integers). With reduce-motion on it jumps straight to the value. */
export function useCountUp(target: number, duration = 900): number {
  const reduced = useReducedMotion();
  const v = useSharedValue(0);
  const [shown, setShown] = useState(reduced ? target : 0);

  useAnimatedReaction(
    () => Math.round(v.value),
    (cur, prev) => { if (cur !== prev) scheduleOnRN(setShown, cur); },
  );
  useEffect(() => {
    if (reduced) { setShown(target); return; }
    v.value = withTiming(target, { duration, easing: easing.decelerate });
  }, [target, duration, reduced, v]);

  return shown;
}
