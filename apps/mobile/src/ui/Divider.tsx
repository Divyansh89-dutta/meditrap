import { View, type ViewStyle } from "react-native";
import { useTheme } from "@theme";
import { Text } from "./Text";

export function Divider({ label, style }: { label?: string; style?: ViewStyle }) {
  const t = useTheme();
  const line = { flex: 1, height: 1, backgroundColor: t.colors.border } as const;
  if (!label) return <View style={[{ height: 1, backgroundColor: t.colors.border, alignSelf: "stretch" }, style]} />;
  return (
    <View style={[{ flexDirection: "row", alignItems: "center", gap: t.spacing.md }, style]} accessibilityRole="none">
      <View style={line} />
      <Text variant="labelSmall" color="textSecondary">{label}</Text>
      <View style={line} />
    </View>
  );
}
