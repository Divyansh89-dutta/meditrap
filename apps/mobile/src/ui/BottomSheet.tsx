import { useCallback, useEffect, useState, type ReactNode } from "react";
import { BackHandler, Modal as RNModal, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { durations, springs, useTheme } from "@theme";
import { haptic } from "@utils/haptics";
import { Text } from "./Text";

export interface BottomSheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  /** Visible heights as fractions of the screen, ascending. Drag between them; drag below the first to dismiss. */
  snapPoints?: number[];
  children: ReactNode;
}

/**
 * Gesture-driven sheet. Drag the handle/header to move between snap points; a fast downward fling or
 * dragging past the lowest snap closes it. Content scrolling inside is left to the children.
 */
export function BottomSheet({ visible, onClose, title, snapPoints = [0.5], children }: BottomSheetProps) {
  const t = useTheme();
  const { height: H } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [mounted, setMounted] = useState(visible);

  const snaps = [...snapPoints].sort((a, b) => a - b);
  const maxFrac = snaps[snaps.length - 1] ?? 0.5;
  const sheetH = Math.round(H * maxFrac);
  // translateY for each snap (0 = fully open at the largest snap); `closed` hides the whole sheet.
  const positions = snaps.map((s) => Math.round((maxFrac - s) * H));
  const closed = sheetH + insets.bottom;

  const y = useSharedValue(closed);
  const startY = useSharedValue(closed);

  const finishClose = useCallback(() => { setMounted(false); onClose(); }, [onClose]);
  const open = useCallback(() => { y.value = withSpring(positions[0] ?? 0, springs.gentle); }, [y, positions]);
  const close = useCallback(() => { y.value = withTiming(closed, { duration: durations.normal }, (done) => { if (done) scheduleOnRN(finishClose); }); }, [y, closed, finishClose]);

  useEffect(() => {
    if (visible) { setMounted(true); y.value = closed; requestAnimationFrame(open); }
    else if (mounted) close();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run on visibility change only
  }, [visible]);

  useEffect(() => {
    if (!mounted) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => { close(); return true; });
    return () => sub.remove();
  }, [mounted, close]);

  const pan = Gesture.Pan()
    .onStart(() => { startY.value = y.value; })
    .onUpdate((e) => { y.value = Math.max(0, startY.value + e.translationY); })
    .onEnd((e) => {
      const projected = y.value + e.velocityY * 0.15;
      const targets = [...positions, closed];
      let best = targets[0] ?? 0;
      for (const p of targets) if (Math.abs(p - projected) < Math.abs(best - projected)) best = p;
      if (best >= closed) { scheduleOnRN(haptic.light); scheduleOnRN(close); }
      else y.value = withSpring(best, springs.gentle);
    });

  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  const backdropStyle = useAnimatedStyle(() => ({ opacity: interpolate(y.value, [positions[0] ?? 0, closed], [1, 0], "clamp") }));

  if (!mounted) return null;
  return (
    <RNModal visible transparent animationType="none" statusBarTranslucent onRequestClose={close}>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: t.colors.overlay }, backdropStyle]}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close sheet" style={StyleSheet.absoluteFill} onPress={close} />
        </Animated.View>
        <Animated.View
          accessibilityViewIsModal
          style={[{ position: "absolute", left: 0, right: 0, bottom: 0, height: sheetH + insets.bottom, backgroundColor: t.colors.surfaceElevated, borderTopLeftRadius: t.radius.xl, borderTopRightRadius: t.radius.xl, borderWidth: 1, borderBottomWidth: 0, borderColor: t.colors.border, ...t.shadows.strong }, sheetStyle]}
        >
          <GestureDetector gesture={pan}>
            <View style={{ alignItems: "center", paddingTop: t.spacing.md, paddingBottom: t.spacing.sm }} accessible accessibilityRole="adjustable" accessibilityLabel="Sheet handle. Swipe down to close.">
              <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: t.colors.borderStrong }} />
              {title && <Text variant="titleLarge" accessibilityRole="header" style={{ marginTop: t.spacing.md }}>{title}</Text>}
            </View>
          </GestureDetector>
          <View style={{ flex: 1, paddingHorizontal: t.spacing.lg, paddingBottom: insets.bottom + t.spacing.lg }}>{children}</View>
        </Animated.View>
      </GestureHandlerRootView>
    </RNModal>
  );
}
