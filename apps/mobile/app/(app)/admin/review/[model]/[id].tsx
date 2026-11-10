import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { errorMessage } from "@api/errors";
import { useDocuments } from "@api/hooks/usePeople";
import { useTheme } from "@theme";
import { humanize } from "@utils/format";
import { usePreventScreenCapture } from "@utils/usePreventScreenCapture";
import { Card, EmptyState, Header, ImageViewer, Skeleton, Text } from "@ui";

const MODELS = new Set(["user", "purchaser", "staff", "stockist"]);

/** Identity documents (short-lived signed links, screenshots blocked). Decisions are made from the lists. */
export default function Review() {
  const t = useTheme();
  const router = useRouter();
  const { model, id, name, email } = useLocalSearchParams<{ model: string; id: string; name?: string; email?: string }>();
  usePreventScreenCapture(true, "review");
  const valid = MODELS.has(model ?? "");
  const docs = useDocuments(model ?? "", id ?? "", valid);
  const entries = Object.entries(docs.data ?? {});
  const [zoom, setZoom] = useState<{ uri: string; label: string } | null>(null);

  return (
    <View style={{ flex: 1, backgroundColor: t.colors.background }}>
      <Header title={name ?? "Review"} subtitle={email} onBack={() => router.back()} />
      <ScrollView contentContainerStyle={{ padding: t.spacing.lg, gap: t.spacing.lg }}>
        {docs.isPending && valid && <Skeleton height={220} radius={16} />}
        {docs.isError && <EmptyState title="Couldn't load documents" message={errorMessage(docs.error)} fallbackIcon="alert-circle-outline" action={{ label: "Retry", onPress: () => void docs.refetch() }} />}
        {entries.map(([k, url]) => (
          <Card key={k} variant="outline" padding={t.spacing.md}>
            <Text variant="labelSmall" color="textSecondary" style={{ marginBottom: 8 }}>{humanize(k.replace(/([A-Z])/g, " $1"))}</Text>
            {url ? <Pressable accessibilityRole="button" accessibilityLabel={`Open ${humanize(k)} to zoom`} onPress={() => setZoom({ uri: url, label: humanize(k.replace(/([A-Z])/g, " $1")) })}><Image source={{ uri: url }} style={{ width: "100%", height: 280, borderRadius: t.radius.md, backgroundColor: t.colors.surfaceMuted }} contentFit="contain" /></Pressable> : <Text variant="bodyMedium" color="textSecondary">Not provided.</Text>}
          </Card>
        ))}
        {docs.data && <Text variant="bodySmall" color="textSecondary" align="center">Links expire in 5 minutes. Viewing is recorded in the audit log.</Text>}
      </ScrollView>
      <ImageViewer uri={zoom?.uri ?? null} label={zoom?.label} onClose={() => setZoom(null)} />
    </View>
  );
}
