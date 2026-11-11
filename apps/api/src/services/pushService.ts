import { Expo, type ExpoPushMessage, type ExpoPushReceipt, type ExpoPushTicket } from "expo-server-sdk";
import type { FilterQuery, Model } from "mongoose";
import { PushTicket } from "../models/PushTicket.js";
import { env } from "../config/env.js";
import { captureException } from "../config/sentry.js";
import { Purchaser } from "../models/Purchaser.js";
import { Staff } from "../models/Staff.js";
import { Stockist } from "../models/Stockist.js";
import { User } from "../models/User.js";
import type { Role } from "../models/roles.js";

/**
 * Push notifications through Expo's push service (it talks to FCM and APNs for us). Best effort by design: nothing here
 * throws or blocks a request, so a push outage can never fail a chat message or an approval.
 *
 * `data` contract with the app (apps/mobile/src/features/notifications/routeForNotification.ts):
 *   { type: "demand" | "urgent" | "announcement" | "payment" | "account", id?: <24-hex id> }
 */
export interface PushData { type: "demand" | "urgent" | "announcement" | "payment" | "account"; id?: string }

/** The slice of the SDK we use, so tests can swap in a fake instead of calling Expo over the network. */
interface Transport {
  chunkPushNotifications(m: ExpoPushMessage[]): ExpoPushMessage[][];
  sendPushNotificationsAsync(m: ExpoPushMessage[]): Promise<ExpoPushTicket[]>;
  chunkPushNotificationReceiptIds?(ids: string[]): string[][];
  getPushNotificationReceiptsAsync?(ids: string[]): Promise<Record<string, ExpoPushReceipt>>;
}
let transport: Transport | undefined;
export const __setPushTransportForTests = (t: Transport | undefined) => { transport = t; };
const real = new Expo(env.EXPO_ACCESS_TOKEN ? { accessToken: env.EXPO_ACCESS_TOKEN } : {});
const client = (): Transport | null => transport ?? (env.NODE_ENV === "test" ? null : real); // never hit the network from tests

const TOKEN_BATCH = 500;
type TokenModel = Model<{ pushTokens: string[] }>;
const ACCOUNT_MODEL = { medical_owner: User, admin: User, stockist: Stockist, purchaser: Purchaser, staff: Staff } as const satisfies Record<Role, unknown>;
const modelFor = (role: Role) => ACCOUNT_MODEL[role] as unknown as TokenModel; // all four account models share `pushTokens`

/** Sends one notification to many device tokens. Returns the tokens Expo says are dead (`DeviceNotRegistered`). */
export async function sendPushNotifications(tokens: string[], title: string, body: string, data?: PushData): Promise<string[]> {
  const c = client();
  const valid = [...new Set(tokens)].filter((t) => Expo.isExpoPushToken(t));
  if (!c || valid.length === 0) return [];
  const messages: ExpoPushMessage[] = valid.map((to) => ({ to, title, body, data: data as Record<string, unknown> | undefined, sound: "default", channelId: "default" }));
  const dead: string[] = [];
  for (const chunk of c.chunkPushNotifications(messages)) {
    try {
      const tickets = await c.sendPushNotificationsAsync(chunk);
      const accepted: { ticketId: string; token: string }[] = [];
      tickets.forEach((t, i) => {
        if (t.status === "ok") accepted.push({ ticketId: t.id, token: String(chunk[i]!.to) });
        else if (t.details?.error === "DeviceNotRegistered") dead.push(String(chunk[i]!.to));
        else console.warn("[push] ticket error:", t.details?.error ?? t.message);
      });
      // Remember accepted tickets: the receipt (checked later) is where a removed app is usually reported.
      if (accepted.length) await PushTicket.insertMany(accepted, { ordered: false }).catch(() => undefined);
    } catch (e) {
      console.error("[push] send failed:", e instanceof Error ? e.message : e); // one bad chunk must not drop the rest
      captureException(e);
    }
  }
  return dead;
}

/** Runs `fn` without ever throwing: for lookups that feed a push (recipient id, names). Callers do `void background(...)`. */
export const background = safely;

/** Fire-and-forget wrapper: callers do `void push(...)`. */
async function safely(fn: () => Promise<void>) {
  try { await fn(); } catch (e) {
    console.error("[push] failed:", e instanceof Error ? e.message : e);
    captureException(e);
  }
}

