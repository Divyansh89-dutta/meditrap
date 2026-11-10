import { View } from "react-native";
import { useTheme } from "@theme";
import { haptic } from "@utils/haptics";
import { BottomSheet } from "./BottomSheet";
import { Button } from "./Button";
import type { IconName } from "./Icon";

export interface SheetAction { label: string; icon: IconName; onPress: () => void; destructive?: boolean }

interface Props { visible: boolean; title?: string; actions: SheetAction[]; onClose: () => void }

/** Bottom sheet of actions: what a long-press opens. */
export function ActionSheet({ visible, title, actions, onClose }: Props) {
  const t = useTheme();
  const frac = Math.min(0.7, 0.2 + actions.length * 0.085);
  return (
    <BottomSheet visible={visible} onClose={onClose} title={title} snapPoints={[frac]}>
      <View style={{ gap: t.spacing.sm }}>
        {actions.map((a) => (
          <Button key={a.label} label={a.label} leftIcon={a.icon} variant={a.destructive ? "danger" : "secondary"} onPress={() => { haptic.medium(); onClose(); setTimeout(a.onPress, 250); }} />
        ))}
      </View>
    </BottomSheet>
  );
}
