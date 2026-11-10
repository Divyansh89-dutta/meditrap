import { useEffect } from "react";
import { Pressable } from "react-native";
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { durations, springs, useTheme } from "@theme";
import { haptic } from "@utils/haptics";
import { Icon, type IconName } from "./Icon";
import { Text } from "./Text";

export interface ChipProps {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: IconName;
  testID?: string;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function Chip({ label, selected = false, onPress, icon, testID }: ChipProps) {
  const t = useTheme();
  const sel = useSharedValue(selected ? 1 : 0);
  const scale = useSharedValue(1);
  useEffect(() => { sel.value = withTiming(selected ? 1 : 0, { duration: durations.fast }); }, [selected, sel]);

  const style = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(sel.value, [0, 1], [t.colors.surface, t.colors.glass]),
    borderColor: interpolateColor(sel.value, [0, 1], [t.colors.border, t.colors.primary]),
    transform: [{ scale: scale.value }],
  }));

  return (
    <AnimatedPressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPressIn={() => { scale.value = withSpring(0.95, springs.snappy); }}
      onPressOut={() => { scale.value = withSpring(1, springs.bouncy); }}
      onPress={() => { haptic.selection(); onPress?.(); }}
      style={[{ minHeight: 40, paddingHorizontal: t.spacing.lg, borderRadius: t.radius.full, borderWidth: 1.5, flexDirection: "row", alignItems: "center", gap: 6, justifyContent: "center" }, style]}
    >
      {icon && <Icon name={icon} size={16} color={selected ? "primaryText" : "textSecondary"} />}
      <Text variant="labelLarge" color={selected ? "primaryText" : "text"}>{label}</Text>
    </AnimatedPressable>
  );
}
