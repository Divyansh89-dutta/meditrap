import { useState } from "react";
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, TextInput, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { errorMessage } from "@api/errors";
import { useChat, useSendMessage, type ChatScope } from "@api/hooks/useChat";
import type { ChatMessage } from "@api/types";
import { useAuthStore } from "@store/authStore";
import { MAX_FONT_SCALE, useTheme } from "@theme";
import { haptic } from "@utils/haptics";
import { useDebounce } from "@utils/useDebounce";
import { EmptyState, IconButton, Skeleton, Text, toast } from "@ui";

const time = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });

function Bubble({ m, mine }: { m: ChatMessage; mine: boolean }) {
  const t = useTheme();
  if (m.senderRole === "system")
    return (
      <Animated.View entering={FadeIn} style={{ alignSelf: "center", backgroundColor: t.colors.surfaceMuted, borderRadius: t.radius.full, paddingHorizontal: 12, paddingVertical: 5, marginVertical: 4 }}>
        <Text variant="bodySmall" color="textSecondary" align="center">{m.text}</Text>
      </Animated.View>
    );
  return (
    <Animated.View
      entering={FadeIn.duration(200)}
      accessible
      accessibilityLabel={`${mine ? "You" : m.senderName ?? "Them"} at ${time(m.createdAt)}: ${m.text}`}
      style={{ alignSelf: mine ? "flex-end" : "flex-start", maxWidth: "82%", opacity: m.pending ? 0.6 : 1 }}
    >
      {!mine && m.senderName && <Text variant="bodySmall" color="textSecondary" style={{ marginLeft: 12, marginBottom: 2 }}>{m.senderName}</Text>}
      <View style={{ backgroundColor: mine ? t.colors.primaryFill : t.colors.surfaceMuted, borderRadius: t.radius.lg, borderBottomRightRadius: mine ? 4 : t.radius.lg, borderBottomLeftRadius: mine ? t.radius.lg : 4, paddingHorizontal: 14, paddingVertical: 9 }}>
        <Text variant="bodyLarge" style={{ color: mine ? t.colors.onPrimary : t.colors.text }}>{m.text}</Text>
        <Text variant="bodySmall" style={{ color: mine ? t.colors.onPrimary : t.colors.textSecondary, opacity: 0.75, alignSelf: "flex-end", marginTop: 2 }}>{m.pending ? "Sending…" : time(m.createdAt)}</Text>
      </View>
    </Animated.View>
  );
}

interface Props { scope: ChatScope; enabled?: boolean; /** Why sending is off (e.g. request not accepted yet). */ readOnlyReason?: string }

/** Chat thread: newest at the bottom (inverted list), live over WebSocket (REST polling as fallback), optimistic send, load older on scroll. */
export function ChatView({ scope, enabled = true, readOnlyReason }: Props) {
  const t = useTheme();
  const me = useAuthStore((s) => s.user?._id);
  const chat = useChat(scope, enabled);
  const send = useSendMessage(scope);
  const [text, setText] = useState("");
  // Only after 1.5 s offline, so the normal connect at screen open does not flash the banner.
  const reconnecting = useDebounce(!chat.isConnected, 1500) && !chat.isConnected && enabled;

  const submit = () => {
    const body = text.trim();
    if (!body || send.isPending) return;
    setText("");
    send.mutate(body, { onSuccess: () => haptic.light(), onError: (e) => { setText(body); toast.error("Message not sent", { message: errorMessage(e) }); } });
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={Platform.OS === "ios" ? 90 : 0}>
      {reconnecting && (
        <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 6, backgroundColor: t.colors.warningFill }}>
          <ActivityIndicator size="small" color={t.colors.onWarning} />
          <Text variant="labelLarge" style={{ color: t.colors.onWarning }}>Reconnecting…</Text>
        </View>
      )}
      {chat.isPending ? (
        <View style={{ flex: 1, padding: t.spacing.lg, gap: 12 }}><Skeleton height={40} width="60%" radius={16} /><Skeleton height={40} width="45%" radius={16} style={{ alignSelf: "flex-end" }} /><Skeleton height={40} width="70%" radius={16} /></View>
      ) : (
        <FlatList
          inverted
          initialNumToRender={15}
          maxToRenderPerBatch={10}
          windowSize={9}
          data={chat.messages}
          keyExtractor={(m) => m._id}
          renderItem={({ item }) => <Bubble m={item} mine={!!me && item.senderId === me} />}
          contentContainerStyle={{ padding: t.spacing.lg, gap: 8 }}
          onEndReached={() => { if (chat.hasNextPage && !chat.isFetchingNextPage) void chat.fetchNextPage(); }}
          onEndReachedThreshold={0.3}
          ListFooterComponent={chat.isFetchingNextPage ? <ActivityIndicator color={t.colors.primary} /> : null}
          ListEmptyComponent={<View style={{ transform: [{ scaleY: -1 }] }}><EmptyState compact title="No messages yet" message="Say hello to start the conversation." fallbackIcon="chatbubbles-outline" /></View>}
          keyboardShouldPersistTaps="handled"
        />
      )}
      {readOnlyReason ? (
        <View style={{ padding: t.spacing.md, borderTopWidth: 1, borderTopColor: t.colors.border }}><Text variant="bodyMedium" color="textSecondary" align="center">{readOnlyReason}</Text></View>
      ) : (
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: t.spacing.sm, padding: t.spacing.md, borderTopWidth: 1, borderTopColor: t.colors.border, backgroundColor: t.colors.background }}>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder="Message"
            placeholderTextColor={t.colors.textSecondary}
            multiline
            maxLength={1000}
            accessibilityLabel="Message"
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            onSubmitEditing={submit}
            style={[t.typography.bodyLarge, { flex: 1, maxHeight: 120, minHeight: 46, backgroundColor: t.colors.surface, borderRadius: t.radius.xl, borderWidth: 1, borderColor: t.colors.border, color: t.colors.text, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12, outlineStyle: "none" } as object]}
          />
          <IconButton icon="send" variant="filled" accessibilityLabel="Send message" onPress={submit} disabled={!text.trim()} size={46} />
        </View>
      )}
    </KeyboardAvoidingView>
  );
}
