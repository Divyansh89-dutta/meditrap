import { Redirect, Stack, useSegments } from "expo-router";
import { useMe } from "@api/hooks/useUser";
import { useAuthStore } from "@store/authStore";
import { useTheme } from "@theme";

/**
 * Signed-in shell. Two jobs:
 *  1. Show only the signed-in role's tab group (the others are unreachable, not just hidden).
 *  2. Enforce the payment/verification gate: a pharmacy or purchaser whose trial ended (or who is awaiting
 *     admin verification) is held on the matching screen. The API enforces the same rules; this is the UX.
 */
export default function AppLayout() {
  const t = useTheme();
  const role = useAuthStore((s) => s.role);
  const gate = useAuthStore((s) => s.gate);
  const segments = useSegments() as string[];
  useMe(); // keeps account state (and so the gate) fresh

  const leaf = segments[segments.length - 1];
  if (gate === "payment" && leaf !== "subscription-plans" && leaf !== "payment") return <Redirect href="/subscription-plans" />;
  if (gate === "verification" && leaf !== "payment-pending") return <Redirect href="/payment-pending" />;
  if (gate === "none" && leaf === "payment-pending") return <Redirect href="/" />;

  return (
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
  );
}
