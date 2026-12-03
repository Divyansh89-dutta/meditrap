import type { IncomingMessage, Server } from "node:http";
import jwt from "jsonwebtoken";
import { WebSocket, WebSocketServer } from "ws";
import { z } from "zod";
import { captureException } from "../config/sentry.js";
import { env, isProd } from "../config/env.js";
import { checkApproval, checkSubscription, findAccountById, toPrincipal } from "./accountService.js";
import { loadUrgentThread, resolveDemandThread } from "./chatAccess.js";
import type { AuthPrincipal } from "../models/roles.js";
import { verifyAccessToken } from "../utils/tokenService.js";
import { HttpError } from "../utils/errors.js";
import { isPresentElsewhere, markAbsent, markPresent, publish, startBus, stopBus, type BusMessage } from "./wsBus.js";

/**
 * Real-time chat. One socket per device at /ws; REST stays the source of truth (history, sending). The server pushes
 * what REST just stored, so a slow or dropped socket loses nothing: the client re-fetches on reconnect.
 *
 * Protocol (JSON text frames)
 *   client -> server  { type:"auth", token }                      first frame, within AUTH_TIMEOUT_MS
 *                     { type:"join", room:"demand:<demandId>", stockistId? } | { type:"join", room:"urgent:<requestId>" }
 *                     { type:"leave", room, stockistId? } | { type:"ping" }
 *   server -> client  { type:"authed" } { type:"joined", room, key, stockistId? } { type:"left", room }
 *                     { type:"chat:message", room:<key>, message } { type:"error", code, message, room? } { type:"pong" }
 *   close codes       4001 auth failed / token expired (refresh the token, reconnect), 4008 auth timeout, 4009 replaced by a newer socket
 *
 * A demand chat is a pharmacy<->stockist THREAD, so the client joins "demand:<demandId>" and the server puts it in the
 * canonical room "demand:<supplierDemandId>" (the `key`). Broadcasts use the key: a stockist never sees another
 * stockist's thread on the same demand.
 *
 * Sockets and rooms live in this process's memory. With REDIS_URL set, broadcasts and "who is looking at this chat"
 * also go through Redis (wsBus.ts), so several instances behave like one. Without it each instance serves its own sockets.
 */

// ---- typed messages -------------------------------------------------------------------------------------------
const roomName = z.string().regex(/^(demand|urgent):[a-f0-9]{24}$/i);
const objectId = z.string().regex(/^[a-f0-9]{24}$/i);
const clientMessage = z.discriminatedUnion("type", [
  z.object({ type: z.literal("auth"), token: z.string().min(10).max(4096) }),
  z.object({ type: z.literal("join"), room: roomName, stockistId: objectId.optional() }),
  z.object({ type: z.literal("leave"), room: roomName, stockistId: objectId.optional() }),
  z.object({ type: z.literal("ping") }),
]);
export type ServerMessage =
  | { type: "authed" }
  | { type: "joined"; room: string; key: string; stockistId?: string }
  | { type: "left"; room: string }
  | { type: "pong" }
  | { type: "chat:message"; room: string; message: unknown }
  | { type: "error"; code: string; message: string; room?: string };

export const demandRoom = (supplierDemandId: unknown) => `demand:${String(supplierDemandId)}`;
export const urgentRoom = (requestId: unknown) => `urgent:${String(requestId)}`;

// ---- state ----------------------------------------------------------------------------------------------------
interface Conn {
  ws: WebSocket;
  alive: boolean;
  user?: AuthPrincipal;
  /** requested room (+stockist) -> canonical room key */
  joined: Map<string, string>;
  expiry?: NodeJS.Timeout;
  frames: number;
  windowStart: number;
  /** Set while this socket still counts against its IP's pre-auth budget. */
  unauthIp?: string;
}
const conns = new Map<WebSocket, Conn>();
const rooms = new Map<string, Set<Conn>>();
const byUser = new Map<string, Set<Conn>>();

const MAX_ROOMS_PER_SOCKET = 20;
const MAX_SOCKETS_PER_USER = 5;
const HEARTBEAT_MS = 30_000;
const PONG_GRACE_MS = 10_000;
const MAX_UNAUTH_PER_IP = 20; // sockets that have connected but not yet authenticated, per client IP
const unauthByIp = new Map<string, number>();
const releaseUnauth = (c: Conn) => {
  if (!c.unauthIp) return;
  const n = (unauthByIp.get(c.unauthIp) ?? 1) - 1;
  if (n <= 0) unauthByIp.delete(c.unauthIp); else unauthByIp.set(c.unauthIp, n);
  c.unauthIp = undefined;
};
/** Behind Render's proxy the client is the last X-Forwarded-For entry (the same trust as Express's `trust proxy: 1`). */
const clientIp = (req: IncomingMessage) =>
  (isProd ? String(req.headers["x-forwarded-for"] ?? "").split(",").pop()?.trim() : "") || req.socket.remoteAddress || "unknown";
const MAX_FRAMES_PER_10S = 60; // each join hits the DB; a legitimate client sends a handful

