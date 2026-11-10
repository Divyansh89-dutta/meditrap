import { View, type ViewStyle } from "react-native";
import Animated, { FadeInDown, interpolate, useAnimatedStyle, type SharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { ReactNode } from "react";
import { useTheme } from "@theme";
import { IconButton } from "../IconButton";
import { Text } from "../Text";

export interface HeaderProps {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  right?: ReactNode;
  /** Pass the screen's scroll offset to fade a divider/background in as content scrolls under the header. */
  scrollY?: SharedValue<number>;
  transparent?: boolean;
  style?: ViewStyle;
}

export function Header({ title, subtitle, onBack, right, scrollY, transparent, style }: HeaderProps) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const chrome = useAnimatedStyle(() => {
    const o = scrollY ? interpolate(scrollY.value, [0, 40], [0, 1], "clamp") : 1;
    return { borderBottomColor: t.colors.border, borderBottomWidth: transparent ? 0 : o };
  });

  return (
    <Animated.View style={[{ paddingTop: insets.top + t.spacing.sm, paddingBottom: t.spacing.md, paddingHorizontal: t.spacing.lg, backgroundColor: transparent ? "transparent" : t.colors.background }, chrome, style]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: t.spacing.sm, minHeight: 44 }}>
        {onBack && <IconButton icon="chevron-back" accessibilityLabel="Go back" onPress={onBack} style={{ marginLeft: -t.spacing.sm }} />}
        <Animated.View entering={FadeInDown.springify().damping(18)} style={{ flex: 1 }}>
          <Text variant="headlineLarge" numberOfLines={1} accessibilityRole="header">{title}</Text>
          {subtitle && <Text variant="bodyMedium" color="textSecondary" numberOfLines={1}>{subtitle}</Text>}
        </Animated.View>
        {right && <View style={{ flexDirection: "row", alignItems: "center", gap: t.spacing.xs }}>{right}</View>}
      </View>
    </Animated.View>
  );
}
