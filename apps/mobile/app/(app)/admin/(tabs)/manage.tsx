import { useRouter, type Href } from "expo-router";
import { View } from "react-native";
import { useTheme } from "@theme";
import { TabScreen } from "@features/navigation/TabScreen";
import { Card, Icon, Text, type IconName } from "@ui";

const ITEMS: { label: string; hint: string; icon: IconName; href: Href }[] = [
  { label: "Verifications", hint: "Paid accounts to activate", icon: "shield-checkmark-outline", href: "/admin/medical-management" },
  { label: "Purchasers", hint: "Approve and manage", icon: "bag-handle-outline", href: "/admin/purchasers" },
  { label: "Staff", hint: "Workplace staff accounts", icon: "people-outline", href: "/admin/staff" },
  { label: "Companies", hint: "Manufacturers catalogue", icon: "business-outline", href: "/admin/companies" },
  { label: "Medicines", hint: "Catalogue and stockists", icon: "medkit-outline", href: "/admin/medicines" },
  { label: "Ads", hint: "Stockist promotions", icon: "images-outline", href: "/admin/ads" },
  { label: "Announcements", hint: "Message your users", icon: "megaphone-outline", href: "/admin/announcements" },
  { label: "Reports", hint: "Month by month", icon: "stats-chart-outline", href: "/admin/report" },
];

export default function Manage() {
  const t = useTheme();
  const router = useRouter();
  return (
    <TabScreen title="Manage" subtitle="Everything else">
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: t.spacing.md }}>
        {ITEMS.map((i, n) => (
          <Card key={i.label} index={n} onPress={() => router.push(i.href)} style={{ flexBasis: "47%", flexGrow: 1 }} accessibilityLabel={`${i.label}. ${i.hint}`}>
            <View style={{ gap: t.spacing.sm }}>
              <View style={{ width: 42, height: 42, borderRadius: t.radius.md, backgroundColor: t.colors.glass, alignItems: "center", justifyContent: "center" }}><Icon name={i.icon} size={22} color="primaryText" /></View>
              <Text variant="titleMedium">{i.label}</Text>
              <Text variant="bodySmall" color="textSecondary">{i.hint}</Text>
            </View>
          </Card>
        ))}
      </View>
    </TabScreen>
  );
}
