import { Redirect, Stack, useSegments } from "expo-router";
import { useEffect } from "react";
import { View } from "react-native";
import { useBillingIdentity } from "@features/billing/useBillingIdentity";
import { usePushNotifications } from "@features/notifications/usePushNotifications";
import { PaymentRequiredGate } from "@features/payment/PaymentRequiredGate";
import { useMe } from "@api/hooks/useUser";
import { useAuthStore } from "@store/authStore";
import { analytics, AnalyticsEvents } from "@utils/analytics";
import { useTheme } from "@theme";

/**
 * Signed-in shell. Two jobs:
 *  1. Show only the signed-in role's tab group (the others are unreachable, not just hidden).
 *  2. Enforce the payment/verification gate: when the trial or subscription ends, a blurred full-screen overlay
 *     (PaymentRequiredGate) sits over the app; while awaiting admin verification the user is held on that screen.
 *     The API enforces the same rules; this is the UX.
 */
export default function AppLayout() {
  const t = useTheme();
  const role = useAuthStore((s) => s.role);
  const gate = useAuthStore((s) => s.gate);
  const segments = useSegments() as string[];
  useMe(); // keeps account state (and so the gate) fresh
  usePushNotifications();
  useEffect(() => { if (role) analytics.track(AnalyticsEvents.VIEW_DASHBOARD, { role }); }, [role]); // once per sign-in
  useBillingIdentity();

  const leaf = segments[segments.length - 1];
  if (gate === "verification" && leaf !== "payment-pending") return <Redirect href="/payment-pending" />;
  if (gate === "none" && leaf === "payment-pending") return <Redirect href="/" />;

  const showGate = gate === "payment" && leaf !== "subscription-plans" && leaf !== "payment";

  return (
    <View style={{ flex: 1 }}>
    <Stack screenOptions={{ headerShown: false, animation: "slide_from_right", contentStyle: { backgroundColor: t.colors.background } }}>
      <Stack.Protected guard={role === "medical_owner"}><Stack.Screen name="medical" /></Stack.Protected>
      <Stack.Protected guard={role === "stockist"}><Stack.Screen name="stockist" /></Stack.Protected>
      <Stack.Protected guard={role === "purchaser"}><Stack.Screen name="purchaser" /></Stack.Protected>
      <Stack.Protected guard={role === "staff"}><Stack.Screen name="staff" /></Stack.Protected>
      <Stack.Protected guard={role === "admin"}><Stack.Screen name="admin" /></Stack.Protected>
      <Stack.Screen name="subscription-plans" />
      <Stack.Screen name="payment" options={{ gestureEnabled: false }} />
      <Stack.Screen name="payment-pending" options={{ gestureEnabled: false }} />
    </Stack>
    <PaymentRequiredGate visible={showGate} />
    </View>
  );
}
