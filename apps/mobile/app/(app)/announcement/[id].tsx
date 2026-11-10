import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect } from "react";
import { ScrollView, View } from "react-native";
import { useAnnouncements, useMarkRead } from "@api/hooks/useAnnouncements";
import { useTheme } from "@theme";
import { fmtDate } from "@utils/format";
import { EmptyState, Header, Skeleton, Text } from "@ui";

/** Reading an announcement marks it read. Looked up from the role-filtered list (there is no single-item endpoint). */
export default function AnnouncementDetail() {
  const t = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { items, isPending } = useAnnouncements();
  const mark = useMarkRead();
  const a = items.find((x) => x._id === id);

  useEffect(() => { if (a && !a.isRead) mark.mutate(a._id); }, [a?._id]); // eslint-disable-line react-hooks/exhaustive-deps -- once per announcement

  return (
    <View style={{ flex: 1, backgroundColor: t.colors.background }}>
      <Header title="Announcement" onBack={() => router.back()} />
      {isPending ? <View style={{ padding: t.spacing.lg, gap: 12 }}><Skeleton height={28} width="70%" /><Skeleton height={120} /></View>
        : !a ? <EmptyState title="Announcement not found" message="It may have been removed." fallbackIcon="megaphone-outline" action={{ label: "Go back", onPress: () => router.back() }} />
        : <ScrollView contentContainerStyle={{ padding: t.spacing.lg, gap: t.spacing.md }}>
            <Text variant="headlineLarge" accessibilityRole="header">{a.title}</Text>
            <Text variant="bodySmall" color="textSecondary">{fmtDate(a.createdAt)}</Text>
            <Text variant="bodyLarge">{a.message}</Text>
          </ScrollView>}
    </View>
  );
}
