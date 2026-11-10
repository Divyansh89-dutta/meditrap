import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Linking, Platform, View } from "react-native";
import WebView, { type WebViewMessageEvent } from "react-native-webview";
import { errorMessage } from "@api/errors";
import { useVerifyPayment } from "@api/hooks/usePayment";
import { buildCheckoutHtml, EXTERNAL_APP_SCHEMES, parseCheckoutMessage } from "@features/payment/razorpayHtml";
import { useAuthStore } from "@store/authStore";
import { useTheme } from "@theme";
import { Button, EmptyState, Header, Text, toast } from "@ui";

type Phase = "checkout" | "verifying" | "failed";

export default function Payment() {
  const t = useTheme();
  const router = useRouter();
  const p = useLocalSearchParams<{ orderId: string; amount: string; currency: string; keyId: string; planKey: string; planLabel: string }>();
  const user = useAuthStore((s) => s.user);
  const verify = useVerifyPayment();
  const [phase, setPhase] = useState<Phase>("checkout");
  const [failure, setFailure] = useState<string>("");
  const [attempt, setAttempt] = useState(0);

  const html = useMemo(
    () => buildCheckoutHtml({
      keyId: p.keyId!, orderId: p.orderId!, amount: Number(p.amount), currency: p.currency ?? "INR",
      name: "Meditrap", description: `${p.planLabel ?? "Subscription"} plan`,
      prefill: { name: user?.fullName ?? user?.ownerName ?? user?.name, email: user?.email },
      themeColor: t.colors.primaryDark,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- rebuilt only for a new attempt/order
    [p.orderId, attempt],
  );

  const leave = () => (router.canGoBack() ? router.back() : router.replace("/subscription-plans"));

  const onMessage = (e: WebViewMessageEvent) => {
    const m = parseCheckoutMessage(e.nativeEvent.data, p.orderId!);
    if (!m) return;
    if (m.type === "dismiss") return leave();
    if (m.type === "failed") { setFailure(m.description); return setPhase("failed"); }
    setPhase("verifying");
    verify.mutate(m, {
      onSuccess: () => {
        toast.success("Payment received");
        // The gate now says where to go: awaiting admin verification, or straight in for a renewal.
        if (useAuthStore.getState().gate === "verification") router.replace({ pathname: "/payment-pending", params: { celebrate: "1" } });
        else router.replace("/");
      },
      onError: (err) => { setFailure(errorMessage(err, "We couldn't confirm your payment yet.")); setPhase("failed"); },
    });
  };

  if (Platform.OS === "web")
    return (
      <View style={{ flex: 1, backgroundColor: t.colors.background }}>
        <Header title="Payment" onBack={leave} />
        <EmptyState title="Pay in the mobile app" message="Razorpay checkout runs inside the iOS and Android apps." fallbackIcon="phone-portrait-outline" />
      </View>
    );

  if (phase === "verifying")
    return (
      <View style={{ flex: 1, backgroundColor: t.colors.background, justifyContent: "center" }}>
        <EmptyState animation="processing" title="Confirming your payment" message="Please keep this screen open." />
      </View>
    );

  if (phase === "failed")
    return (
      <View style={{ flex: 1, backgroundColor: t.colors.background }}>
        <Header title="Payment" onBack={leave} />
        <EmptyState title="Payment didn't go through" message={failure || "You have not been charged, or any charge will be refunded by your bank."} fallbackIcon="alert-circle-outline" />
        <View style={{ padding: t.spacing.lg, gap: t.spacing.sm }}>
          <Button label="Try again" onPress={() => { setPhase("checkout"); setAttempt((a) => a + 1); }} />
          <Text variant="bodySmall" color="textSecondary" align="center">If money left your account, it is matched to your order automatically within a few minutes.</Text>
        </View>
      </View>
    );

  return (
    <View style={{ flex: 1, backgroundColor: t.colors.background }}>
      <Header title="Secure payment" subtitle={`${p.planLabel ?? ""} plan`} onBack={leave} />
      <WebView
        key={attempt}
        source={{ html, baseUrl: "https://checkout.razorpay.com" }}
        style={{ flex: 1, backgroundColor: "transparent" }}
        originWhitelist={["https://*", "about:*"]}
        javaScriptEnabled
        domStorageEnabled
        setSupportMultipleWindows={false}
        onMessage={onMessage}
        onShouldStartLoadWithRequest={(req) => {
          if (/^(https:|about:|data:)/i.test(req.url)) return true;
          if (EXTERNAL_APP_SCHEMES.test(req.url)) { void Linking.openURL(req.url).catch(() => toast.error("Couldn't open that app")); }
          return false; // plain http and unknown schemes never load
        }}
        accessibilityLabel="Razorpay secure checkout"
      />
    </View>
  );
}
