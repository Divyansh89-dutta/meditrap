import { useMutation, useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@store/authStore";
import { api } from "../client";
import { queryClient } from "../queryClient";
import type { AccountUser, PendingVerification, PurchaserRecord, StaffRecord, StockistRecord, UserRecord } from "../types";
import { useInfiniteList } from "./useInfiniteList";

const bust = (...keys: string[]) => () => Promise.all(keys.map((k) => queryClient.invalidateQueries({ queryKey: [k] })));
type Decision = { id: string; verb: "approve" | "decline" };

// ---- stockists
export const useStockists = (p: { search?: string; status?: string; medicine?: string } = {}) => useInfiniteList<StockistRecord>(["stockists"], "/stockist", p);
export const useStockistDecision = () =>
  useMutation({ mutationFn: async ({ id, verb }: Decision) => (await api.patch(`/stockist/${id}/${verb}`)).data, onSuccess: bust("stockists", "admin") });
export const useCreateStockist = () =>
  useMutation({ mutationFn: async (b: Record<string, unknown>) => (await api.post("/stockist", b)).data, onSuccess: bust("stockists", "admin") });
export const useUpdateStockist = () =>
  useMutation({
    mutationFn: async ({ id, ...b }: Record<string, unknown> & { id: string }) => (await api.put<{ data: AccountUser }>(`/stockist/${id}`, b)).data.data,
    onSuccess: (u) => { useAuthStore.getState().setUser({ ...useAuthStore.getState().user, ...u } as AccountUser); void bust("stockists", "me")(); },
  });

// ---- staff
export const useStaffList = (status?: string) => useInfiniteList<StaffRecord>(["staff"], "/staff", { status });
export const useStaffDecision = () =>
  useMutation({ mutationFn: async ({ id, verb }: Decision) => (await api.patch(`/staff/${id}/${verb}`)).data, onSuccess: bust("staff", "admin") });
export const useDeleteStaff = () => useMutation({ mutationFn: async (id: string) => (await api.delete(`/staff/${id}`)).data, onSuccess: bust("staff", "admin") });

// ---- purchasers
export const usePurchasers = (accountStatus?: string) => useInfiniteList<PurchaserRecord>(["purchasers"], "/purchaser", { accountStatus });
export const usePurchaserDecision = () =>
  useMutation({ mutationFn: async ({ id, verb }: Decision) => (await api.patch(`/purchaser/${id}/${verb}`)).data, onSuccess: bust("purchasers", "admin") });
export const useDeletePurchaser = () => useMutation({ mutationFn: async (id: string) => (await api.delete(`/purchaser/${id}`)).data, onSuccess: bust("purchasers", "admin") });

// ---- admin: pharmacies
export const useAdminUsers = (p: { search?: string; accountStatus?: string; role?: string } = {}) => useInfiniteList<UserRecord>(["admin", "users"], "/admin/users", p);
export const useUserDecision = () =>
  useMutation({ mutationFn: async ({ id, verb }: Decision) => (await api.patch(`/admin/users/${id}/${verb}`, verb === "decline" ? {} : undefined)).data, onSuccess: bust("admin", "purchasers") });
export const usePendingVerifications = () =>
  useQuery({ queryKey: ["admin", "pending"], queryFn: async () => (await api.get<{ data: PendingVerification[] }>("/admin/pending-verifications")).data.data });
/** Approving a purchaser goes through /purchaser, a pharmacy through /admin/users. */
export const useApproveVerification = () =>
  useMutation({
    mutationFn: async ({ id, model, verb }: { id: string; model: "user" | "purchaser"; verb: "approve" | "decline" }) =>
      (await api.patch(model === "user" ? `/admin/users/${id}/${verb}` : `/purchaser/${id}/${verb}`, verb === "decline" && model === "user" ? {} : undefined)).data,
    onSuccess: bust("admin", "purchasers"),
  });
export const useDocuments = (model: string, id: string, enabled: boolean) =>
  useQuery({ queryKey: ["admin", "docs", model, id], queryFn: async () => (await api.get<{ data: Record<string, string | null> }>(`/admin/documents/${model}/${id}`)).data.data, enabled, staleTime: 4 * 60_000 });
