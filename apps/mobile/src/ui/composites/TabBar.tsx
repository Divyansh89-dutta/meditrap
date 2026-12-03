import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { BlurView } from "expo-blur";
import { useEffect, useState } from "react";
import { Platform, Pressable, View, type LayoutChangeEvent } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { springs, useTheme } from "@theme";
import { haptic } from "@utils/haptics";
import { Text } from "../Text";

const BAR_H = 64;
const PAD = 6;

interface ItemProps {
  focused: boolean;
  label: string;
  /** A number or text in a pill; the empty string is a plain dot. */
  badge?: string | number;
  a11y: string;
  onPress: () => void;
  onLongPress: () => void;
  icon: (color: string) => React.ReactNode;
}

function TabItem({ focused, label, badge, a11y, onPress, onLongPress, icon }: ItemProps) {
  const t = useTheme();
  const f = useSharedValue(focused ? 1 : 0);
  useEffect(() => { f.value = withSpring(focused ? 1 : 0, springs.bouncy); }, [focused, f]);
  const iconStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -2 * f.value }, { scale: 1 + 0.12 * f.value }] }));
  const color = focused ? t.colors.primaryText : t.colors.textSecondary;

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={a11y}
      accessibilityState={{ selected: focused }}
      onPress={onPress}
      onLongPress={onLongPress}
      android_ripple={{ color: t.colors.glassBorder, borderless: true }}
      style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 2 }}
    >
      <Animated.View style={iconStyle}>
        {icon(color)}
        {badge === "" && <View accessibilityElementsHidden style={{ position: "absolute", top: -2, right: -4, width: 10, height: 10, borderRadius: 5, backgroundColor: t.colors.dangerFill, borderWidth: 1.5, borderColor: t.colors.background }} />}
        {badge !== undefined && badge !== "" && badge !== 0 && (
          <View style={{ position: "absolute", top: -4, right: -10, minWidth: 16, height: 16, borderRadius: 8, paddingHorizontal: 4, backgroundColor: t.colors.dangerFill, alignItems: "center", justifyContent: "center" }}>
            <Text variant="labelSmall" style={{ color: t.colors.onDanger, fontSize: 10, lineHeight: 12, letterSpacing: 0 }}>{String(badge)}</Text>
          </View>
        )}
      </Animated.View>
      <Text variant="labelSmall" style={{ color, textTransform: "none", letterSpacing: 0, fontSize: 11 }} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

/** Floating glass tab bar with a spring-animated indicator. Use as `tabBar={(p) => <TabBar {...p} />}`. */
export function TabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [width, setWidth] = useState(0);
  const n = state.routes.length;
  const itemW = width > 0 ? (width - PAD * 2) / n : 0;
  const x = useSharedValue(0);

  useEffect(() => { x.value = withSpring(state.index * itemW, springs.snappy); }, [state.index, itemW, x]);
  const indicator = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);

  return (
    <View pointerEvents="box-none" style={{ position: "absolute", left: 16, right: 16, bottom: Math.max(insets.bottom, 12) }}>
      <View
        onLayout={onLayout}
        style={{ height: BAR_H, borderRadius: t.radius.xl, overflow: "hidden", borderWidth: 1, borderColor: t.colors.glassBorder, backgroundColor: Platform.OS === "web" ? t.colors.surface : t.colors.glass, ...t.shadows.medium }}
      >
        {Platform.OS !== "web" && <BlurView intensity={50} tint={t.isDark ? "dark" : "light"} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />}
        {itemW > 0 && (
          <Animated.View
            pointerEvents="none"
            style={[{ position: "absolute", top: PAD, left: PAD, width: itemW, height: BAR_H - PAD * 2 - 2, borderRadius: t.radius.lg, backgroundColor: t.colors.glass, borderWidth: 1, borderColor: t.colors.glassBorder }, indicator]}
          />
        )}
        <View style={{ flex: 1, flexDirection: "row", paddingHorizontal: PAD }} accessibilityRole="tablist">
          {state.routes.map((route, index) => {
            const { options } = descriptors[route.key]!;
            const focused = state.index === index;
            const label = typeof options.tabBarLabel === "string" ? options.tabBarLabel : (options.title ?? route.name);
            return (
              <TabItem
                key={route.key}
                focused={focused}
                label={label}
                badge={options.tabBarBadge as string | number | undefined}
                a11y={options.tabBarAccessibilityLabel ?? label}
                icon={(color) => options.tabBarIcon?.({ focused, color, size: 24 })}
                onPress={() => {
                  const e = navigation.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
                  if (!focused && !e.defaultPrevented) { haptic.selection(); navigation.navigate(route.name, route.params); }
                }}
                onLongPress={() => navigation.emit({ type: "tabLongPress", target: route.key })}
              />
            );
          })}
        </View>
      </View>
    </View>
  );
}

/** Screens under a floating tab bar need this much bottom padding to avoid being covered. */
export const TAB_BAR_CLEARANCE = BAR_H + 28;
