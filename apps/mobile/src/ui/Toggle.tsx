import { Pressable } from "react-native";
import { useEffect } from "react";
import Animated, { interpolate, interpolateColor, useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { springs, useTheme } from "@theme";
import { haptic } from "@utils/haptics";
import { Icon } from "./Icon";

interface ToggleProps { value: boolean; onChange: (v: boolean) => void; accessibilityLabel: string; disabled?: boolean }

/** Switch whose thumb springs (with a little squash) and whose track cross-fades. */
export function Toggle({ value, onChange, accessibilityLabel, disabled }: ToggleProps) {
  const t = useTheme();
  const p = useSharedValue(value ? 1 : 0);
  const press = useSharedValue(0);
  useEffect(() => { p.value = withSpring(value ? 1 : 0, springs.bouncy); }, [value, p]);

  const track = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(p.value, [0, 1], [t.colors.borderStrong, t.colors.primaryFill]) }));
  const thumb = useAnimatedStyle(() => ({
    transform: [{ translateX: interpolate(p.value, [0, 1], [2, 22]) }, { scaleX: 1 + press.value * 0.2 }],
  }));

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      hitSlop={10}
      onPressIn={() => { press.value = withSpring(1, springs.snappy); }}
      onPressOut={() => { press.value = withSpring(0, springs.snappy); }}
      onPress={() => { haptic.selection(); onChange(!value); }}
    >
      <Animated.View style={[{ width: 48, height: 28, borderRadius: 14, justifyContent: "center", opacity: disabled ? 0.5 : 1 }, track]}>
        <Animated.View style={[{ width: 24, height: 24, borderRadius: 12, backgroundColor: "#fff", ...t.shadows.subtle }, thumb]} />
      </Animated.View>
    </Pressable>
  );
}

/** Square checkbox: the tick springs in. */
export function Checkbox({ value, onChange, accessibilityLabel }: ToggleProps) {
  const t = useTheme();
  const p = useSharedValue(value ? 1 : 0);
  useEffect(() => { p.value = withSpring(value ? 1 : 0, springs.bouncy); }, [value, p]);
  const box = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(p.value, [0, 1], ["transparent", t.colors.primaryFill]), borderColor: interpolateColor(p.value, [0, 1], [t.colors.borderStrong, t.colors.primaryFill]) }));
  const tick = useAnimatedStyle(() => ({ transform: [{ scale: p.value }], opacity: p.value }));
  return (
    <Pressable accessibilityRole="checkbox" accessibilityLabel={accessibilityLabel} accessibilityState={{ checked: value }} hitSlop={10} onPress={() => { haptic.selection(); onChange(!value); }}>
      <Animated.View style={[{ width: 24, height: 24, borderRadius: 7, borderWidth: 2, alignItems: "center", justifyContent: "center" }, box]}>
        <Animated.View style={tick}><Icon name="checkmark" size={16} color="onPrimary" /></Animated.View>
      </Animated.View>
    </Pressable>
  );
}
