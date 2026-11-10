import { useTheme } from "@theme";
import { Button, EmptyState } from "@ui";
import { View } from "react-native";
import { AuthLayout } from "./AuthLayout";

/** Shown after a signup that doesn't sign you in (stockists, staff) with a Lottie checkmark. */
export function SuccessPanel({ title, message, onDone }: { title: string; message: string; onDone: () => void }) {
  const t = useTheme();
  return (
    <AuthLayout title="All set" footer={<Button label="Back to sign in" onPress={onDone} />}>
      <View style={{ paddingTop: t.spacing.xl }}>
        <EmptyState animation="success" fallbackIcon="checkmark-circle" title={title} message={message} />
      </View>
    </AuthLayout>
  );
}
