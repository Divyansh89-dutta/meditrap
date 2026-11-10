import { KeyboardAvoidingView, Modal as RNModal, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { ReactNode } from "react";
import { useTheme } from "@theme";
import { Button } from "./Button";
import { IconButton } from "./IconButton";
import { Text } from "./Text";

interface Props {
  visible: boolean;
  title: string;
  onClose: () => void;
  onSubmit?: () => void;
  submitLabel?: string;
  submitting?: boolean;
  /** Extra buttons next to Save (e.g. Delete). */
  footerExtra?: ReactNode;
  children: ReactNode;
}

/** Full-screen form that survives the keyboard: scrollable body, pinned Save/Cancel. */
export function FormSheet({ visible, title, onClose, onSubmit, submitLabel = "Save", submitting, footerExtra, children }: Props) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <RNModal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: t.colors.background }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View style={{ paddingTop: insets.top + t.spacing.sm, paddingHorizontal: t.spacing.lg, paddingBottom: t.spacing.md, flexDirection: "row", alignItems: "center", gap: t.spacing.sm, borderBottomWidth: 1, borderBottomColor: t.colors.border }}>
          <IconButton icon="close" accessibilityLabel="Close" onPress={onClose} style={{ marginLeft: -t.spacing.sm }} />
          <Text variant="headlineMedium" style={{ flex: 1 }} accessibilityRole="header" numberOfLines={1}>{title}</Text>
        </View>
        <ScrollView contentContainerStyle={{ padding: t.spacing.lg, gap: t.spacing.lg }} keyboardShouldPersistTaps="handled">{children}</ScrollView>
        {onSubmit && (
          <View style={{ padding: t.spacing.lg, paddingBottom: Math.max(insets.bottom, t.spacing.lg), gap: t.spacing.sm, borderTopWidth: 1, borderTopColor: t.colors.border }}>
            <Button label={submitLabel} loading={submitting} onPress={onSubmit} size="lg" />
            {footerExtra}
          </View>
        )}
      </KeyboardAvoidingView>
    </RNModal>
  );
}
