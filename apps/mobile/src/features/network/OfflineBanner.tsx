import { useNetInfo } from "@react-native-community/netinfo";
import Animated, { FadeInUp, FadeOutUp } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@theme";
import { Icon, Text } from "@ui";

/** Slides in when the device loses connectivity. Reads/writes pause (TanStack Query onlineManager) and resume on reconnect. */
export function OfflineBanner() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const net = useNetInfo();
  const offline = net.isConnected === false || net.isInternetReachable === false;
  if (!offline) return null;
  return (
    <Animated.View
      entering={FadeInUp.springify().damping(18)}
      exiting={FadeOutUp}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={{ position: "absolute", top: 0, left: 0, right: 0, zIndex: 999, paddingTop: insets.top + 6, paddingBottom: 8, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: t.isDark ? t.colors.warning : "#92400E" }}
    >
      <Icon name="cloud-offline-outline" size={16} color={t.isDark ? "#451A03" : "#fff"} />
      <Text variant="labelLarge" style={{ color: t.isDark ? "#451A03" : "#fff" }}>You are offline. Changes will sync when you reconnect.</Text>
    </Animated.View>
  );
}
