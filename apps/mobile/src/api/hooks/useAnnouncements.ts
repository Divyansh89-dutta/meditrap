import { useMutation } from "@tanstack/react-query";
import { api } from "../client";
import { queryClient } from "../queryClient";
import type { Announcement, Role } from "../types";
import { useInfiniteList } from "./useInfiniteList";

const bust = () => queryClient.invalidateQueries({ queryKey: ["announcements"] });

export const useAnnouncements = (enabled = true) => useInfiniteList<Announcement>(["announcements"], "/announcements", {}, { enabled });
export const useMarkRead = () => useMutation({ mutationFn: async (id: string) => (await api.patch(`/announcements/${id}/read`)).data, onSuccess: bust });
export const useCreateAnnouncement = () =>
  useMutation({ mutationFn: async (b: { title: string; message: string; targetRoles?: Role[] }) => (await api.post("/announcements", b)).data, onSuccess: bust });
export const useDeleteAnnouncement = () => useMutation({ mutationFn: async (id: string) => (await api.delete(`/announcements/${id}`)).data, onSuccess: bust });
