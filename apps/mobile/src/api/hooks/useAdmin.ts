import { useQuery } from "@tanstack/react-query";
import { api } from "../client";
import type { AdminDashboard, ReportRow } from "../types";

export const useAdminDashboard = () => useQuery({ queryKey: ["admin", "dashboard"], queryFn: async () => (await api.get<{ data: AdminDashboard }>("/admin/dashboard")).data.data, staleTime: 30_000 });
export const useReport = (months = 12) => useQuery({ queryKey: ["admin", "report", months], queryFn: async () => (await api.get<{ data: ReportRow[] }>("/admin/cumulative-report", { params: { months } })).data.data });
