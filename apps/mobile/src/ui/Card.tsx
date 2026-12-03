import { Pressable, View, type ViewStyle } from "react-native";
import Animated, { FadeInDown, useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import type { ReactNode } from "react";
import { springs, staggerDelay, useTheme } from "@theme";
import { haptic } from "@utils/haptics";

export interface CardProps {
  children: ReactNode;
  variant?: "solid" | "glass" | "outline";
  onPress?: () => void;
  /** Fires on touch-down, before the tap completes (used to prefetch what the tap will open). */
  onPressIn?: () => void;
  /** Long-press (e.g. open a context menu). Fires a medium haptic. */
  onLongPress?: () => void;
  /** Position in a list: drives the staggered entrance. */
  index?: number;
  /** Disable the entrance animation (e.g. inside already-animated lists). */
  animateIn?: boolean;
  padding?: number;
  style?: ViewStyle;
  accessibilityLabel?: string;
  testID?: string;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Surface with a spring press (when tappable) and a fade+rise entrance. */
export function Card({ children, variant = "solid", onPress, onPressIn, onLongPress, index = 0, animateIn = true, padding, style, accessibilityLabel, testID }: CardProps) {
  const t = useTheme();
  const scale = useSharedValue(1);
  const press = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  const base: ViewStyle = {
    borderRadius: t.radius.lg,
    padding: padding ?? t.spacing.lg,
    backgroundColor: variant === "glass" ? t.colors.glass : t.colors.surface,
    borderWidth: variant === "solid" ? 0 : 1,
    borderColor: variant === "glass" ? t.colors.glassBorder : t.colors.border,
    ...(variant === "solid" ? t.shadows.subtle : null),
  };
  const entering = animateIn ? FadeInDown.delay(staggerDelay(index)).springify().damping(18) : undefined;

  if (!onPress) {
    return (
      <Animated.View entering={entering} style={[base, style]} testID={testID} accessibilityLabel={accessibilityLabel}>
        {children}
      </Animated.View>
    );
  }
  return (
    <Animated.View entering={entering}>
      <AnimatedPressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPressIn={() => { scale.value = withSpring(0.98, springs.snappy); onPressIn?.(); }}
        onPressOut={() => { scale.value = withSpring(1, springs.snappy); }}
        onLongPress={onLongPress ? () => { haptic.medium(); onLongPress(); } : undefined}
        delayLongPress={350}
        onPress={() => { haptic.selection(); onPress(); }}
        style={[base, press, style]}
      >
        {children}
      </AnimatedPressable>
    </Animated.View>
  );
}

export const CardRow = ({ children, style }: { children: ReactNode; style?: ViewStyle }) => (
  <View style={[{ flexDirection: "row", alignItems: "center" }, style]}>{children}</View>
);
