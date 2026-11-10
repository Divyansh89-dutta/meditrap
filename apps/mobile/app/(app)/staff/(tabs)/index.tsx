import { View } from "react-native";
import { useAuthStore } from "@store/authStore";
import { displayName } from "@api/types";
import { AnnouncementsCarousel } from "@features/common/AnnouncementsCarousel";
import { TabScreen } from "@features/navigation/TabScreen";
import { useTheme } from "@theme";
import { Badge, Card, Icon, Text } from "@ui";

export default function StaffDashboard() {
  const t = useTheme();
  const user = useAuthStore((s) => s.user);
  const name = displayName(user);
  return (
    <TabScreen title={`Hello, ${name.split(" ")[0]}`} subtitle="Your workplace">
      <Card variant="glass">
        <View style={{ flexDirection: "row", alignItems: "center", gap: t.spacing.lg }}>
          <View style={{ width: 52, height: 52, borderRadius: t.radius.lg, backgroundColor: t.colors.glass, alignItems: "center", justifyContent: "center" }}><Icon name={user?.workForType === "stockist" ? "cube" : "medkit"} size={26} color="primaryText" /></View>
          <View style={{ flex: 1, gap: 4 }}>
            <Text variant="labelSmall" color="primaryText">Works at</Text>
            <Text variant="titleLarge" numberOfLines={2}>{user?.workForName ?? "Your organisation"}</Text>
            <Badge label={user?.workForType === "stockist" ? "Stockist" : "Pharmacy"} tone="primary" />
          </View>
        </View>
      </Card>
      {user?.currentWorkingPlace && <Card variant="outline"><Text variant="labelSmall" color="textSecondary">Current location</Text><Text variant="bodyLarge">{user.currentWorkingPlace}</Text></Card>}
      <Card variant="outline"><Text variant="bodyMedium" color="textSecondary">Your organisation manages orders and requests. Contact them for access to specific tasks.</Text></Card>
      <AnnouncementsCarousel />
    </TabScreen>
  );
}
