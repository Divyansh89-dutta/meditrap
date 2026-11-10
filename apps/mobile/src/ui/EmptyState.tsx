import { useEffect } from "react";
import { View } from "react-native";
import LottieView from "lottie-react-native";
import Animated, { FadeIn, ZoomIn, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import { useTheme } from "@theme";
import { Button } from "./Button";
import { Icon, type IconName } from "./Icon";
import { Text } from "./Text";

const SOURCES = {
  empty: require("../../assets/lottie/empty.json"),
  success: require("../../assets/lottie/success.json"),
  loading: require("../../assets/lottie/loading.json"),
  spinner: require("../../assets/lottie/spinner.json"),
  processing: require("../../assets/lottie/processing.json"),
} as const;

export interface EmptyStateProps {
  title: string;
  message?: string;
  animation?: keyof typeof SOURCES;
  /** Shown instead of the animation when the user prefers reduced motion. */
  fallbackIcon?: IconName;
  action?: { label: string; onPress: () => void };
  compact?: boolean;
}

export function EmptyState({ title, message, animation = "empty", fallbackIcon = "medkit-outline", action, compact }: EmptyStateProps) {
  const t = useTheme();
  const reduced = useReducedMotion();
  const size = compact ? 120 : 180;
  const float = useSharedValue(0);
  useEffect(() => { if (reduced) float.value = withRepeat(withTiming(1, { duration: 1600 }), -1, true); }, [reduced, float]);
  const bob = useAnimatedStyle(() => ({ transform: [{ translateY: -4 * float.value }] }));

  return (
    <Animated.View entering={FadeIn.duration(400)} style={{ alignItems: "center", padding: t.spacing.xl, gap: t.spacing.md }} accessible accessibilityLabel={`${title}. ${message ?? ""}`}>
      <Animated.View entering={ZoomIn.springify().damping(14)}>
        {reduced ? (
          <Animated.View style={[{ width: size * 0.6, height: size * 0.6, borderRadius: size * 0.3, backgroundColor: t.colors.glass, alignItems: "center", justifyContent: "center" }, bob]}>
            <Icon name={fallbackIcon} size={size * 0.3} color="primaryText" />
          </Animated.View>
        ) : (
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <LottieView source={SOURCES[animation]} autoPlay loop={animation !== "success"} style={{ width: size, height: size }} />
          </View>
        )}
      </Animated.View>
      <View style={{ alignItems: "center", gap: 4, maxWidth: 300 }}>
        <Text variant="titleLarge" align="center">{title}</Text>
        {message && <Text variant="bodyMedium" color="textSecondary" align="center">{message}</Text>}
      </View>
      {action && <Button label={action.label} onPress={action.onPress} fullWidth={false} variant="secondary" size="md" style={{ marginTop: t.spacing.sm }} />}
    </Animated.View>
  );
}
