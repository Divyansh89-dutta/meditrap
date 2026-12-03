import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { api } from "../client";
import { queryClient } from "../queryClient";
import type { Paged } from "../types";

type Params = Record<string, string | number | boolean | undefined | null>;
const clean = (p: Params) => Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined && v !== null && v !== ""));

interface Opts { enabled?: boolean; limit?: number; refetchInterval?: number }

/** One definition of a list query, shared by the hook and by `prefetchList`, so a prefetch can never miss the cache. */
const listOptions = <T,>(key: readonly unknown[], path: string, params: Params, limit: number) => ({
  queryKey: [...key, clean(params), limit] as const,
  initialPageParam: 1,
  queryFn: async ({ pageParam }: { pageParam: number }) => (await api.get<Paged<T>>(path, { params: { ...clean(params), page: pageParam, limit } })).data,
  getNextPageParam: (last: Paged<T>) => (last.page < last.pages ? last.page + 1 : undefined),
});

/**
 * Warms the first page of a list that another screen will show (same key, params and limit as the hook that reads it).
 * Skips if the cache already has it less than a minute old. Never throws.
 */
export function prefetchList<T>(key: readonly unknown[], path: string, params: Params = {}, limit = 20) {
  void queryClient.prefetchInfiniteQuery({ ...listOptions<T>(key, path, params, limit), pages: 1, staleTime: 60_000 }).catch(() => undefined);
}

/** Paginated list endpoint -> flattened `items`, `total`, and `fetchNextPage` for infinite scroll. */
export function useInfiniteList<T>(key: readonly unknown[], path: string, params: Params = {}, { enabled = true, limit = 20, refetchInterval }: Opts = {}) {
  const q = useInfiniteQuery({
    ...listOptions<T>(key, path, params, limit),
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
