import { useEffect } from "react";
import { View } from "react-native";
import Animated, { FadeInDown, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from "react-native-reanimated";
import { useTheme } from "@theme";
import { Button, Icon, ProgressBar, Text } from "@ui";

interface Props {
  daysRemaining: number;
  totalDays?: number;
  onUpgrade: () => void;
}

/**
 * Free-trial countdown. The bar depletes as days pass; under 7 days it turns amber, and at zero it turns red and pulses.
 */
export function TrialBanner({ daysRemaining, totalDays = 90, onUpgrade }: Props) {
  const t = useTheme();
  const reduced = useReducedMotion();
  const expired = daysRemaining <= 0;
  const warn = daysRemaining <= 7;
  const pulse = useSharedValue(1);
  useEffect(() => {
    if (!expired || reduced) return;
    pulse.value = withRepeat(withSequence(withTiming(0.55, { duration: 700 }), withTiming(1, { duration: 700 })), -1);
  }, [expired, reduced, pulse]);
  const pulseStyle = useAnimatedStyle(() => ({ opacity: pulse.value }));

  const c = expired ? t.colors.errorText : warn ? t.colors.warningText : t.colors.primaryText;
  const bg = expired ? t.colors.errorBg : warn ? t.colors.warningBg : t.colors.glass;
  const border = expired ? t.colors.error : warn ? t.colors.warning : t.colors.glassBorder;
  const label = expired ? "Trial ended" : `${daysRemaining} ${daysRemaining === 1 ? "day" : "days"} left`;

  return (
    <Animated.View
      entering={FadeInDown.springify().damping(18)}
      accessible
      accessibilityRole="summary"
      accessibilityLabel={expired ? "Your free trial has ended" : `Free trial: ${daysRemaining} days remaining`}
      style={[{ borderRadius: t.radius.lg, borderWidth: 1, borderColor: border, backgroundColor: bg, padding: t.spacing.lg, gap: t.spacing.md }, expired && pulseStyle]}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: t.spacing.sm }}>
        <Icon name={expired ? "alert-circle" : warn ? "time" : "gift-outline"} size={20} color={c} />
        <Text variant="labelSmall" style={{ color: c, flex: 1 }}>Free trial</Text>
        <Text variant="titleMedium" style={{ color: c }}>{label}</Text>
      </View>
      <ProgressBar progress={Math.max(0, daysRemaining) / totalDays} tone={expired ? "error" : warn ? "warning" : "primary"} accessibilityLabel="Trial time remaining" />
      {(warn || daysRemaining <= 14) && <Button label={expired ? "Subscribe now" : "Choose a plan"} size="sm" variant={warn ? "primary" : "secondary"} onPress={onUpgrade} />}
    </Animated.View>
  );
}