const send = (ws: WebSocket, m: ServerMessage) => {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m));
};
const joinKey = (room: string, stockistId?: string) => `${room}|${stockistId ?? ""}`;

/** Removes `c` from a room and, if this was the user's last socket in it on this instance, tells Redis they left. */
function removeFromRoom(c: Conn, key: string) {
  const set = rooms.get(key);
  set?.delete(c);
  if (set && set.size === 0) rooms.delete(key);
  const uid = c.user && String(c.user._id);
  if (uid && ![...(set ?? [])].some((o) => String(o.user?._id) === uid)) markAbsent(key, uid);
}

function leaveAll(c: Conn) {
  for (const key of new Set(c.joined.values())) removeFromRoom(c, key);
  c.joined.clear();
}

function drop(c: Conn) {
  leaveAll(c);
  clearTimeout(c.expiry);
  conns.delete(c.ws);
  if (c.user) {
    const set = byUser.get(String(c.user._id));
    set?.delete(c);
    if (set && set.size === 0) byUser.delete(String(c.user._id));
  }
}

// ---- public API -----------------------------------------------------------------------------------------------
const localBroadcast = (room: string, payload: unknown) => {
  const set = rooms.get(room);
  if (!set) return;
  const data = JSON.stringify(payload);
  for (const c of set) if (c.ws.readyState === WebSocket.OPEN) c.ws.send(data);
};
const localSendToUser = (userId: string, payload: unknown) => {
  const data = JSON.stringify(payload);
  for (const c of byUser.get(userId) ?? []) if (c.ws.readyState === WebSocket.OPEN) c.ws.send(data);
};
const localDisconnect = (userId: string) => {
  for (const c of [...(byUser.get(userId) ?? [])]) c.ws.close(4001, "account_deleted");
};

/** What another instance asked us to do for its sockets' counterparts on this one. */
const deliverFromBus = (m: BusMessage) => {
  if (m.kind === "room") localBroadcast(m.room, m.payload);
  else if (m.kind === "user") localSendToUser(m.userId, m.payload);
  else localDisconnect(m.userId);
};

/** Sends to every socket in a room (canonical key), on every instance. */
export function broadcastToRoom(room: string, payload: ServerMessage) {
  localBroadcast(room, payload);
  publish({ kind: "room", room, payload });
}

/** True if any of the user's sockets, on any instance, is in the room (they are looking at the chat, so a push would be noise). */
export async function isUserInRoom(userId: unknown, room: string): Promise<boolean> {
  for (const c of rooms.get(room) ?? []) if (String(c.user?._id) === String(userId)) return true;
  return isPresentElsewhere(room, String(userId));
}

/** Closes every socket of a user (account deleted): the app sees 4001, fails to refresh, and signs out. */
export function disconnectUser(userId: string) {
  localDisconnect(userId);
  publish({ kind: "disconnect", userId });
}

/** Sends to every socket of one user, on every instance. */
export function sendToUser(userId: string, payload: ServerMessage) {
  localSendToUser(userId, payload);
  publish({ kind: "user", userId, payload });
}

// ---- handlers -------------------------------------------------------------------------------------------------
async function authenticateSocket(c: Conn, token: string) {
  const p = verifyAccessToken(token); // throws on bad signature / expired: same secret and checks as REST
  const account = await findAccountById(p.role, p.userId);
  if (!account) throw new Error("account_missing");
  if (checkApproval(p.role, account)) throw new Error("not_approved");
  c.user = toPrincipal(account, p.role);

  const mine = byUser.get(String(c.user._id)) ?? new Set<Conn>();
  byUser.set(String(c.user._id), mine);
  mine.add(c);
  // a socket must not outlive its access token: the client refreshes and reconnects (same bound as REST)
  const exp = (jwt.decode(token) as { exp?: number } | null)?.exp;
  if (exp) c.expiry = setTimeout(() => c.ws.close(4001, "token_expired"), Math.max(0, exp * 1000 - Date.now()));
  while (mine.size > MAX_SOCKETS_PER_USER) {
    const oldest = mine.values().next().value as Conn; // Set keeps insertion order
    mine.delete(oldest);
    oldest.ws.close(4009, "replaced");
  }
  releaseUnauth(c);
  send(c.ws, { type: "authed" });
}

async function join(c: Conn, room: string, stockistId?: string) {
  const u = c.user!;
  // Same rules as REST, including the subscription gate (trial over / unpaid = no chat), re-checked at every join.
  const account = await findAccountById(u.role, String(u._id));
  if (!account) throw new HttpError(401, "Account no longer exists", "account_missing");
  const denial = await checkSubscription(u.role, account);
  if (denial) throw new HttpError(403, denial.message, denial.code);

  const [kind, id] = room.split(":") as ["demand" | "urgent", string];
  const key = kind === "demand" ? demandRoom((await resolveDemandThread(u, id, stockistId, false))._id) : urgentRoom((await loadUrgentThread(u, id, false))._id);

  const mine = joinKey(room, stockistId);
  if (!c.joined.has(mine) && c.joined.size >= MAX_ROOMS_PER_SOCKET) throw new HttpError(429, "Too many open chats", "too_many_rooms");
  c.joined.set(mine, key);
  const set = rooms.get(key) ?? new Set<Conn>();
  rooms.set(key, set);
  set.add(c);
  markPresent(key, String(u._id));
  send(c.ws, { type: "joined", room, key, ...(stockistId && { stockistId }) });
}

