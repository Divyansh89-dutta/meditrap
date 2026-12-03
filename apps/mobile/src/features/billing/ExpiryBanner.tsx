import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { useAuthStore } from "@store/authStore";
import { useTheme } from "@theme";
import { Button, Icon, Text, type IconName } from "@ui";
import { subscriptionNotice } from "./subscriptionNotice";

/** Dismissed for this app session only (module state, so it also survives tab switches); it comes back on the next launch. */
let dismissed = false;

const ICON: Record<"info" | "warning" | "error", IconName> = { info: "checkmark-circle-outline", warning: "time-outline", error: "alert-circle-outline" };

/**
 * Home-screen reminder that sits on top of the push notifications from the daily reminder job: a free trial in its last
 * 14 days, a plan in its last 7 days (info only if the store renews it), or an expired plan. Nothing otherwise.
 */
export function ExpiryBanner() {
  const t = useTheme();
  const router = useRouter();
  const notice = subscriptionNotice(useAuthStore((s) => s.access));
  const [hidden, setHidden] = useState(dismissed);
  if (!notice || hidden) return null;

  const c = t.colors;
  const tone = { info: [c.info, c.infoBg, c.infoText], warning: [c.warning, c.warningBg, c.warningText], error: [c.error, c.errorBg, c.errorText] }[notice.severity];
  return (
    <Animated.View
      entering={FadeIn.duration(300)}
      exiting={FadeOut.duration(200)}
      accessibilityRole="alert"
      accessibilityLabel={notice.message}
      style={{ flexDirection: "row", borderRadius: t.radius.lg, overflow: "hidden", backgroundColor: tone[1], borderWidth: 1, borderColor: tone[0] }}
    >
      <View style={{ width: 4, backgroundColor: tone[0] }} />
      <View style={{ flex: 1, padding: t.spacing.md, gap: t.spacing.sm }}>
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: t.spacing.sm }}>
          <Icon name={ICON[notice.severity]} size={22} color={tone[2]} />
          <Text variant="bodyMedium" style={{ flex: 1, color: tone[2] }}>{notice.message}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Dismiss" hitSlop={12} onPress={() => { dismissed = true; setHidden(true); }}>
            <Icon name="close" size={20} color={tone[2]} />
          </Pressable>
        </View>
        {notice.action && <Button label={notice.action} size="sm" onPress={() => router.push("/subscription-plans")} />}
      </View>
    </Animated.View>
  );
}
