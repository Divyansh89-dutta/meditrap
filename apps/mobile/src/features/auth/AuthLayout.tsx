import { LinearGradient } from "expo-linear-gradient";
import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@theme";
import { IconButton, Text } from "@ui";

interface Props {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  children: ReactNode;
  /** Pinned under the scroll area (e.g. the wizard's Next button). */
  footer?: ReactNode;
}

/** Shared chrome for auth screens: gradient header, keyboard-aware scrolling, optional pinned footer. */
export function AuthLayout({ title, subtitle, onBack, children, footer }: Props) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: t.colors.background }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <LinearGradient colors={t.colors.gradientHero} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ paddingTop: insets.top + t.spacing.sm, paddingBottom: t.spacing.xl, paddingHorizontal: t.spacing.lg, borderBottomLeftRadius: t.radius.xl, borderBottomRightRadius: t.radius.xl }}>
        <View style={{ minHeight: 44, justifyContent: "center" }}>
          {onBack && <IconButton icon="chevron-back" accessibilityLabel="Go back" onPress={onBack} style={{ marginLeft: -t.spacing.sm }} />}
        </View>
        <Text variant="displayMedium" style={{ color: "#fff" }} accessibilityRole="header">{title}</Text>
        {subtitle && <Text variant="bodyLarge" style={{ color: "rgba(255,255,255,0.85)", marginTop: 4 }}>{subtitle}</Text>}
      </LinearGradient>
      <ScrollView contentContainerStyle={{ padding: t.spacing.lg, paddingTop: t.spacing.xl, gap: t.spacing.lg, paddingBottom: t.spacing.xxl }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {children}
      </ScrollView>
      {footer && <View style={{ padding: t.spacing.lg, paddingBottom: Math.max(insets.bottom, t.spacing.lg), borderTopWidth: 1, borderTopColor: t.colors.border, backgroundColor: t.colors.background, gap: t.spacing.sm }}>{footer}</View>}
    </KeyboardAvoidingView>
  );
}