function leave(c: Conn, room: string, stockistId?: string) {
  const mine = joinKey(room, stockistId);
  const key = c.joined.get(mine);
  if (!key) return;
  c.joined.delete(mine);
  if (![...c.joined.values()].includes(key)) removeFromRoom(c, key);
  send(c.ws, { type: "left", room });
}

async function onMessage(c: Conn, raw: string) {
  let msg: z.infer<typeof clientMessage>;
  try {
    msg = clientMessage.parse(JSON.parse(raw));
  } catch {
    return send(c.ws, { type: "error", code: "bad_message", message: "Malformed message" });
  }
  if (msg.type === "ping") return send(c.ws, { type: "pong" });
  if (msg.type === "auth") {
    if (c.user) return; // already authenticated: ignore, never switch identity mid-socket
    try {
      await authenticateSocket(c, msg.token);
    } catch {
      c.ws.close(4001, "auth_failed"); // deliberately no detail about why
    }
    return;
  }
  if (!c.user) return c.ws.close(4001, "auth_required");
  try {
    if (msg.type === "join") await join(c, msg.room, msg.stockistId);
    else leave(c, msg.room, msg.stockistId);
  } catch (e) {
    if (e instanceof HttpError) return send(c.ws, { type: "error", code: e.code ?? "error", message: e.message, room: msg.room });
    throw e;
  }
}

// ---- server ---------------------------------------------------------------------------------------------------
export interface WsOptions {
  authTimeoutMs?: number;
  heartbeatMs?: number;
  pongGraceMs?: number;
}

let wss: WebSocketServer | undefined;
let heartbeat: NodeJS.Timeout | undefined;

export function initWebSocket(server: Server, opts: WsOptions = {}) {
  const authTimeout = opts.authTimeoutMs ?? 5_000;
  const allowed = new Set(env.FRONTEND_URL.split(",").map((s) => s.trim().replace(/\/+$/, "")).filter(Boolean));
  wss = new WebSocketServer({
    server,
    path: "/ws",
    maxPayload: 8 * 1024, // auth + join frames are tiny
    // Native apps send no Origin. A browser Origin must be one of ours in production (same rule as CORS).
    verifyClient: ({ origin }: { origin: string; req: IncomingMessage }) => !origin || !isProd || allowed.has(origin),
  });

  wss.on("connection", (ws, req) => {
    // The Express rate limiters do not see WebSockets: cap how many unauthenticated sockets one IP can hold open.
    const ip = clientIp(req);
    if ((unauthByIp.get(ip) ?? 0) >= MAX_UNAUTH_PER_IP) return void ws.close(1013, "try_again_later");
    unauthByIp.set(ip, (unauthByIp.get(ip) ?? 0) + 1);
    const c: Conn = { ws, alive: true, joined: new Map(), frames: 0, windowStart: Date.now(), unauthIp: ip };
    conns.set(ws, c);
    const timer = setTimeout(() => { if (!c.user) ws.close(4008, "auth_timeout"); }, authTimeout);
    ws.on("pong", () => { c.alive = true; });
    ws.on("message", (data, isBinary) => {
      if (isBinary) return ws.close(1003, "text only");
      if (Date.now() - c.windowStart > 10_000) { c.windowStart = Date.now(); c.frames = 0; }
      if (++c.frames > MAX_FRAMES_PER_10S) return ws.close(1008, "rate_limited");
      onMessage(c, data.toString()).catch((e: unknown) => {
        captureException(e);
        send(ws, { type: "error", code: "internal_error", message: "Something went wrong" });
      });
    });
    ws.on("error", () => ws.terminate());
    ws.on("close", () => { clearTimeout(timer); releaseUnauth(c); drop(c); });
  });

  // Protocol-level ping every 30s; whoever has not answered 10s later is dead (phone left the network, app killed).
  startBus(deliverFromBus); // no-op without Redis
  heartbeat = setInterval(() => {
    // keep this instance's presence entries alive (they expire after 90 s so a crashed instance cannot linger)
    for (const [room, set] of rooms) for (const uid of new Set([...set].map((c) => String(c.user?._id)))) markPresent(room, uid);
    for (const c of conns.values()) {
      c.alive = false;
      c.ws.ping();
      setTimeout(() => { if (!c.alive) c.ws.terminate(); }, opts.pongGraceMs ?? PONG_GRACE_MS).unref();
    }
  }, opts.heartbeatMs ?? HEARTBEAT_MS);
  heartbeat.unref();
  return wss;
}

/** For graceful shutdown: server.close() would otherwise wait on open sockets until the force-exit timer. */
export function closeWebSocket() {
  stopBus();
  clearInterval(heartbeat);
  for (const c of conns.values()) c.ws.close(1001, "server_shutdown");
  wss?.close();
}
