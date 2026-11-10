import { useRef, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import ReanimatedSwipeable, { type SwipeableMethods } from "react-native-gesture-handler/ReanimatedSwipeable";
import { useTheme } from "@theme";
import { haptic } from "@utils/haptics";
import { Icon, type IconName } from "../Icon";
import { Text } from "../Text";

export interface SwipeAction {
  label: string;
  icon: IconName;
  tone: "success" | "error" | "primary";
  onPress: () => void;
}

export interface ListItemProps {
  title: string;
  subtitle?: string;
  leading?: ReactNode;
  trailing?: ReactNode;
  onPress?: () => void;
  /** Revealed by swiping left. */
  rightActions?: SwipeAction[];
  chevron?: boolean;
  accessibilityHint?: string;
}

const ACTION_W = 84;

export function ListItem({ title, subtitle, leading, trailing, onPress, rightActions, chevron, accessibilityHint }: ListItemProps) {
  const t = useTheme();
  const ref = useRef<SwipeableMethods>(null);

  const tone = (k: SwipeAction["tone"]) => (k === "success" ? t.colors.success : k === "error" ? (t.isDark ? t.colors.error : "#B91C1C") : t.colors.primaryFill);
  const toneFg = (k: SwipeAction["tone"]) => (k === "error" && !t.isDark ? "#FFFFFF" : t.isDark ? "#04201D" : "#FFFFFF");

  const row = (
    <Pressable
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={`${title}${subtitle ? `, ${subtitle}` : ""}`}
      accessibilityHint={accessibilityHint ?? (rightActions?.length ? `Swipe left for ${rightActions.map((a) => a.label).join(" or ")}` : undefined)}
      accessibilityActions={rightActions?.map((a) => ({ name: a.label, label: a.label }))}
      onAccessibilityAction={(e) => rightActions?.find((a) => a.label === e.nativeEvent.actionName)?.onPress()}
      disabled={!onPress}
      onPress={() => { haptic.selection(); onPress?.(); }}
      style={{ minHeight: 64, flexDirection: "row", alignItems: "center", gap: t.spacing.md, paddingHorizontal: t.spacing.lg, paddingVertical: t.spacing.md, backgroundColor: t.colors.surface }}
    >
      {leading}
      <View style={{ flex: 1 }}>
        <Text variant="titleMedium" numberOfLines={1}>{title}</Text>
        {subtitle && <Text variant="bodyMedium" color="textSecondary" numberOfLines={2}>{subtitle}</Text>}
      </View>
      {trailing}
      {chevron && <Icon name="chevron-forward" size={18} color="textSecondary" />}
    </Pressable>
  );
  if (!rightActions?.length) return <View style={{ borderRadius: t.radius.lg, overflow: "hidden", borderWidth: 1, borderColor: t.colors.border }}>{row}</View>;

  return (
    <View style={{ borderRadius: t.radius.lg, overflow: "hidden", borderWidth: 1, borderColor: t.colors.border }}>
      <ReanimatedSwipeable
        ref={ref}
        friction={2}
        rightThreshold={40}
        overshootRight={false}
        onSwipeableOpen={() => haptic.light()}
        renderRightActions={() => (
          <View style={{ flexDirection: "row" }}>
            {rightActions.map((a) => (
              <Pressable
                key={a.label}
                accessibilityRole="button"
                accessibilityLabel={a.label}
                onPress={() => { ref.current?.close(); a.onPress(); }}
                style={{ width: ACTION_W, backgroundColor: tone(a.tone), alignItems: "center", justifyContent: "center", gap: 4 }}
              >
                <Icon name={a.icon} size={22} color={toneFg(a.tone)} />
                <Text variant="labelLarge" style={{ color: toneFg(a.tone) }}>{a.label}</Text>
              </Pressable>
            ))}
          </View>
        )}
      >
        {row}
      </ReanimatedSwipeable>
    </View>
  );
}
