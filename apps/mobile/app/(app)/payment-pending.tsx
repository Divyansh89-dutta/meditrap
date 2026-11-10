import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { useLogout } from "@api/hooks/useAuth";
import { useMe } from "@api/hooks/useUser";
import { AuthLayout } from "@features/auth/AuthLayout";
import { useAuthStore } from "@store/authStore";
import { useTheme } from "@theme";
import { Button, Card, Celebration, EmptyState, Text } from "@ui";

/** Paid, waiting for an admin to verify the account. Polls until it flips to active, then celebrates. */
export default function PaymentPending() {
  const t = useTheme();
  const router = useRouter();
  const gate = useAuthStore((s) => s.gate);
  const me = useMe({ refetchInterval: 10_000 });
  const logout = useLogout();
  const done = gate === "none";
  const { celebrate } = useLocalSearchParams<{ celebrate?: string }>();
  const [burst, setBurst] = useState(celebrate === "1");
  const [doneBurst, setDoneBurst] = useState(false);
  useEffect(() => { if (done) setDoneBurst(true); }, [done]);

  useEffect(() => {
    if (!done) return;
    const id = setTimeout(() => router.replace("/"), 2500);
    return () => clearTimeout(id);
  }, [done, router]);

  return (
    <>
    <Celebration play={burst} onFinish={() => setBurst(false)} />
    <Celebration play={doneBurst} onFinish={() => setDoneBurst(false)} />
    <AuthLayout
      title={done ? "You're in!" : "Payment received"}
      subtitle={done ? "Your account is verified" : "Awaiting admin verification"}
      footer={
        done ? <Button label="Go to Meditrap" size="lg" onPress={() => router.replace("/")} /> : (
          <>
            <Button label="Check status" variant="secondary" loading={me.isFetching} onPress={() => void me.refetch()} />
            <Button label="Sign out" variant="ghost" size="sm" onPress={() => logout.mutate()} />
          </>
        )
      }
    >
      <View style={{ paddingTop: t.spacing.lg }}>
        {done ? (
          <EmptyState animation="success" fallbackIcon="checkmark-circle" title="Welcome aboard" message="Your subscription is active. Taking you to your home screen…" />
        ) : (
          <>
            <EmptyState animation="loading" fallbackIcon="hourglass-outline" title="We're verifying your account" message="An admin reviews every new account, usually within one business day. We'll move you forward automatically." />
            <Card variant="glass"><Text variant="bodyMedium" color="textSecondary" align="center">You can close the app. Sign in again later and you will land right here until you are verified.</Text></Card>
          </>
        )}
      </View>
    </AuthLayout>
    </>
  );
}
