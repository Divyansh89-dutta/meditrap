import { QueryClient, onlineManager } from "@tanstack/react-query";
import NetInfo from "@react-native-community/netinfo";
import { isApiError } from "./errors";

/** Retry transient failures (network, 5xx) but never a 4xx: those won't fix themselves. */
const shouldRetry = (count: number, error: unknown) => {
  if (count >= 2) return false;
  return !(isApiError(error) && error.status >= 400 && error.status < 500);
};

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 5 * 60_000, gcTime: 30 * 60_000, retry: shouldRetry, refetchOnReconnect: true, refetchOnWindowFocus: false },
    mutations: { retry: false },
  },
});

/** Tell TanStack Query when the device is offline so it pauses instead of failing. */
onlineManager.setEventListener((setOnline) => NetInfo.addEventListener((s) => setOnline(s.isConnected !== false && s.isInternetReachable !== false)));
