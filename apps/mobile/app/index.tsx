import { Link } from "expo-router";
import { View } from "react-native";
import { useTheme } from "@theme";
import { Button, Text } from "@ui";

// Temporary entry point until the auth flow lands (Phase 2B).
export default function Index() {
  const t = useTheme();
  return (
    <View style={{ flex: 1, justifyContent: "center", padding: t.spacing.xl, gap: t.spacing.lg }}>
      <Text variant="displayLarge">Meditrap</Text>
      <Text variant="bodyLarge" color="textSecondary">Design system foundation. Auth and role navigation arrive in Phase 2B.</Text>
      <Link href="/gallery" asChild>
        <Button label="Open component gallery" rightIcon="arrow-forward" />
      </Link>
    </View>
  );
}
