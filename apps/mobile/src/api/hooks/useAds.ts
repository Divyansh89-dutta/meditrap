import { useMutation } from "@tanstack/react-query";
import { analytics, AnalyticsEvents } from "@utils/analytics";
import { api } from "../client";
import { multipart, toFormData, type PickedImage } from "../form";
import { queryClient } from "../queryClient";
import type { Ad } from "../types";
import { useInfiniteList } from "./useInfiniteList";

const bust = () => queryClient.invalidateQueries({ queryKey: ["ads"] });

export const useAds = (enabled = true) => useInfiniteList<Ad>(["ads"], "/ads", {}, { enabled, limit: 20 });

export const useCreateAd = () =>
  useMutation({
    mutationFn: async (v: { title: string; stockistId: string; expiresAt?: string; media: PickedImage }) =>
      (await api.post("/ads", await toFormData({ title: v.title, stockistId: v.stockistId, expiresAt: v.expiresAt }, { media: v.media }), multipart)).data,
    onSuccess: bust,
  });
export const useUpdateAd = () => useMutation({ mutationFn: async ({ id, ...b }: { id: string; isActive?: boolean; title?: string }) => (await api.patch(`/ads/${id}`, b)).data, onSuccess: bust });
export const useDeleteAd = () => useMutation({ mutationFn: async (id: string) => (await api.delete(`/ads/${id}`)).data, onSuccess: bust });
/** Fire-and-forget counters. */
export const trackAd = (id: string, kind: "click" | "impression") => {
  if (kind === "click") analytics.track(AnalyticsEvents.CLICK_AD, { adId: id });
  void api.post(`/ads/${id}/${kind}`).catch(() => undefined);
};
