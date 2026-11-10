import { useEffect } from "react";
import { Pressable, View } from "react-native";
import Animated, { FadeInDown, useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { springs, staggerDelay, useTheme } from "@theme";
import { haptic } from "@utils/haptics";
import { Badge } from "../Badge";
import { Icon } from "../Icon";
import { Text } from "../Text";

export interface PlanCardProps {
  label: string;
  /** e.g. "₹1,200" */
  price: string;
  /** e.g. "₹100 / month" */
  perMonth?: string;
  description?: string;
  badge?: string;
  selected: boolean;
  onSelect: () => void;
  index?: number;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function PlanCard({ label, price, perMonth, description, badge, selected, onSelect, index = 0 }: PlanCardProps) {
  const t = useTheme();
  const s = useSharedValue(selected ? 1 : 0);
  const press = useSharedValue(1);
  useEffect(() => { s.value = withSpring(selected ? 1 : 0, springs.bouncy); }, [selected, s]);

  const card = useAnimatedStyle(() => ({ transform: [{ scale: (1 + 0.025 * s.value) * press.value }] }));
  const check = useAnimatedStyle(() => ({ transform: [{ scale: s.value }], opacity: s.value }));

  return (
    <Animated.View entering={FadeInDown.delay(staggerDelay(index)).springify().damping(18)}>
      <AnimatedPressable
        accessibilityRole="radio"
        accessibilityState={{ selected }}
        accessibilityLabel={`${label}, ${price}${perMonth ? `, ${perMonth}` : ""}${badge ? `, ${badge}` : ""}`}
        onPressIn={() => { press.value = withSpring(0.98, springs.snappy); }}
        onPressOut={() => { press.value = withSpring(1, springs.snappy); }}
        onPress={() => { haptic.selection(); onSelect(); }}
        style={[
          {
            borderRadius: t.radius.lg, padding: t.spacing.lg, borderWidth: 2, flexDirection: "row", alignItems: "center", gap: t.spacing.lg,
            backgroundColor: selected ? t.colors.glass : t.colors.surface,
            borderColor: selected ? t.colors.primary : t.colors.border,
            ...(selected ? t.shadows.glow : t.shadows.subtle),
          },
          card,
        ]}
      >
        <View style={{ flex: 1, gap: 4 }}>
          {badge && <Badge label={badge} tone="primary" />}
          <Text variant="titleLarge" numberOfLines={1}>{label}</Text>
          {description && <Text variant="bodyMedium" color="textSecondary">{description}</Text>}
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <Text variant="headlineMedium">{price}</Text>
          {perMonth && <Text variant="bodySmall" color="textSecondary">{perMonth}</Text>}
        </View>
        <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: selected ? t.colors.primary : t.colors.borderStrong, alignItems: "center", justifyContent: "center" }}>
          <Animated.View style={[{ width: 26, height: 26, borderRadius: 13, backgroundColor: t.colors.primaryFill, alignItems: "center", justifyContent: "center", position: "absolute" }, check]}>
            <Icon name="checkmark" size={16} color="onPrimary" />
          </Animated.View>
        </View>
      </AnimatedPressable>
    </Animated.View>
  );
}
