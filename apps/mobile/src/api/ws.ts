import { AppState } from "react-native";
import { create } from "zustand";
import { env } from "@config/env";
import { useAuthStore } from "@store/authStore";
import { refreshAccessToken } from "./client";
import { queryClient } from "./queryClient";

/**
 * One shared WebSocket for the whole app (chat screens borrow it). Mirrors the server protocol in
 * apps/api/src/services/wsManager.ts; REST remains the source of truth, so after every (re)connect the chat queries
 * are refetched and nothing sent while we were away is lost.
 */
export type ServerMessage =
  | { type: "authed" }
  | { type: "joined"; room: string; key: string; stockistId?: string }
  | { type: "left"; room: string }
  | { type: "pong" }
  | { type: "chat:message"; room: string; message: WsChatMessage }
  | { type: "error"; code: string; message: string; room?: string };
export interface WsChatMessage {
  _id: string; text: string; senderRole: "medical_owner" | "stockist" | "purchaser" | "system";
  senderId?: string | null; senderName?: string; createdAt: string;
}
type ClientMessage =
  | { type: "auth"; token: string }
  | { type: "join" | "leave"; room: string; stockistId?: string }
  | { type: "ping" };
/** What subscribers get: server messages plus a local "resync" after a reconnect. */
export type WsEvent = ServerMessage | { type: "resync" };

export const useWsStatus = create<{ connected: boolean }>(() => ({ connected: false }));

const HEARTBEAT_MS = 25_000;
const PONG_TIMEOUT_MS = 10_000;
const backoff = (attempt: number) => Math.min(1000 * 2 ** attempt, 30_000); // 1s, 2s, 4s, 8s, ... max 30s
const wsUrl = () => `${env.apiUrl.replace(/^http/, "ws")}/ws`; // http -> ws, https -> wss
const joinKey = (room: string, stockistId?: string) => `${room}|${stockistId ?? ""}`;

let sock: WebSocket | null = null;
let users = 0; // mounted consumers; the socket exists only while > 0
let authed = false;
let attempt = 0;
let hadConnection = false;
let authFailures = 0; // consecutive 4001s before authenticating: stops a refresh/reconnect loop
let retry: ReturnType<typeof setTimeout> | undefined;
let beat: ReturnType<typeof setInterval> | undefined;
let pongWait: ReturnType<typeof setTimeout> | undefined;
const wanted = new Map<string, { room: string; stockistId?: string; count: number }>();
const keys = new Map<string, string>(); // joinKey -> canonical room key from the server
const listeners = new Set<(e: WsEvent) => void>();

const emit = (e: WsEvent) => listeners.forEach((l) => l(e));
const send = (m: ClientMessage) => { if (sock?.readyState === WebSocket.OPEN) sock.send(JSON.stringify(m)); };
const setConnected = (connected: boolean) => { if (useWsStatus.getState().connected !== connected) useWsStatus.setState({ connected }); };

function stopTimers() {
  clearInterval(beat); clearTimeout(pongWait); beat = pongWait = undefined;
}

function startHeartbeat() {
  stopTimers();
  beat = setInterval(() => {
    send({ type: "ping" });
    clearTimeout(pongWait);
    // no pong = a dead connection that never produced a close event (common on mobile networks): force a reconnect
    pongWait = setTimeout(() => sock?.close(), PONG_TIMEOUT_MS);
  }, HEARTBEAT_MS);
}

function scheduleReconnect() {
  clearTimeout(retry);
  if (users === 0 || AppState.currentState !== "active") return;
  retry = setTimeout(connect, backoff(attempt++));
}

function connect() {
  clearTimeout(retry);
  const token = useAuthStore.getState().accessToken;
  if (sock || users === 0 || !token || AppState.currentState !== "active") return;
  const ws = new WebSocket(wsUrl());
  sock = ws;
  ws.onopen = () => send({ type: "auth", token });
  ws.onmessage = (ev) => {
    let m: ServerMessage;
    try { m = JSON.parse(String(ev.data)) as ServerMessage; } catch { return; }
    if (m.type === "authed") {
      authed = true; attempt = 0; authFailures = 0;
      setConnected(true);
      startHeartbeat();
      keys.clear();
      for (const w of wanted.values()) send({ type: "join", room: w.room, stockistId: w.stockistId });
      if (hadConnection) emit({ type: "resync" }); // we may have missed messages while disconnected
      hadConnection = true;
    } else if (m.type === "pong") {
      clearTimeout(pongWait);
    } else if (m.type === "joined") {
      keys.set(joinKey(m.room, m.stockistId), m.key);
    }
    emit(m);
  };
  ws.onerror = () => undefined; // onclose always follows
  ws.onclose = (ev) => {
    if (sock !== ws) return; // an old socket we already replaced
    sock = null;
    const wasAuthed = authed;
    authed = false;
    stopTimers();
    setConnected(false);
    if (ev.code === 4001) {
      // access token expired or rejected: get a fresh one once, then reconnect. A second failure in a row backs off.
      authFailures = wasAuthed ? 1 : authFailures + 1;
      if (authFailures <= 1) {
        void refreshAccessToken().then(connect, scheduleReconnect);
        return;
      }
    }
    scheduleReconnect();
  };
}

function disconnect() {
  clearTimeout(retry);
  stopTimers();
  const s = sock;
  sock = null;
  authed = false;
  setConnected(false);
  s?.close(1000);
}

AppState.addEventListener("change", (state) => {
  if (users === 0) return;
  if (state === "background") disconnect(); // don't hold a socket open for a backgrounded app
  else if (state === "active") { attempt = 0; connect(); }
});
// signed out: drop the socket (and its rooms) immediately
useAuthStore.subscribe((s, prev) => {
  if (prev.accessToken && !s.accessToken) { disconnect(); wanted.clear(); keys.clear(); hadConnection = false; }
  else if (!prev.accessToken && s.accessToken) connect();
});

export const wsClient = {
  acquire() { users++; connect(); },
  release() { users = Math.max(0, users - 1); if (users === 0) disconnect(); },
  /** `room` is "demand:<demandId>" (pass `stockistId` for the pharmacy side) or "urgent:<requestId>". Reference-counted. */
  joinRoom(room: string, stockistId?: string) {
    const k = joinKey(room, stockistId);
    const w = wanted.get(k);
    if (w) { w.count++; return; }
    wanted.set(k, { room, stockistId, count: 1 });
    if (authed) send({ type: "join", room, stockistId });
  },
  leaveRoom(room: string, stockistId?: string) {
    const k = joinKey(room, stockistId);
    const w = wanted.get(k);
    if (!w) return;
    if (--w.count > 0) return;
    wanted.delete(k);
    keys.delete(k);
    if (authed) send({ type: "leave", room, stockistId });
  },
  /** The server's canonical key for a joined room, which `chat:message.room` carries. Undefined until joined. */
  keyFor: (room: string, stockistId?: string) => keys.get(joinKey(room, stockistId)),
  subscribe(l: (e: WsEvent) => void) { listeners.add(l); return () => void listeners.delete(l); },
};

/** After a reconnect, refetch anything that may have changed while we were away. */
wsClient.subscribe((e) => { if (e.type === "resync") void queryClient.invalidateQueries({ queryKey: ["chat"] }); });
