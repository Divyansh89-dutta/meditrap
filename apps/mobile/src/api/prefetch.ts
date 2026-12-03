import { api } from "./client";
import { queryClient } from "./queryClient";

/**
 * Starts loading a detail screen's data the moment a finger touches its list row (about 100 ms before the tap lands).
 * `key` and `path` must be exactly the ones the screen's own hook uses; the response shape is `{ data: T }`.
 * Fresh for 30 s so repeated touches don't refetch. Never throws.
 */
export function prefetchDetail(key: readonly unknown[], path: string) {
  void queryClient
    .prefetchQuery({ queryKey: key, queryFn: async () => (await api.get<{ data: unknown }>(path)).data.data, staleTime: 30_000 })
    .catch(() => undefined);
}
