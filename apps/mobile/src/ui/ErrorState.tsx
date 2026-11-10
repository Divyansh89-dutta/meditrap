import { useEffect } from "react";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from "react-native-reanimated";
import { useTheme } from "@theme";
import { haptic } from "@utils/haptics";
import { EmptyState } from "./EmptyState";
import { Card } from "./Card";

interface Props { title?: string; message: string; onRetry?: () => void }

/** Inline error card that shakes once when it appears, so a failure isn't missed. */
export function ErrorState({ title = "Something went wrong", message, onRetry }: Props) {
  const t = useTheme();
  const reduced = useReducedMotion();
  const x = useSharedValue(0);
  useEffect(() => {
    haptic.warning();
    if (!reduced) x.value = withSequence(withTiming(-10, { duration: 60 }), withRepeat(withTiming(10, { duration: 110 }), 4, true), withTiming(0, { duration: 60 }));
  }, [reduced, x]);
  const shake = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <Animated.View style={[{ margin: t.spacing.lg }, shake]}>
      <Card variant="outline" animateIn={false}>
        <EmptyState title={title} message={message} fallbackIcon="cloud-offline-outline" action={onRetry ? { label: "Try again", onPress: onRetry } : undefined} />
      </Card>
    </Animated.View>
  );
}
