import { useInfiniteQuery, useMutation } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";
import { useAuthStore } from "@store/authStore";
import { analytics, AnalyticsEvents } from "@utils/analytics";
import { api } from "../client";
import { useWebSocket } from "../useWebSocket";
import type { WsChatMessage } from "../ws";
import { queryClient } from "../queryClient";
import type { ChatMessage, Paged, Role } from "../types";

export type ChatScope = { kind: "demand"; demandId: string; stockistId?: string } | { kind: "urgent"; id: string };

const pathOf = (s: ChatScope) => (s.kind === "demand" ? `/demand/${s.demandId}/messages` : `/urgent-request/${s.id}/messages`);
const keyOf = (s: ChatScope) => ["chat", s] as const;
const POLL_MS = 5000;
const roomOf = (s: ChatScope) => (s.kind === "demand" ? `demand:${s.demandId}` : `urgent:${s.id}`);
const stockistOf = (s: ChatScope) => (s.kind === "demand" ? s.stockistId : undefined);

/** Puts a pushed message into the cache. Safe to call twice for the same message (REST refetch + push). */
function addIncoming(scope: ChatScope, m: WsChatMessage) {
  queryClient.setQueryData<Cache>(keyOf(scope), (prev) => {
    if (!prev?.pages[0] || prev.pages.some((p) => p.data.some((x) => x._id === m._id))) return prev;
    const mine = m.senderId && m.senderId === useAuthStore.getState().user?._id;
    // our own message: replace the greyed "sending" bubble instead of showing it twice
    const first = prev.pages[0].data.filter((x) => !(mine && x.pending && x.text === m.text));
    return { ...prev, pages: [{ ...prev.pages[0], data: [m, ...first] }, ...prev.pages.slice(1)] };
  });
}

/**
 * Newest first (the API's `order=desc`); render in an inverted list. History comes from REST; new messages are pushed
 * over the WebSocket. REST polling only runs as a fallback while the socket is down.
 */
export function useChat(scope: ChatScope, enabled = true) {
  const { isConnected, joinRoom, leaveRoom, keyFor, subscribe } = useWebSocket();
  const room = roomOf(scope);
  const stockistId = stockistOf(scope);
  const scopeKey = JSON.stringify(scope);

  useEffect(() => {
    if (!enabled) return;
    joinRoom(room, stockistId);
    const off = subscribe((e) => {
      if (e.type === "chat:message" && e.room === keyFor(room, stockistId)) addIncoming(scope, e.message);
    });
    return () => { off(); leaveRoom(room, stockistId); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `scope` is captured through its serialised form
  }, [enabled, room, stockistId, scopeKey]);

  const q = useInfiniteQuery({
    queryKey: keyOf(scope),
    initialPageParam: 1,
    queryFn: async ({ pageParam }) =>
      (await api.get<Paged<ChatMessage>>(pathOf(scope), { params: { page: pageParam, limit: 30, order: "desc", stockistId: scope.kind === "demand" ? scope.stockistId : undefined } })).data,
    getNextPageParam: (last) => (last.page < last.pages ? last.page + 1 : undefined),
    enabled,
    refetchInterval: isConnected ? false : POLL_MS, // fallback only: the socket pushes new messages
    staleTime: 0,
  });
  const messages = useMemo(() => q.data?.pages.flatMap((p) => p.data) ?? [], [q.data]);
  return { ...q, messages, isConnected };
}

type Cache = { pages: Paged<ChatMessage>[]; pageParams: number[] };

/** Optimistic send: the bubble appears instantly (greyed) and is replaced by the server copy on refetch. */
export function useSendMessage(scope: ChatScope) {
  const me = useAuthStore.getState;
  return useMutation({
    mutationFn: async (text: string) =>
      (await api.post<{ data: ChatMessage }>(pathOf(scope), { text, ...(scope.kind === "demand" && scope.stockistId ? { stockistId: scope.stockistId } : {}) })).data.data,
    onMutate: async (text) => {
      await queryClient.cancelQueries({ queryKey: keyOf(scope) });
      const prev = queryClient.getQueryData<Cache>(keyOf(scope));
      const role = (me().role ?? "medical_owner") as Role;
      const temp: ChatMessage = { _id: `tmp-${Date.now()}`, text, senderRole: role === "stockist" ? "stockist" : role === "purchaser" ? "purchaser" : "medical_owner", senderId: me().user?._id, createdAt: new Date().toISOString(), pending: true };
      if (prev?.pages[0]) queryClient.setQueryData<Cache>(keyOf(scope), { ...prev, pages: [{ ...prev.pages[0], data: [temp, ...prev.pages[0].data] }, ...prev.pages.slice(1)] });
      return { prev };
    },
    onSuccess: () => analytics.track(AnalyticsEvents.SEND_CHAT_MESSAGE, { chatType: scope.kind }),
    onError: (_e, _t, ctx) => { if (ctx?.prev) queryClient.setQueryData(keyOf(scope), ctx.prev); },
    onSettled: () => queryClient.invalidateQueries({ queryKey: keyOf(scope) }),
  });
}
