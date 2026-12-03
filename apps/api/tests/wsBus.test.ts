import type { AddressInfo } from "node:net";
import { createServer, type Server } from "node:http";
import WebSocket from "ws";
import { __setRedisForTests } from "../src/config/redis.js";
import { __setPushTransportForTests } from "../src/services/pushService.js";
import { instanceId } from "../src/services/wsBus.js";
import { closeWebSocket, initWebSocket, isUserInRoom } from "../src/services/wsManager.js";
import { M, check, client, loadApp, mk, startDb, stopDb, token } from "./helpers.js";

/** In-memory stand-in for Redis pub/sub + sorted sets: every subscriber (including the publisher's own) gets every message. */
class Bus { subs: FakeSub[] = []; log: Record<string, unknown>[] = []; deliver(channel: string, raw: string) { this.subs.forEach((s) => s.channel === channel && s.handlers.forEach((h) => h(channel, raw))); } }
class FakeSub {
  channel = ""; handlers: ((c: string, m: string) => void)[] = []; closed = false;
  constructor(private bus: Bus) { bus.subs.push(this); }
  on(ev: string, cb: (...a: never[]) => void) { if (ev === "message") this.handlers.push(cb as never); return this; }
  async subscribe(ch: string) { this.channel = ch; }
  async unsubscribe() { this.channel = ""; }
  disconnect() { this.closed = true; this.bus.subs = this.bus.subs.filter((s) => s !== this); }
}
class FakeRedis {
  zsets = new Map<string, Map<string, number>>();
  broken = false;
  constructor(public bus: Bus) {}
  private guard() { if (this.broken) throw new Error("ECONNREFUSED"); }
  duplicate() { return new FakeSub(this.bus); }
  async publish(ch: string, raw: string) { this.guard(); this.bus.log.push(JSON.parse(raw)); this.bus.deliver(ch, raw); return 1; }
  async zadd(k: string, score: number, member: string) { this.guard(); (this.zsets.get(k) ?? this.zsets.set(k, new Map()).get(k)!).set(member, score); return 1; }
  async expire() { this.guard(); return 1; }
  async zrem(k: string, member: string) { this.guard(); this.zsets.get(k)?.delete(member); return 1; }
  async zrangebyscore(k: string, min: number) { this.guard(); return [...(this.zsets.get(k) ?? [])].filter(([, s]) => s >= min).map(([m]) => m); }
}

let server: Server, url: string, api: ReturnType<typeof client>;
let redis: FakeRedis, bus: Bus;
let T: Record<string, string>;
let demandId: string, sd1: string, s1Id: string, o1Id: string;

beforeAll(async () => {
  await startDb();
  bus = new Bus();
  redis = new FakeRedis(bus);
  __setRedisForTests(redis); // BEFORE the socket server starts: it subscribes on init
  const app = await loadApp();
  api = client(app);
  server = createServer(app);
  initWebSocket(server, { authTimeoutMs: 1000 });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  url = `ws://127.0.0.1:${(server.address() as AddressInfo).port}/ws`;
  const o1 = await mk.owner("o1@x.com");
  const s1 = await mk.stockist("s1@x.com", { medicines: ["Dolo"] });
  o1Id = String(o1._id); s1Id = String(s1._id);
  T = { o1: await token(app, "o1@x.com"), s1: await token(app, "s1@x.com", "stockist") };
  const d = await api("post", "/demand", T.o1, { lines: [{ name: "Dolo", qty: 1 }] });
  demandId = d.body.data.demand._id;
  sd1 = d.body.data.supplierDemands.find((x: { stockistId: string }) => x.stockistId === s1Id)._id;
});
afterAll(async () => {
  closeWebSocket();
  __setRedisForTests(undefined);
  __setPushTransportForTests(undefined);
  await new Promise((r) => server.close(r));
  await stopDb();
});

