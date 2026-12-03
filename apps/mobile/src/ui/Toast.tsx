import { useEffect } from "react";
import { Pressable, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { FadeOut, SlideInUp, useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { create } from "zustand";
import { springs, useTheme } from "@theme";
import { haptic } from "@utils/haptics";
import { Icon, type IconName } from "./Icon";
import { Text } from "./Text";

export type ToastType = "success" | "error" | "info" | "warning";
interface ToastItem { id: number; type: ToastType; title: string; message?: string; duration: number; onPress?: () => void }
interface ToastState { items: ToastItem[]; push: (t: Omit<ToastItem, "id">) => void; dismiss: (id: number) => void }

let nextId = 1;
const useToastStore = create<ToastState>((set) => ({
  items: [],
  push: (t) => set((s) => ({ items: [...s.items.slice(-2), { ...t, id: nextId++ }] })), // at most 3 on screen
  dismiss: (id) => set((s) => ({ items: s.items.filter((i) => i.id !== id) })),
}));

/** `onPress`: tapping the toast runs it (e.g. open the screen a push notification is about) and dismisses the toast. */
type Opts = { message?: string; duration?: number; onPress?: () => void };
const show = (type: ToastType, title: string, o: Opts = {}) => {
  if (type === "success") haptic.success(); else if (type === "error") haptic.error(); else if (type === "warning") haptic.warning();
  useToastStore.getState().push({ type, title, message: o.message, duration: o.duration ?? (type === "error" ? 5000 : 3000), onPress: o.onPress });
};

/** Imperative API: works outside React (e.g. the API client's error handler). */
export const toast = {
  success: (title: string, o?: Opts) => show("success", title, o),
  error: (title: string, o?: Opts) => show("error", title, o),
  info: (title: string, o?: Opts) => show("info", title, o),
  warning: (title: string, o?: Opts) => show("warning", title, o),
};

const ICONS: Record<ToastType, IconName> = { success: "checkmark-circle", error: "alert-circle", info: "information-circle", warning: "warning" };

function ToastView({ item }: { item: ToastItem }) {
  const t = useTheme();
  const dismiss = useToastStore((s) => s.dismiss);
  const y = useSharedValue(0);
  useEffect(() => {
    const timer = setTimeout(() => dismiss(item.id), item.duration);
    return () => clearTimeout(timer);
  }, [item.id, item.duration, dismiss]);

  const swipe = Gesture.Pan()
    .onUpdate((e) => { y.value = Math.min(0, e.translationY); })
    .onEnd((e) => {
      if (e.translationY < -24 || e.velocityY < -600) { y.value = withTiming(-120, { duration: 150 }); scheduleOnRN(dismiss, item.id); }
      else y.value = withSpring(0, springs.snappy);
    });
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  const c = t.colors;
  const accent = { success: c.success, error: c.error, info: c.info, warning: c.warning }[item.type];
  const fg = { success: c.successText, error: c.errorText, info: c.infoText, warning: c.warningText }[item.type];

  return (
    <GestureDetector gesture={swipe}>
      <Animated.View entering={SlideInUp.springify().damping(16)} exiting={FadeOut.duration(180)}>
       <Animated.View style={style}>
        <Pressable
          onPress={() => { dismiss(item.id); item.onPress?.(); }}
          accessibilityRole="alert"
          accessibilityLiveRegion="assertive"
          accessibilityLabel={`${item.title}${item.message ? `. ${item.message}` : ""}`}
          style={{ flexDirection: "row", gap: t.spacing.md, alignItems: "center", padding: t.spacing.lg, borderRadius: t.radius.lg, backgroundColor: c.surfaceElevated, borderWidth: 1, borderColor: c.border, borderLeftWidth: 4, borderLeftColor: accent, ...t.shadows.strong }}
        >
          <Icon name={ICONS[item.type]} size={24} color={fg} />
          <View style={{ flex: 1 }}>
            <Text variant="titleMedium" numberOfLines={2}>{item.title}</Text>
            {item.message && <Text variant="bodyMedium" color="textSecondary" numberOfLines={3}>{item.message}</Text>}
          </View>
        </Pressable>
       </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

/** Mount once near the root, inside ThemeProvider + SafeAreaProvider + GestureHandlerRootView. */
export function ToastHost() {
  const items = useToastStore((s) => s.items);
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", top: insets.top + 8, left: 16, right: 16, gap: 8, zIndex: 1000 }}>
      {items.map((i) => <ToastView key={i.id} item={i} />)}
    </View>
  );
}
