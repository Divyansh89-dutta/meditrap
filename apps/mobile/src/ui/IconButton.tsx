import { Pressable, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { MIN_TARGET, springs, useTheme } from "@theme";
import { haptic } from "@utils/haptics";
import { Icon, type IconName } from "./Icon";

export interface IconButtonProps {
  icon: IconName;
  /** Required: icon-only buttons have no other accessible name. */
  accessibilityLabel: string;
  onPress?: () => void;
  variant?: "filled" | "tonal" | "ghost";
  size?: number;
  iconSize?: number;
  disabled?: boolean;
  style?: ViewStyle;
  testID?: string;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function IconButton({ icon, accessibilityLabel, onPress, variant = "ghost", size = MIN_TARGET, iconSize = 22, disabled, style, testID }: IconButtonProps) {
  const t = useTheme();
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const bg = variant === "filled" ? t.colors.primaryFill : variant === "tonal" ? t.colors.glass : "transparent";
  const fg = variant === "filled" ? t.colors.onPrimary : t.colors.primaryText;
  return (
    <AnimatedPressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      android_ripple={{ color: t.colors.glassBorder, borderless: true, radius: size / 2 }}
      onPressIn={() => { scale.value = withSpring(0.88, springs.snappy); }}
      onPressOut={() => { scale.value = withSpring(1, springs.bouncy); }}
      onPress={() => { haptic.light(); onPress?.(); }}
      style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: "center", justifyContent: "center", opacity: disabled ? 0.5 : 1 }, animated, style]}
    >
      <Icon name={icon} size={iconSize} color={fg} />
    </AnimatedPressable>
  );
}
