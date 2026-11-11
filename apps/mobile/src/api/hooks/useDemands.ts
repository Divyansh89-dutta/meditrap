import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "../client";
import { analytics, AnalyticsEvents } from "@utils/analytics";
import { recordPositiveEvent } from "@utils/reviewPrompt";
import { queryClient } from "../queryClient";
import type { Demand, DemandDetail, StockistDemandDetail, SupplierDemand, SupplierStatus } from "../types";
import { useInfiniteList } from "./useInfiniteList";

const bust = () => Promise.all([queryClient.invalidateQueries({ queryKey: ["demands"] }), queryClient.invalidateQueries({ queryKey: ["inbox"] })]);

/** Pharmacy: own demands. */
export const useDemandList = () => useInfiniteList<Demand>(["demands"], "/demand");
/** Stockist: their slices of other people's demands. */
export const useInbox = (status?: SupplierStatus) => useInfiniteList<SupplierDemand>(["inbox"], "/demand", { status });

export const useDemand = (id: string) => useQuery({ queryKey: ["demands", "one", id], queryFn: async () => (await api.get<{ data: DemandDetail }>(`/demand/${id}`)).data.data });
/** Stockist view of one demand: only their own slice. */
export const useStockistDemand = (id: string) => useQuery({ queryKey: ["inbox", "one", id], queryFn: async () => (await api.get<{ data: StockistDemandDetail }>(`/demand/${id}`)).data.data });

export interface CreateDemandInput { lines: { name: string; qty: number }[]; note?: string }
export const useCreateDemand = () =>
  useMutation({
    mutationFn: async (v: CreateDemandInput) => (await api.post<{ message: string; data: { demand: Demand; suppliersInvolved: number; unfulfilledItems: { name: string }[] } }>("/demand", v)).data,
    onSuccess: (_d, v) => { analytics.track(AnalyticsEvents.CREATE_DEMAND, { itemCount: v.lines.length }); return bust(); },
  });

export const useSupplierStatus = () =>
  useMutation({
    mutationFn: async (v: { id: string; status: Exclude<SupplierStatus, "pending" | "sent"> }) => (await api.patch(`/demand/supplier/${v.id}/status`, { status: v.status })).data,
    onSuccess: async (_d, v) => { if (v.status === "completed") void recordPositiveEvent(); await bust(); await queryClient.invalidateQueries({ queryKey: ["chat"] }); },
  });
