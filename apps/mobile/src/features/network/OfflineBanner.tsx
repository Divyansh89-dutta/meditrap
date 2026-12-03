import { useNetInfo } from "@react-native-community/netinfo";
import { useEffect, useRef, useState } from "react";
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
  const wasOffline = useRef(false);
  const [backOnline, setBackOnline] = useState(false);

  // Coming back after being offline: flash "Back online" for two seconds, then slide away.
  useEffect(() => {
    if (offline) { wasOffline.current = true; setBackOnline(false); return; }
    if (!wasOffline.current) return;
    wasOffline.current = false;
    setBackOnline(true);
    const timer = setTimeout(() => setBackOnline(false), 2000);
    return () => clearTimeout(timer);
  }, [offline]);

  if (!offline && !backOnline) return null;
  const ok = !offline;
  return (
    <Animated.View
      key={ok ? "online" : "offline"}
      entering={FadeInUp.springify().damping(18)}
      exiting={FadeOutUp}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={{ position: "absolute", top: 0, left: 0, right: 0, zIndex: 999, paddingTop: insets.top + 6, paddingBottom: 8, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: ok ? t.colors.success : t.colors.warningFill }}
    >
      <Icon name={ok ? "cloud-done-outline" : "cloud-offline-outline"} size={16} color={ok ? "#fff" : t.colors.onWarning} />
      <Text variant="labelLarge" style={{ color: ok ? "#fff" : t.colors.onWarning }}>{ok ? "Back online" : "You are offline. Changes will sync when you reconnect."}</Text>
    </Animated.View>
  );
}
