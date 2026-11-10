import { Linking, View } from "react-native";
import { env } from "@config/env";
import { useTheme } from "@theme";
import { Text } from "@ui";
import { billingMode } from "./mode";

/** Apple/Google subscription terms shown next to the buy button. Wording follows the stores' required disclosures. */
export function SubscriptionDisclosure() {
  const t = useTheme();
  const open = (path: string) => env.legalUrl && Linking.openURL(`${env.legalUrl}/${path}`);
  if (billingMode !== "store") {
    return <Text variant="bodySmall" color="textSecondary" align="center">After payment, an admin verifies your account (usually within one business day). Renewals extend your remaining time.</Text>;
  }
  return (
    <View style={{ gap: t.spacing.sm }}>
      <Text variant="bodySmall" color="textSecondary" align="center">
        Payment is charged to your App Store or Google Play account at confirmation. Subscriptions renew automatically unless cancelled at least 24 hours before the end of the current period. Manage or cancel any time in your store account settings.
      </Text>
      <Text variant="bodySmall" color="textSecondary" align="center">
        After your first purchase an admin verifies your account (usually within one business day).{env.legalUrl ? " " : ""}
        {env.legalUrl && (<>
          <Text variant="bodySmall" color="primaryText" onPress={() => open("terms-of-service.html")} accessibilityRole="link">Terms of Service</Text>
          {" · "}
          <Text variant="bodySmall" color="primaryText" onPress={() => open("privacy-policy.html")} accessibilityRole="link">Privacy Policy</Text>
        </>)}
      </Text>
    </View>
  );
}
