import { LinearGradient } from "expo-linear-gradient";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { Pressable, ScrollView, View } from "react-native";
import Animated, { Easing, FadeInDown, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from "react-native-reanimated";
import { useEffect } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PUBLIC_ROLES, ROLE_META } from "@features/auth/roles";
import { useTheme } from "@theme";
import { Card, Icon, Text } from "@ui";

/** Welcome: animated logo, tagline, and one card per role. */
export default function Welcome() {
  const t = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const float = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    float.value = withRepeat(withSequence(withTiming(1, { duration: 2200, easing: Easing.inOut(Easing.sin) }), withTiming(0, { duration: 2200, easing: Easing.inOut(Easing.sin) })), -1);
  }, [reduced, float]);
  const logo = useAnimatedStyle(() => ({ transform: [{ translateY: -8 * float.value }, { scale: 1 + 0.02 * float.value }] }));
  const shadow = useAnimatedStyle(() => ({ opacity: 0.35 - 0.15 * float.value, transform: [{ scaleX: 1 - 0.12 * float.value }] }));

  return (
    <ScrollView style={{ flex: 1, backgroundColor: t.colors.background }} contentContainerStyle={{ paddingBottom: insets.bottom + t.spacing.xxl }} showsVerticalScrollIndicator={false}>
      <LinearGradient colors={t.colors.gradientHero} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ paddingTop: insets.top + t.spacing.xxxl, paddingBottom: t.spacing.xxxl, alignItems: "center", borderBottomLeftRadius: 40, borderBottomRightRadius: 40, overflow: "hidden" }}>
        <View pointerEvents="none" style={{ position: "absolute", top: -60, right: -50, width: 220, height: 220, borderRadius: 110, backgroundColor: "rgba(255,255,255,0.07)" }} />
        <View pointerEvents="none" style={{ position: "absolute", bottom: -70, left: -40, width: 200, height: 200, borderRadius: 100, backgroundColor: "rgba(255,255,255,0.05)" }} />
        <Animated.View style={logo}>
          <Image source={require("../../assets/splash-icon.png")} style={{ width: 104, height: 104 }} accessibilityLabel="Meditrap logo" />
        </Animated.View>
        <Animated.View style={[{ width: 70, height: 8, borderRadius: 4, backgroundColor: "#000", marginTop: 10 }, shadow]} />
        <Animated.View entering={FadeInDown.delay(150).springify()} style={{ alignItems: "center", gap: 6, marginTop: t.spacing.xl, paddingHorizontal: t.spacing.xl }}>
          <Text variant="displayLarge" style={{ color: "#fff" }} accessibilityRole="header">Meditrap</Text>
          <Text variant="titleMedium" align="center" style={{ color: "rgba(255,255,255,0.9)" }}>Connecting Pharmacies to Suppliers</Text>
        </Animated.View>
      </LinearGradient>

      <View style={{ padding: t.spacing.lg, gap: t.spacing.md, marginTop: t.spacing.sm }}>
        <Animated.View entering={FadeInDown.delay(300)}>
          <Text variant="headlineMedium">I am a…</Text>
          <Text variant="bodyMedium" color="textSecondary">Choose how you use Meditrap to sign in or register.</Text>
        </Animated.View>
        {PUBLIC_ROLES.map((r, i) => {
          const m = ROLE_META[r];
          return (
            <Card key={r} index={i + 3} onPress={() => router.push({ pathname: "/login", params: { role: r } })} accessibilityLabel={`${m.label}. ${m.tagline}`}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: t.spacing.lg }}>
                <LinearGradient colors={t.colors.gradientPrimary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: 52, height: 52, borderRadius: t.radius.lg, alignItems: "center", justifyContent: "center" }}>
                  <Icon name={m.icon} size={26} color="onPrimary" />
                </LinearGradient>
                <View style={{ flex: 1 }}>
                  <Text variant="titleLarge">{m.label}</Text>
                  <Text variant="bodyMedium" color="textSecondary">{m.tagline}</Text>
                </View>
                <Icon name="chevron-forward" size={20} color="textSecondary" />
              </View>
            </Card>
          );
        })}
        <Animated.View entering={FadeInDown.delay(withDelayMs(8))} style={{ alignItems: "center", gap: t.spacing.sm, marginTop: t.spacing.md }}>
          <Pressable accessibilityRole="link" accessibilityLabel="Administrator sign in" hitSlop={12} onPress={() => router.push({ pathname: "/login", params: { role: "admin" } })}>
            <Text variant="labelLarge" color="textSecondary">Administrator sign in</Text>
          </Pressable>
          {__DEV__ && (
            <Pressable accessibilityRole="link" hitSlop={12} onPress={() => router.push("/gallery")}>
              <Text variant="bodySmall" color="textSecondary">Dev: component gallery</Text>
            </Pressable>
          )}
        </Animated.View>
      </View>
    </ScrollView>
  );
}

const withDelayMs = (n: number) => 300 + n * 50;
