import { versionLabel } from "@utils/version";
import { useRouter } from "expo-router";
import { useState, type ReactNode } from "react";
import { Linking, RefreshControl, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Animated, { Extrapolation, interpolate, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { errorMessage } from "@api/errors";
import { useLogout } from "@api/hooks/useAuth";
import { useDeleteAccount, useMe } from "@api/hooks/useUser";
import { displayName } from "@api/types";
import { ROLE_META } from "@features/auth/roles";
import { AccountStatusCard } from "@features/home/AccountStatusCard";
import { MANAGE_SUBSCRIPTION_URL } from "@features/billing/products";
import { useAuthStore } from "@store/authStore";
import { useThemeStore, type ThemePreference } from "@store/themeStore";
import { useTheme } from "@theme";
import { Avatar, Badge, Button, Chip, Input, Modal, TAB_BAR_CLEARANCE, Text, toast } from "@ui";

const THEMES: { key: ThemePreference; label: string }[] = [{ key: "system", label: "System" }, { key: "light", label: "Light" }, { key: "dark", label: "Dark" }];

export default function ProfileScreen({ extras }: { extras?: ReactNode }) {
  const t = useTheme();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const role = useAuthStore((s) => s.role);
  const { preference, setPreference } = useThemeStore();
  const me = useMe();
  const logout = useLogout();
  const del = useDeleteAccount();
  const [confirmOut, setConfirmOut] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pw, setPw] = useState("");
  const [pwError, setPwError] = useState<string | null>(null);
  const subscriber = role === "medical_owner" || role === "purchaser";
  const access = useAuthStore((s) => s.access);
  const insets = useSafeAreaInsets();
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => { scrollY.value = e.contentOffset.y; });
  const HERO = 230;
  // Parallax: the hero scrolls at half speed, stretches when over-scrolled, and the avatar shrinks away; a compact title fades in.
  const heroStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: interpolate(scrollY.value, [-HERO, 0, HERO], [-HERO / 2, 0, HERO * 0.5], Extrapolation.CLAMP) },
      { scale: interpolate(scrollY.value, [-HERO, 0], [1.6, 1], Extrapolation.CLAMP) },
    ],
  }));
  const identity = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [0, 110], [1, 0], Extrapolation.CLAMP),
    transform: [{ scale: interpolate(scrollY.value, [0, 110], [1, 0.8], Extrapolation.CLAMP) }, { translateY: interpolate(scrollY.value, [0, 110], [0, -18], Extrapolation.CLAMP) }],
  }));
  const compact = useAnimatedStyle(() => ({ opacity: interpolate(scrollY.value, [110, 160], [0, 1], Extrapolation.CLAMP) }));
  const name = displayName(user);

  const deleteAccount = () => {
    if (!pw) return setPwError("Enter your password to confirm");
    del.mutate(pw, {
      onSuccess: () => toast.success("Account deleted", { message: "Your data has been removed." }),
      onError: (e) => setPwError(errorMessage(e)),
    });
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.colors.background }}>
      <Animated.View pointerEvents="none" style={[{ position: "absolute", top: 0, left: 0, right: 0, height: HERO + insets.top }, heroStyle]}>
        <LinearGradient colors={t.colors.gradientHero} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1 }} />
      </Animated.View>

      <Animated.View pointerEvents="none" style={[{ position: "absolute", top: 0, left: 0, right: 0, zIndex: 3, paddingTop: insets.top + 12, paddingBottom: 12, alignItems: "center", backgroundColor: t.colors.primaryDark }, compact]}>
        <Text variant="titleMedium" style={{ color: "#fff" }} numberOfLines={1}>{name}</Text>
      </Animated.View>

      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={false} onRefresh={() => void me.refetch()} tintColor="#fff" progressViewOffset={insets.top} />}
        contentContainerStyle={{ paddingTop: insets.top + 24, paddingBottom: TAB_BAR_CLEARANCE + t.spacing.xl }}
      >
        <Animated.View style={[{ height: HERO - 24, alignItems: "center", justifyContent: "center", gap: 8 }, identity]} accessible accessibilityLabel={`${name}, ${role ? ROLE_META[role].label : ""}`}>
          <Avatar name={name} size={84} />
          <Text variant="headlineMedium" style={{ color: "#fff" }} numberOfLines={1}>{name}</Text>
          {user?.email && <Text variant="bodyMedium" style={{ color: "rgba(255,255,255,0.85)" }} numberOfLines={1}>{user.email}</Text>}
          {role && <View style={{ alignSelf: "center" }}><Badge label={ROLE_META[role].label} tone="primary" /></View>}
        </Animated.View>

        <View style={{ backgroundColor: t.colors.background, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: t.spacing.lg, gap: t.spacing.lg, minHeight: 500, marginTop: -8 }}>
      {extras}

      {subscriber && (
        <>
          <AccountStatusCard />
          <Button
            label={access?.billingProvider && access.billingProvider !== "razorpay" ? `Manage in ${access.billingProvider === "app_store" ? "the App Store" : "Google Play"}` : "Manage subscription"}
            variant="outline"
            leftIcon="card-outline"
            onPress={() => (access?.billingProvider === "app_store" || access?.billingProvider === "play_store" ? void Linking.openURL(MANAGE_SUBSCRIPTION_URL[access.billingProvider]) : router.push("/subscription-plans"))}
          />
        </>
      )}

      <View style={{ gap: t.spacing.md }}>
        <Text variant="labelSmall" color="textSecondary">Appearance</Text>
        <View style={{ flexDirection: "row", gap: t.spacing.sm }}>
          {THEMES.map((o) => <Chip key={o.key} label={o.label} selected={preference === o.key} onPress={() => setPreference(o.key)} />)}
        </View>
      </View>

      <View style={{ gap: t.spacing.md, marginTop: t.spacing.md }}>
        <Button label="Sign out" variant="secondary" leftIcon="log-out-outline" onPress={() => setConfirmOut(true)} />
        <Button label="Delete my account" variant="ghost" leftIcon="trash-outline" onPress={() => { setPw(""); setPwError(null); setConfirmDelete(true); }} />
      </View>
      <Text variant="bodySmall" color="textSecondary" align="center" accessibilityLabel={`App version ${versionLabel}`}>{versionLabel}</Text>

      <Modal visible={confirmOut} onClose={() => setConfirmOut(false)} title="Sign out?" message="You'll need to sign in again to use Meditrap.">
        <View style={{ gap: t.spacing.sm, marginTop: t.spacing.sm }}>
          <Button label="Sign out" loading={logout.isPending} onPress={() => logout.mutate()} />
          <Button label="Cancel" variant="ghost" onPress={() => setConfirmOut(false)} />
        </View>
      </Modal>

      <Modal visible={confirmDelete} onClose={() => setConfirmDelete(false)} title="Delete your account?" message={`This permanently removes your profile, documents and sign-in. Payment records are kept for accounting. This cannot be undone.${access?.billingProvider === "app_store" || access?.billingProvider === "play_store" ? ` Deleting your account does not cancel your ${access.billingProvider === "app_store" ? "App Store" : "Google Play"} subscription: cancel it in your store account settings too.` : ""}`}>
        <View style={{ gap: t.spacing.md, marginTop: t.spacing.sm }}>
          <Input label="Confirm with your password" value={pw} onChangeText={(v) => { setPw(v); setPwError(null); }} error={pwError} secureTextEntry />
          <Button label="Delete permanently" variant="danger" loading={del.isPending} onPress={deleteAccount} />
          <Button label="Cancel" variant="ghost" onPress={() => setConfirmDelete(false)} />
        </View>
      </Modal>
        </View>
      </Animated.ScrollView>
    </View>
  );
}
