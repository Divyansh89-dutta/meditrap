import { Linking, Pressable, Switch, View } from "react-native";
import { env } from "@config/env";
import { useTheme } from "@theme";
import { Text } from "@ui";

interface Props { value: boolean; onChange: (v: boolean) => void; error?: string | null }

/** Required terms/privacy acknowledgement. Links appear when EXPO_PUBLIC_LEGAL_URL is configured. */
export function ConsentRow({ value, onChange, error }: Props) {
  const t = useTheme();
  const open = (path: string) => env.legalUrl && Linking.openURL(`${env.legalUrl}/${path}`);
  return (
    <View style={{ gap: 6 }}>
      <Pressable accessibilityRole="switch" accessibilityState={{ checked: value }} onPress={() => onChange(!value)} style={{ flexDirection: "row", alignItems: "center", gap: t.spacing.md }}>
        <Switch value={value} onValueChange={onChange} trackColor={{ true: t.colors.primary, false: t.colors.borderStrong }} thumbColor="#fff" accessibilityLabel="Accept terms and privacy policy" />
        <Text variant="bodyMedium" style={{ flex: 1 }}>
          I agree to the{" "}
          <Text variant="bodyMedium" color={env.legalUrl ? "primaryText" : "text"} onPress={() => open("terms-of-service.html")}>Terms of Service</Text>
          {" "}and{" "}
          <Text variant="bodyMedium" color={env.legalUrl ? "primaryText" : "text"} onPress={() => open("privacy-policy.html")}>Privacy Policy</Text>.
        </Text>
      </Pressable>
      {error && <Text variant="bodySmall" color="errorText" accessibilityLiveRegion="polite">{error}</Text>}
    </View>
  );
}
