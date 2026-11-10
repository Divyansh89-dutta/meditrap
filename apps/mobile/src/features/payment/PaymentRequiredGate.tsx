import { BlurView } from "expo-blur";
import { Platform, ScrollView, StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeOut, SlideInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLogout } from "@api/hooks/useAuth";
import { useAuthStore } from "@store/authStore";
import { useTheme } from "@theme";
import { SubscriptionDisclosure } from "@features/billing/SubscriptionDisclosure";
import { BEST_PLAN, usePlanPicker } from "@features/billing/usePlanPicker";
import { Button, Icon, PlanCard, Skeleton, Text } from "@ui";

/**
 * Full-screen gate shown when the trial or subscription has ended. The app underneath stays mounted but is
 * blurred and unreachable, so the user keeps their place and comes straight back after paying.
 */
export function PaymentRequiredGate({ visible }: { visible: boolean }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const access = useAuthStore((s) => s.access);
  const logout = useLogout();
  const p = usePlanPicker();
  if (!visible) return null;

  const wasTrial = !!access && !access.subscriptionEndDate;
  return (
    <Animated.View entering={FadeIn.duration(250)} exiting={FadeOut.duration(200)} style={[StyleSheet.absoluteFill, { zIndex: 900 }]} accessibilityViewIsModal>
      {Platform.OS === "web" ? <View style={[StyleSheet.absoluteFill, { backgroundColor: t.isDark ? "rgba(2,6,23,0.9)" : "rgba(248,255,254,0.94)" }]} /> : <BlurView intensity={70} tint={t.isDark ? "dark" : "light"} style={StyleSheet.absoluteFill} />}
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", padding: t.spacing.lg, paddingTop: insets.top + t.spacing.lg, paddingBottom: insets.bottom + t.spacing.lg }}>
        <Animated.View entering={SlideInDown.springify().damping(18)} style={{ gap: t.spacing.lg, backgroundColor: t.colors.surfaceElevated, borderRadius: t.radius.xl, padding: t.spacing.xl, borderWidth: 1, borderColor: t.colors.border, ...t.shadows.strong }}>
          <View style={{ alignItems: "center", gap: t.spacing.sm }}>
            <View style={{ width: 60, height: 60, borderRadius: 30, backgroundColor: t.colors.warningBg, alignItems: "center", justifyContent: "center" }}><Icon name="lock-closed" size={28} color="warningText" /></View>
            <Text variant="headlineMedium" align="center" accessibilityRole="header">{wasTrial ? "Your free trial has ended" : "Your subscription has ended"}</Text>
            <Text variant="bodyMedium" color="textSecondary" align="center">Choose a plan to keep ordering, chatting with stockists and posting urgent requests.</Text>
          </View>
          {p.isPending && <View style={{ gap: 10 }}><Skeleton height={76} radius={16} /><Skeleton height={76} radius={16} /></View>}
          {p.rows.map((r, i) => (
            <PlanCard key={r.key} index={i} label={r.label} price={r.priceLabel} perMonth={r.perMonthLabel ? `${r.perMonthLabel} / month` : undefined} badge={r.key === BEST_PLAN ? "Best value" : undefined} selected={p.selected === r.key} onSelect={() => p.setSelected(r.key)} />
          ))}
          {(p.isError || (!p.isPending && p.mode !== "none" && p.rows.length === 0)) && <Button label="Couldn't load plans. Try again" variant="outline" onPress={p.refetch} />}
          {p.mode === "none" && <Text variant="bodyMedium" color="textSecondary" align="center">Subscribe in the iOS or Android app.</Text>}
          <Button label={p.chosen ? `Subscribe · ${p.chosen.priceLabel}` : "Continue"} size="lg" leftIcon="lock-closed" disabled={!p.chosen} loading={p.paying} onPress={() => void p.pay()} />
          {p.mode === "store" && <Button label="Restore purchases" variant="ghost" size="sm" disabled={p.paying} onPress={() => void p.restorePurchases()} />}
          <SubscriptionDisclosure />
          <Button label="Sign out" variant="ghost" size="sm" onPress={() => logout.mutate()} />
        </Animated.View>
      </ScrollView>
    </Animated.View>
  );
}
