import { LinearGradient } from "expo-linear-gradient";
import { View } from "react-native";
import { useTheme } from "@theme";
import { useCountUp } from "@utils/useCountUp";
import { Card } from "../Card";
import { Icon, type IconName } from "../Icon";
import { Text } from "../Text";

export interface StatCardProps {
  label: string;
  value: number;
  icon: IconName;
  prefix?: string;
  suffix?: string;
  /** Format the animated number, e.g. (n) => n.toLocaleString("en-IN"). */
  format?: (n: number) => string;
  index?: number;
  onPress?: () => void;
}

export function StatCard({ label, value, icon, prefix = "", suffix = "", format, index = 0, onPress }: StatCardProps) {
  const t = useTheme();
  const shown = useCountUp(value);
  const text = `${prefix}${format ? format(shown) : shown.toLocaleString("en-IN")}${suffix}`;
  return (
    <Card index={index} onPress={onPress} accessibilityLabel={`${label}: ${prefix}${format ? format(value) : value.toLocaleString("en-IN")}${suffix}`} style={{ flex: 1, minWidth: 140 }}>
      <View style={{ gap: t.spacing.md }}>
        <LinearGradient colors={t.colors.gradientPrimary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: 40, height: 40, borderRadius: t.radius.md, alignItems: "center", justifyContent: "center" }}>
          <Icon name={icon} size={20} color="onPrimary" />
        </LinearGradient>
        <View>
          <Text variant="displayMedium" numberOfLines={1} adjustsFontSizeToFit>{text}</Text>
          <Text variant="bodyMedium" color="textSecondary">{label}</Text>
        </View>
      </View>
    </Card>
  );
}
