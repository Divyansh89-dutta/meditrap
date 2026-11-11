import { useEffect } from "react";
import { useWsStatus, wsClient } from "./ws";

/**
 * Keeps the shared socket open while the calling component is mounted.
 * `isConnected` is reactive. Auth, token refresh, backoff reconnects and background/foreground handling live in ./ws.
 */
export function useWebSocket() {
  useEffect(() => {
    wsClient.acquire();
    return () => wsClient.release();
  }, []);
  const isConnected = useWsStatus((s) => s.connected);
  return { isConnected, joinRoom: wsClient.joinRoom, leaveRoom: wsClient.leaveRoom, keyFor: wsClient.keyFor, subscribe: wsClient.subscribe };
}
