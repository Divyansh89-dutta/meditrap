import { useRouter } from "expo-router";
import { FlatList, View } from "react-native";
import { useAnnouncements } from "@api/hooks/useAnnouncements";
import { useTheme } from "@theme";
import { Card, Icon, Text } from "@ui";

/** Horizontal, snapping strip of announcements for the signed-in role. Renders nothing when there are none. */
export function AnnouncementsCarousel() {
  const t = useTheme();
  const router = useRouter();
  const { items } = useAnnouncements();
  if (items.length === 0) return null;
  return (
    <View style={{ gap: t.spacing.md }}>
      <Text variant="labelSmall" color="textSecondary">Announcements</Text>
      <FlatList
        horizontal
        data={items.slice(0, 8)}
        keyExtractor={(a) => a._id}
        showsHorizontalScrollIndicator={false}
        snapToAlignment="start"
        decelerationRate="fast"
        snapToInterval={296}
        contentContainerStyle={{ gap: t.spacing.md }}
        style={{ marginHorizontal: -t.spacing.lg }}
        ListHeaderComponent={<View style={{ width: t.spacing.lg - t.spacing.md }} />}
        ListFooterComponent={<View style={{ width: t.spacing.lg - t.spacing.md }} />}
        renderItem={({ item, index }) => (
          <Card variant={item.isRead ? "outline" : "glass"} index={index} animateIn={false} style={{ width: 284 }} onPress={() => router.push({ pathname: "/announcement/[id]", params: { id: item._id } })} accessibilityLabel={`${item.isRead ? "" : "Unread. "}${item.title}`}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Icon name="megaphone-outline" size={18} color="primaryText" />
              <Text variant="titleMedium" numberOfLines={1} style={{ flex: 1 }}>{item.title}</Text>
              {!item.isRead && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: t.colors.primary }} />}
            </View>
            <Text variant="bodyMedium" color="textSecondary" numberOfLines={2} style={{ marginTop: 6 }}>{item.message}</Text>
          </Card>
        )}
      />
    </View>
  );
}
