import { View } from "react-native";
import { useTheme } from "@theme";
import { Button } from "./Button";
import { Modal } from "./Modal";

interface Props {
  visible: boolean;
  title: string;
  message?: string;
  confirmLabel?: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmModal({ visible, title, message, confirmLabel = "Confirm", danger, loading, onConfirm, onClose }: Props) {
  const t = useTheme();
  return (
    <Modal visible={visible} onClose={onClose} title={title} message={message}>
      <View style={{ gap: t.spacing.sm, marginTop: t.spacing.sm }}>
        <Button label={confirmLabel} variant={danger ? "danger" : "primary"} loading={loading} onPress={onConfirm} />
        <Button label="Cancel" variant="ghost" onPress={onClose} />
      </View>
    </Modal>
  );
}
