import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useState } from "react";
import { View, type DimensionValue, type LayoutChangeEvent, type ViewStyle } from "react-native";
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import { useTheme } from "@theme";

export interface SkeletonProps {
  width?: DimensionValue;
  height?: number;
  radius?: number;
  style?: ViewStyle;
}

/** Shimmering placeholder. Respects the OS "reduce motion" setting (renders a static block). */
export function Skeleton({ width = "100%", height = 16, radius, style }: SkeletonProps) {
  const t = useTheme();
  const reduced = useReducedMotion();
  const [w, setW] = useState(0);
  const x = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    x.value = 0;
    x.value = withRepeat(withTiming(1, { duration: 1300, easing: Easing.inOut(Easing.quad) }), -1, false);
  }, [reduced, x]);
  const shimmer = useAnimatedStyle(() => ({ transform: [{ translateX: -w + x.value * w * 2 }] }));
  const onLayout = (e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width);

  return (
    <View
      onLayout={onLayout}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[{ width, height, borderRadius: radius ?? t.radius.sm, backgroundColor: t.colors.skeletonBase, overflow: "hidden" }, style]}
    >
      {!reduced && w > 0 && (
        <Animated.View style={[{ position: "absolute", top: 0, bottom: 0, width: w }, shimmer]}>
          <LinearGradient colors={["transparent", t.colors.skeletonHighlight, "transparent"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flex: 1 }} />
        </Animated.View>
      )}
    </View>
  );
}

export const SkeletonCircle = ({ size = 44 }: { size?: number }) => <Skeleton width={size} height={size} radius={size / 2} />;

export function SkeletonText({ lines = 3, lastLineWidth = "60%" }: { lines?: number; lastLineWidth?: DimensionValue }) {
  return (
    <View style={{ gap: 8 }}>
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} height={12} width={i === lines - 1 ? lastLineWidth : "100%"} />
      ))}
    </View>
  );
}

/** A list-row placeholder (avatar + two lines): drop several in while data loads. */
export function SkeletonRow() {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8 }}>
      <SkeletonCircle />
      <View style={{ flex: 1, gap: 8 }}>
        <Skeleton height={14} width="55%" />
        <Skeleton height={12} width="85%" />
      </View>
    </View>
  );
}
