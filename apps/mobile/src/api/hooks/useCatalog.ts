import { useMutation } from "@tanstack/react-query";
import { api } from "../client";
import { queryClient } from "../queryClient";
import type { Company, Medicine } from "../types";
import { useInfiniteList } from "./useInfiniteList";

const bust = (k: string) => () => queryClient.invalidateQueries({ queryKey: [k] });

export const useMedicines = (search = "", opts: { enabled?: boolean; limit?: number; includeInactive?: boolean } = {}) =>
  useInfiniteList<Medicine>(["medicines"], "/medicine", { search, includeInactive: opts.includeInactive }, { enabled: opts.enabled, limit: opts.limit });
export const useCompanies = (search = "", includeInactive = false) => useInfiniteList<Company>(["companies"], "/company", { search, includeInactive }, { limit: 50 });

type Body = Record<string, unknown>;

function useCreate<T>(path: string, key: string) {
  return useMutation({ mutationFn: async (b: Body) => (await api.post<{ data: T }>(path, b)).data.data, onSuccess: bust(key) });
}
function useUpdate<T>(path: string, key: string) {
  return useMutation({ mutationFn: async ({ id, ...b }: Body & { id: string }) => (await api.put<{ data: T }>(`${path}/${id}`, b)).data.data, onSuccess: bust(key) });
}
function useRemove(path: string, key: string) {
  return useMutation({ mutationFn: async (id: string) => (await api.delete(`${path}/${id}`)).data, onSuccess: bust(key) });
}

export const useCreateMedicine = () => useCreate<Medicine>("/medicine", "medicines");
export const useUpdateMedicine = () => useUpdate<Medicine>("/medicine", "medicines");
export const useDeleteMedicine = () => useRemove("/medicine", "medicines");
export const useCreateCompany = () => useCreate<Company>("/company", "companies");
export const useUpdateCompany = () => useUpdate<Company>("/company", "companies");
export const useDeleteCompany = () => useRemove("/company", "companies");
