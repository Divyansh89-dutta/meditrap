import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { api } from "../client";
import type { Paged } from "../types";

type Params = Record<string, string | number | boolean | undefined | null>;
const clean = (p: Params) => Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined && v !== null && v !== ""));

interface Opts { enabled?: boolean; limit?: number; refetchInterval?: number }

/** Paginated list endpoint -> flattened `items`, `total`, and `fetchNextPage` for infinite scroll. */
export function useInfiniteList<T>(key: readonly unknown[], path: string, params: Params = {}, { enabled = true, limit = 20, refetchInterval }: Opts = {}) {
  const q = useInfiniteQuery({
    queryKey: [...key, clean(params), limit],
    initialPageParam: 1,
    queryFn: async ({ pageParam }) => (await api.get<Paged<T>>(path, { params: { ...clean(params), page: pageParam, limit } })).data,
    getNextPageParam: (last) => (last.page < last.pages ? last.page + 1 : undefined),
    enabled,
    refetchInterval,
  });
  const items = useMemo(() => q.data?.pages.flatMap((p) => p.data) ?? [], [q.data]);
  return { ...q, items, total: q.data?.pages[0]?.total ?? 0 };
}

/** Just the total for a filter (limit=1): cheap numbers for dashboards. */
export function useCount(key: readonly unknown[], path: string, params: Params = {}, enabled = true) {
  return useQuery({
    queryKey: [...key, "count", clean(params)],
    queryFn: async () => (await api.get<Paged<unknown>>(path, { params: { ...clean(params), page: 1, limit: 1 } })).data.total,
    enabled,
  });
}
