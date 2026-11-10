import { useState } from "react";
import { Pressable, View } from "react-native";
import Animated, { FadeInDown, FadeOutDown, useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { springs, useTheme } from "@theme";
import { haptic } from "@utils/haptics";
import { Icon, type IconName } from "./Icon";
import { Text } from "./Text";

export interface FabAction { label: string; icon: IconName; onPress: () => void }
interface Props {
  icon?: IconName;
  label: string;
  /** One action: the button just fires it. Several: it fans them out. */
  actions: FabAction[];
  /** Distance from the bottom (clear the tab bar). */
  bottom?: number;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Floating action button; with several actions it springs them open above the button. */
export function Fab({ icon = "add", label, actions, bottom = 24 }: Props) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  const spin = useSharedValue(0);
  const press = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.value * 45}deg` }, { scale: press.value }] }));
  const single = actions.length === 1;

  const toggle = () => {
    haptic.medium();
    if (single) return actions[0]!.onPress();
    spin.value = withSpring(open ? 0 : 1, springs.bouncy);
    setOpen(!open);
  };

  return (
    <View pointerEvents="box-none" style={{ position: "absolute", right: 20, bottom, alignItems: "flex-end", gap: t.spacing.md }}>
      {open && actions.map((a, i) => (
        <Animated.View key={a.label} entering={FadeInDown.delay(i * 50).springify()} exiting={FadeOutDown.duration(120)}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={a.label}
            onPress={() => { setOpen(false); spin.value = withSpring(0, springs.snappy); a.onPress(); }}
            style={{ flexDirection: "row", alignItems: "center", gap: t.spacing.sm, backgroundColor: t.colors.surfaceElevated, borderRadius: t.radius.full, paddingVertical: 10, paddingHorizontal: t.spacing.lg, borderWidth: 1, borderColor: t.colors.border, ...t.shadows.medium }}
          >
            <Icon name={a.icon} size={20} color="primaryText" />
            <Text variant="labelLarge">{a.label}</Text>
          </Pressable>
        </Animated.View>
      ))}
      <AnimatedPressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ expanded: single ? undefined : open }}
        onPressIn={() => { press.value = withSpring(0.92, springs.snappy); }}
        onPressOut={() => { press.value = withSpring(1, springs.bouncy); }}
        onPress={toggle}
        style={[{ width: 58, height: 58, borderRadius: 29, backgroundColor: t.colors.primaryFill, alignItems: "center", justifyContent: "center", ...t.shadows.glow }, style]}
      >
        <Icon name={icon} size={28} color="onPrimary" />
      </AnimatedPressable>
    </View>
  );
}
