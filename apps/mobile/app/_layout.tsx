import {
  Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, useFonts,
} from "@expo-google-fonts/inter";
import * as Sentry from "@sentry/react-native";
import { QueryClientProvider } from "@tanstack/react-query";
import { Stack, type ErrorBoundaryProps } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect, useRef } from "react";
import { AppState, Pressable, Text, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { queryClient } from "@api/queryClient";
import { bootstrapSession } from "@features/auth/bootstrap";
import { UpdateGate } from "@features/common/UpdateGate";
import { OfflineBanner } from "@features/network/OfflineBanner";
import { useAuthStore } from "@store/authStore";
import { ThemeProvider, useTheme } from "@theme";
import { ToastHost } from "@ui";
import { analytics, AnalyticsEvents } from "@utils/analytics";
import "@utils/sentry"; // initialises Sentry (no-op without a DSN)

SplashScreen.preventAutoHideAsync().catch(() => undefined);

/** Signed-in users only ever see (app); signed-out users only ever see (auth). Flipping `status` swaps them. */
function RootStack() {
  const t = useTheme();
  const status = useAuthStore((s) => s.status);
  return (
    <Stack screenOptions={{ headerShown: false, animation: "fade", contentStyle: { backgroundColor: t.colors.background } }}>
      <Stack.Protected guard={status === "authenticated"}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>
      <Stack.Protected guard={status === "anonymous"}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      <Stack.Screen name="gallery" />
    </Stack>
  );
}

/**
 * expo-router renders this instead of the route tree when a screen throws while rendering, so one bad screen shows a
 * recovery card instead of closing the app. It replaces the whole layout, so no theme/providers are available here:
 * plain React Native only.
 */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => { Sentry.captureException(error); }, [error]);
  return (
    <View accessibilityRole="alert" style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 32, backgroundColor: "#F8FFFE" }}>
      <Text style={{ fontSize: 20, fontWeight: "700", color: "#0B1120", textAlign: "center" }}>Something went wrong</Text>
      <Text style={{ fontSize: 15, color: "#475569", textAlign: "center", marginTop: 8 }}>The screen hit an unexpected problem. Your data is safe.</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Try again" onPress={retry} style={{ marginTop: 24, backgroundColor: "#0D9488", borderRadius: 12, paddingVertical: 14, paddingHorizontal: 28 }}>
        <Text style={{ color: "#FFFFFF", fontSize: 16, fontWeight: "600" }}>Try again</Text>
      </Pressable>
    </View>
  );
}

function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold });
  const status = useAuthStore((s) => s.status);
  const user = useAuthStore((s) => s.user);
  const role = useAuthStore((s) => s.role);
  const access = useAuthStore((s) => s.access);
  const wasAuthed = useRef(false);

  // Analytics: init once, app open/background. All calls are no-ops without a Mixpanel token.
  useEffect(() => {
    void analytics.init().then(() => analytics.track(AnalyticsEvents.APP_OPEN));
    const sub = AppState.addEventListener("change", (s) => { if (s === "background") analytics.track(AnalyticsEvents.APP_BACKGROUND); });
    return () => sub.remove();
  }, []);
  // Identify by internal id only; properties are non-identifying (no email/phone/name).
  useEffect(() => {
    if (!user?._id) { if (wasAuthed.current && status === "anonymous") analytics.reset(); wasAuthed.current = false; return; }
    wasAuthed.current = true;
    analytics.identify(user._id);
    analytics.setUserProperties({
      role: role ?? undefined,
      plan: access?.subscriptionPlan ?? (access?.trial?.active ? "trial" : "none"),
      accountAgeDays: user.createdAt ? Math.floor((Date.now() - new Date(user.createdAt).getTime()) / 86_400_000) : undefined,
    });
  }, [user?._id, user?.createdAt, role, access, status]);

  useEffect(() => { Sentry.setUser(user ? { id: user._id, email: user.email, role: role ?? undefined } : null); }, [user, role]);
  useEffect(() => { void bootstrapSession(); }, []);

  const ready = (fontsLoaded || !!fontError) && status !== "hydrating"; // a font failure must not brick the app
  useEffect(() => { if (ready) SplashScreen.hideAsync().catch(() => undefined); }, [ready]);
  if (!ready) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <ThemeProvider>
            <RootStack />
            <UpdateGate />
            <OfflineBanner />
            <ToastHost />
          </ThemeProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

export default Sentry.wrap(RootLayout);
