import { BlurView } from "expo-blur";
import { KeyboardAvoidingView, Modal as RNModal, Platform, Pressable, StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeOut, ZoomIn, ZoomOut } from "react-native-reanimated";
import type { ReactNode } from "react";
import { useTheme } from "@theme";
import { Text } from "./Text";

export interface ModalProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  message?: string;
  children?: ReactNode;
  /** Tap on the backdrop closes it. Default true; set false for forced decisions. */
  dismissible?: boolean;
}

/** Centered dialog: blurred backdrop, spring scale-in. */
export function Modal({ visible, onClose, title, message, children, dismissible = true }: ModalProps) {
  const t = useTheme();
  return (
    <RNModal visible={visible} transparent animationType="none" statusBarTranslucent onRequestClose={dismissible ? onClose : undefined}>
      <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(150)} style={StyleSheet.absoluteFill}>
        {Platform.OS === "web" ? (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: t.colors.overlay }]} />
        ) : (
          <BlurView intensity={35} tint={t.isDark ? "dark" : "light"} experimentalBlurMethod="dimezisBlurView" style={StyleSheet.absoluteFill} />
        )}
        <Pressable accessibilityRole="button" accessibilityLabel="Close dialog" accessibilityElementsHidden={!dismissible} disabled={!dismissible} onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: Platform.OS === "web" ? "transparent" : t.colors.overlay }]} />
      </Animated.View>
      <KeyboardAvoidingView pointerEvents="box-none" behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1, justifyContent: "center", padding: t.spacing.xl }} accessibilityViewIsModal>
        <Animated.View
          entering={ZoomIn.springify().damping(16)}
          exiting={ZoomOut.duration(140)}
          style={{ backgroundColor: t.colors.surfaceElevated, borderRadius: t.radius.xl, padding: t.spacing.xl, gap: t.spacing.md, borderWidth: 1, borderColor: t.colors.border, ...t.shadows.strong }}
        >
          {title && <Text variant="headlineMedium" accessibilityRole="header">{title}</Text>}
          {message && <Text variant="bodyLarge" color="textSecondary">{message}</Text>}
          {children}
        </Animated.View>
      </KeyboardAvoidingView>
    </RNModal>
  );
}