function connect() {
  const ws = new WebSocket(url);
  const inbox: Record<string, unknown>[] = [];
  const waiters: { type: string; res: (m: Record<string, unknown>) => void }[] = [];
  ws.on("message", (d) => {
    const m = JSON.parse(d.toString()) as Record<string, unknown>;
    inbox.push(m);
    const i = waiters.findIndex((w) => w.type === m.type);
    if (i >= 0) waiters.splice(i, 1)[0]!.res(m);
  });
  const closed = new Promise<{ code: number }>((r) => ws.on("close", (code) => r({ code })));
  const next = (type: string, ms = 2000) => new Promise<Record<string, unknown>>((res, rej) => {
    const hit = inbox.find((m) => m.type === type);
    if (hit) { inbox.splice(inbox.indexOf(hit), 1); return res(hit); }
    const t = setTimeout(() => rej(new Error(`timeout waiting for "${type}"; got ${JSON.stringify(inbox)}`)), ms);
    waiters.push({ type, res: (m) => { clearTimeout(t); inbox.splice(inbox.indexOf(m), 1); res(m); } });
  });
  const count = (type: string) => inbox.filter((m) => m.type === type).length;
  const opened = new Promise<void>((r) => ws.on("open", () => r()));
  return { ws, closed, next, count, opened, send: (m: object) => ws.send(JSON.stringify(m)) };
}
async function joined(tk: string, room: string, stockistId?: string) {
  const c = connect();
  await c.opened;
  c.send({ type: "auth", token: tk });
  await c.next("authed");
  c.send({ type: "join", room, ...(stockistId && { stockistId }) });
  await c.next("joined");
  return c;
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const room = () => `demand:${demandId}`;
const roomKey = () => `demand:${sd1}`;
const remoteMsg = (m: object) => bus.deliver("ws:bus", JSON.stringify({ origin: "another-instance", ...m }));

describe("WebSocket across instances (Redis bus)", () => {
  it("a local broadcast is delivered once locally AND published for other instances; our own echo is ignored", async () => {
    bus.log.length = 0;
    const s = await joined(T.s1!, room());
    await api("post", `/demand/${demandId}/messages`, T.o1, { text: "hello from A", stockistId: s1Id });
    await s.next("chat:message");
    await wait(150); // give the bus time to echo our own publish back to us
    check("delivered exactly once (the echo of our own publish is dropped)", s.count("chat:message") === 0);
    const pub = bus.log.find((m) => m.kind === "room" && m.room === roomKey());
    check("published for other instances, tagged with this instance id", !!pub && pub.origin === instanceId && (pub.payload as { type: string }).type === "chat:message", bus.log);
    s.ws.close();
  });

  it("a broadcast published by ANOTHER instance reaches this instance's sockets in that room only", async () => {
    const s = await joined(T.s1!, room());
    const outsider = connect(); await outsider.opened; outsider.send({ type: "auth", token: T.o1 }); await outsider.next("authed"); // authed but not in the room
    remoteMsg({ kind: "room", room: roomKey(), payload: { type: "chat:message", room: roomKey(), message: { text: "from B" } } });
    const m = await s.next("chat:message");
    check("delivered", (m.message as { text: string }).text === "from B");
    await wait(150);
    check("a socket that is not in the room gets nothing", outsider.count("chat:message") === 0);
    s.ws.close(); outsider.ws.close();
  });

  it("user-targeted messages and account-deletion disconnects from another instance apply here", async () => {
    const s = await joined(T.s1!, room());
    remoteMsg({ kind: "user", userId: s1Id, payload: { type: "pong" } });
    check("user message delivered", (await s.next("pong")).type === "pong");
    remoteMsg({ kind: "disconnect", userId: s1Id });
    check("socket closed with 4001 (the app signs out)", (await s.closed).code === 4001);
  });

  it("malformed bus traffic is ignored", async () => {
    const s = await joined(T.s1!, room());
    bus.deliver("ws:bus", "{not json");
    bus.deliver("ws:bus", JSON.stringify({ kind: "room", room: roomKey(), payload: { type: "pong" } })); // no origin: not ours, still valid
    await s.next("pong");
    check("still connected", s.ws.readyState === WebSocket.OPEN);
    s.ws.close();
  });
});

describe("presence across instances (skips a redundant push)", () => {
  it("join marks this instance present, leave removes it; stale or own entries do not count as 'elsewhere'", async () => {
    const key = `ws:in:${roomKey()}:${s1Id}`;
    const s = await joined(T.s1!, room());
    check("presence written with this instance id", redis.zsets.get(key)?.has(instanceId) === true);
    check("local socket: in the room", (await isUserInRoom(s1Id, roomKey())) === true);
    s.send({ type: "leave", room: room() });
    await s.next("left");
    await wait(50);
    check("presence removed on leave", redis.zsets.get(key)?.has(instanceId) !== true);
    check("not in the room now", (await isUserInRoom(s1Id, roomKey())) === false);

    redis.zsets.set(key, new Map([["instance-B", Date.now() + 60_000]]));
    check("a live entry from ANOTHER instance counts", (await isUserInRoom(s1Id, roomKey())) === true);
    redis.zsets.set(key, new Map([["instance-B", Date.now() - 1000]]));
    check("an expired entry (that instance died) does not", (await isUserInRoom(s1Id, roomKey())) === false);
    redis.zsets.set(key, new Map([[instanceId, Date.now() + 60_000]]));
    check("our own stale entry does not count (local state is the truth for us)", (await isUserInRoom(s1Id, roomKey())) === false);
    s.ws.close();
  });

  it("a user watching the chat on another instance gets no push; once they are gone, they do", async () => {
    const pushes: string[] = [];
    __setPushTransportForTests({ chunkPushNotifications: (m) => [m], sendPushNotificationsAsync: async (m) => { pushes.push(...m.map((x) => String(x.body))); return m.map(() => ({ status: "ok" as const, id: "t" })); } });
    await M.Stockist.updateOne({ _id: s1Id }, { pushTokens: ["ExponentPushToken[abcdefghijklmnopqrstuv]"] });
    redis.zsets.set(`ws:in:${roomKey()}:${s1Id}`, new Map([["instance-B", Date.now() + 60_000]])); // s1 has the chat open on instance B
    await api("post", `/demand/${demandId}/messages`, T.o1, { text: "seen elsewhere", stockistId: s1Id });
    await wait(300);
    check("no push (they are looking at it)", pushes.length === 0, pushes);
    redis.zsets.clear();
    await api("post", `/demand/${demandId}/messages`, T.o1, { text: "nobody watching", stockistId: s1Id });
    await wait(300);
    check("push once nobody has it open", pushes.join() === "nobody watching", pushes);
  });
});

describe("Redis trouble never breaks chat", () => {
  it("when publishing and presence lookups fail, local delivery and local presence still work and nothing throws", async () => {
    const s = await joined(T.s1!, room());
    redis.broken = true;
    const r = await api("post", `/demand/${demandId}/messages`, T.o1, { text: "redis is down", stockistId: s1Id });
    check("REST send still succeeds", r.status === 201, r.body);
    check("the local socket still got it", ((await s.next("chat:message")).message as { text: string }).text === "redis is down");
    check("presence: local still true, elsewhere falls back to false", (await isUserInRoom(s1Id, roomKey())) === true && (await isUserInRoom(o1Id, roomKey())) === false);
    redis.broken = false;
    s.ws.close();
  });
});