async function dispatch(model: TokenModel, filter: FilterQuery<{ pushTokens: string[] }>, title: string, body: string, data?: PushData) {
  const query = { ...filter, "pushTokens.0": { $exists: true } }; // only accounts that have a token
  const cursor = model.find(query).select("pushTokens").lean().cursor({ batchSize: TOKEN_BATCH });
  let batch: string[] = [];
  const flush = async () => {
    if (!batch.length) return;
    const dead = await sendPushNotifications(batch, title, body, data);
    batch = [];
    // A dead token is dead for everyone who holds it: remove it from whichever account stores it.
    if (dead.length) await model.updateMany({ pushTokens: { $in: dead } }, { $pull: { pushTokens: { $in: dead } } });
  };
  for await (const doc of cursor) {
    batch.push(...(doc as { pushTokens: string[] }).pushTokens);
    if (batch.length >= TOKEN_BATCH) await flush();
  }
  await flush();
}

/** One account (all of its devices). */
export const sendToUser = (userId: unknown, role: Role, title: string, body: string, data?: PushData) =>
  safely(() => dispatch(modelFor(role), { _id: userId, ...(role === "medical_owner" || role === "admin" ? { role } : {}) }, title, body, data));

/** Several accounts of one role. */
export const sendToUsers = (userIds: unknown[], role: Role, title: string, body: string, data?: PushData) =>
  userIds.length ? safely(() => dispatch(modelFor(role), { _id: { $in: userIds } }, title, body, data)) : Promise.resolve();

/** Everyone of a role, optionally narrowed (e.g. `{ accountStatus: "active" }`). */
export const sendToRole = (role: Role, title: string, body: string, data?: PushData, filter: FilterQuery<{ pushTokens: string[] }> = {}) =>
  safely(() => dispatch(modelFor(role), { ...filter, ...(role === "medical_owner" || role === "admin" ? { role } : {}) }, title, body, data));

/** Chat previews on a lock screen: short, single line. */
export const snippet = (text: string, max = 90) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

/** A device belongs to one account at a time: drop this token from every other account (shared phone, re-login). */
export async function detachToken(token: string, exceptId?: unknown) {
  await Promise.all(
    (["medical_owner", "stockist", "purchaser", "staff"] as const).map((r) =>
      modelFor(r).updateMany({ pushTokens: token, ...(exceptId ? { _id: { $ne: exceptId } } : {}) }, { $pull: { pushTokens: token } }),
    ),
  );
}

/**
 * Looks up the receipts of tickets older than `minAgeMs` (Expo has them after ~15 min) and deletes the tokens of
 * devices that no longer exist, so we stop pushing to uninstalled apps. Run on a timer (see server.ts).
 */
export async function checkPushReceipts(minAgeMs = 15 * 60_000): Promise<{ checked: number; removed: number }> {
  const c = client();
  if (!c?.getPushNotificationReceiptsAsync || !c.chunkPushNotificationReceiptIds) return { checked: 0, removed: 0 };
  const tickets = await PushTicket.find({ createdAt: { $lt: new Date(Date.now() - minAgeMs) } }).limit(1000).lean();
  const tokenOf = new Map(tickets.map((t) => [t.ticketId, t.token]));
  const dead = new Set<string>();
  const resolved: string[] = [];
  for (const ids of c.chunkPushNotificationReceiptIds([...tokenOf.keys()])) {
    try {
      const receipts = await c.getPushNotificationReceiptsAsync(ids);
      for (const [id, r] of Object.entries(receipts)) {
        resolved.push(id); // a receipt exists: this ticket is done, whatever it says
        if (r.status === "error" && r.details?.error === "DeviceNotRegistered") dead.add(tokenOf.get(id)!);
        else if (r.status === "error") console.warn("[push] receipt error:", r.details?.error ?? r.message);
      }
    } catch (e) {
      console.error("[push] receipt check failed:", e instanceof Error ? e.message : e);
      captureException(e);
    }
  }
  await Promise.all([...dead].map((t) => detachToken(t)));
  if (resolved.length) await PushTicket.deleteMany({ ticketId: { $in: resolved } });
  return { checked: resolved.length, removed: dead.size };
}
