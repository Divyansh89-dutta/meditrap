import { useQuery } from "@tanstack/react-query";
import { api } from "../client";
import type { Workplace } from "../types";

export const useWorkplaces = (type: "stockist" | "medical", q: string) =>
  useQuery({
    queryKey: ["workplaces", type, q],
    queryFn: async () => (await api.get<{ data: Workplace[] }>("/auth/workplaces", { params: { type, q } })).data.data,
    enabled: q.trim().length >= 2,
    staleTime: 60_000,
  });
