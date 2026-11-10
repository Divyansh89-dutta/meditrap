import { Blur, Canvas, Circle, Fill, Group, LinearGradient, vec } from "@shopify/react-native-skia";
import { useEffect, useState } from "react";
import { StyleSheet, View, type LayoutChangeEvent } from "react-native";
import { Easing, useDerivedValue, useReducedMotion, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import type { ThemeColors } from "@theme";

/** Skia "aurora": a gradient with three blurred light blobs drifting on slow sine loops, all on the UI thread. */
export function HeroBackground({ colors }: { colors: ThemeColors["gradientHero"] }) {
  const reduced = useReducedMotion();
  const [{ w, h }, setSize] = useState({ w: 0, h: 0 });
  const p = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    p.value = withRepeat(withTiming(1, { duration: 9000, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [reduced, p]);

  const x1 = useDerivedValue(() => w * (0.15 + 0.35 * p.value));
  const y1 = useDerivedValue(() => h * (0.2 + 0.25 * p.value));
  const x2 = useDerivedValue(() => w * (0.85 - 0.4 * p.value));
  const y2 = useDerivedValue(() => h * (0.35 + 0.4 * (1 - p.value)));
  const x3 = useDerivedValue(() => w * (0.4 + 0.3 * (1 - p.value)));
  const y3 = useDerivedValue(() => h * (0.95 - 0.35 * p.value));
  const onLayout = (e: LayoutChangeEvent) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" onLayout={onLayout}>
      {w > 0 && (
        <Canvas style={StyleSheet.absoluteFill}>
          <Fill><LinearGradient start={vec(0, 0)} end={vec(w, h)} colors={[...colors]} /></Fill>
          <Group opacity={0.9}>
            <Circle cx={x1} cy={y1} r={w * 0.38} color="rgba(45,212,191,0.45)"><Blur blur={48} /></Circle>
            <Circle cx={x2} cy={y2} r={w * 0.32} color="rgba(6,182,212,0.40)"><Blur blur={44} /></Circle>
            <Circle cx={x3} cy={y3} r={w * 0.28} color="rgba(147,197,253,0.30)"><Blur blur={40} /></Circle>
          </Group>
        </Canvas>
      )}
    </View>
  );
}
