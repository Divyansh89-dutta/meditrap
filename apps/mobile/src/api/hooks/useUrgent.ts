import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "../client";
import { analytics, AnalyticsEvents } from "@utils/analytics";
import { recordPositiveEvent } from "@utils/reviewPrompt";
import { queryClient } from "../queryClient";
import type { UrgentRequest, UrgentStatus } from "../types";
import { useInfiniteList } from "./useInfiniteList";

const bust = () => queryClient.invalidateQueries({ queryKey: ["urgent"] });

export const useUrgentList = (p: { status?: UrgentStatus; scope?: "mine" } = {}, enabled = true) => useInfiniteList<UrgentRequest>(["urgent"], "/urgent-request", p, { enabled });
export const useUrgent = (id: string) => useQuery({ queryKey: ["urgent", "one", id], queryFn: async () => (await api.get<{ data: UrgentRequest }>(`/urgent-request/${id}`)).data.data, refetchInterval: 15_000 });

export const useCreateUrgent = () =>
  useMutation({
    mutationFn: async (v: { items: { name: string; quantity: number; description?: string }[]; urgencyNote?: string }) => (await api.post<{ data: UrgentRequest }>("/urgent-request", v)).data.data,
    onSuccess: (_d, v) => { analytics.track(AnalyticsEvents.CREATE_URGENT_REQUEST, { itemCount: v.items.length }); return bust(); },
  });

const action = (verb: "accept" | "complete" | "cancel") => () =>
  useMutation({
    mutationFn: async (id: string) => (await api.patch<{ data: UrgentRequest }>(`/urgent-request/${id}/${verb}`)).data.data,
    onSuccess: () => { if (verb === "complete") void recordPositiveEvent(); return bust(); },
  });
export const useAcceptUrgent = action("accept");
export const useCompleteUrgent = action("complete");
export const useCancelUrgent = action("cancel");
