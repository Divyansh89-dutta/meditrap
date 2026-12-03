import * as Notifications from "expo-notifications";
import { useRouter } from "expo-router";
import { useEffect } from "react";
import { Platform } from "react-native";
import { api } from "@api/client";
import { useAuthStore } from "@store/authStore";
import { analytics, AnalyticsEvents } from "@utils/analytics";
import { toast } from "@ui";
import { registerForPush } from "./registerPush";
import { routeForNotification } from "./routeForNotification";

// In the foreground we show our own in-app toast instead of the system banner.
const native = Platform.OS !== "web"; // expo-notifications' listeners and handler don't exist on web
if (native) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: false, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
}

/** Registers this device with the API after sign-in, shows foreground pushes as toasts, and deep-links on tap. Mount once in the signed-in shell. */
export function usePushNotifications() {
  const router = useRouter();
  const role = useAuthStore((s) => s.role);
  const authed = useAuthStore((s) => s.status === "authenticated");

  useEffect(() => {
    if (!authed || !native) return;
    let cancelled = false;
    void registerForPush().then((token) => {
      if (token && !cancelled) void api.post("/user/push-token", { token }).catch(() => undefined);
    });
    return () => { cancelled = true; };
  }, [authed]);

  useEffect(() => {
    if (!authed || !native) return;
    const open = (r: Notifications.NotificationResponse | null) => {
      if (!r) return;
      const type = (r.notification.request.content.data as Record<string, unknown> | undefined)?.type;
      analytics.track(AnalyticsEvents.NOTIFICATION_TAPPED, { screen: typeof type === "string" ? type : "unknown" });
      const href = routeForNotification(role, r.notification.request.content.data as Record<string, unknown> | undefined);
      if (href) router.push(href);
    };
    open(Notifications.getLastNotificationResponse()); // app launched by tapping a notification
    const received = Notifications.addNotificationReceivedListener((n) => {
      analytics.track(AnalyticsEvents.NOTIFICATION_RECEIVED);
      // In the foreground never jump to another screen on our own (disruptive): show a toast that opens it when tapped.
      const href = routeForNotification(role, n.request.content.data as Record<string, unknown> | undefined);
      toast.info(n.request.content.title ?? "Meditrap", { message: n.request.content.body ?? undefined, duration: 5000, onPress: href ? () => router.push(href) : undefined });
    });
    const tapped = Notifications.addNotificationResponseReceivedListener(open);
    return () => { received.remove(); tapped.remove(); };
  }, [authed, role, router]);
}
