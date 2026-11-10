import { LinearGradient } from "expo-linear-gradient";
import { useEffect } from "react";
import { View, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { durations, easing, useTheme } from "@theme";

export interface ProgressBarProps {
  /** 0..1 */
  progress: number;
  height?: number;
  tone?: "primary" | "warning" | "error";
  accessibilityLabel?: string;
  style?: ViewStyle;
}

export function ProgressBar({ progress, height = 8, tone = "primary", accessibilityLabel = "Progress", style }: ProgressBarProps) {
  const t = useTheme();
  const clamped = Math.max(0, Math.min(1, progress));
  const w = useSharedValue(clamped);
  useEffect(() => { w.value = withTiming(clamped, { duration: durations.slow, easing: easing.standard }); }, [clamped, w]);
  const fill = useAnimatedStyle(() => ({ width: `${w.value * 100}%` }));
  const colors: readonly [string, string] =
    tone === "warning" ? [t.colors.warning, "#F97316"] : tone === "error" ? [t.colors.error, "#DC2626"] : [t.colors.primary, t.colors.accent];

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped * 100) }}
      style={[{ height, borderRadius: height / 2, backgroundColor: t.colors.surfaceMuted, overflow: "hidden" }, style]}
    >
      <Animated.View style={[{ height: "100%", borderRadius: height / 2, overflow: "hidden" }, fill]}>
        <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flex: 1 }} />
      </Animated.View>
    </View>
  );
}
