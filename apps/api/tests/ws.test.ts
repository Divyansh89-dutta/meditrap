import type { AddressInfo } from "node:net";
import { createServer, type Server } from "node:http";
import jwt from "jsonwebtoken";
import WebSocket from "ws";
import { M, check, client, loadApp, mk, startDb, stopDb, token } from "./helpers.js";
import { closeWebSocket, initWebSocket } from "../src/services/wsManager.js";
import { __setFetchForTests } from "../src/services/billingService.js";
import { __setPushTransportForTests } from "../src/services/pushService.js";

let server: Server, url: string, api: ReturnType<typeof client>;
let T: Record<string, string>;
let demandId: string, sd1: string, sd2: string, s1Id: string, s2Id: string;

beforeAll(async () => {
  await startDb();
  const app = await loadApp();
  api = client(app);
  server = createServer(app);
  initWebSocket(server, { authTimeoutMs: 300 });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  url = `ws://127.0.0.1:${(server.address() as AddressInfo).port}/ws`;

  await mk.admin("admin@x.com");
  await mk.owner("o1@x.com");
  await mk.owner("o2@x.com");
  await mk.owner("late@x.com", mk.expiredTrial);
  const s1 = await mk.stockist("s1@x.com", { medicines: ["Dolo"] });
  const s2 = await mk.stockist("s2@x.com", { medicines: ["Crocin"] });
  await mk.stockist("s3@x.com", { medicines: ["Nothing"] });
  await mk.purchaser("p1@x.com");
  await mk.purchaser("p2@x.com");
  s1Id = String(s1._id); s2Id = String(s2._id);
  T = {};
  for (const [k, e, r] of [["admin", "admin@x.com", "admin"], ["o1", "o1@x.com", "medical_owner"], ["o2", "o2@x.com", "medical_owner"], ["late", "late@x.com", "medical_owner"],
    ["s1", "s1@x.com", "stockist"], ["s2", "s2@x.com", "stockist"], ["s3", "s3@x.com", "stockist"], ["p1", "p1@x.com", "purchaser"], ["p2", "p2@x.com", "purchaser"]] as const) {
    T[k] = await token(app, e, r).catch(() => "");
  }
  const d = await api("post", "/demand", T.o1, { lines: [{ name: "Dolo", qty: 1 }, { name: "Crocin", qty: 1 }] });
  demandId = d.body.data.demand._id;
  const slice = (id: string) => d.body.data.supplierDemands.find((x: { stockistId: string }) => x.stockistId === id)._id;
  sd1 = slice(s1Id); sd2 = slice(s2Id);
});
afterAll(async () => {
  closeWebSocket();
  await new Promise((r) => server.close(r));
  await stopDb();
});

/** A test client that records everything the server sends. */
function connect(opts: ConstructorParameters<typeof WebSocket>[2] = {}) {
  const ws = new WebSocket(url, opts);
  const inbox: Record<string, unknown>[] = [];
  const waiters: { type: string; res: (m: Record<string, unknown>) => void }[] = [];
  ws.on("message", (d) => {
    const m = JSON.parse(d.toString()) as Record<string, unknown>;
    inbox.push(m);
    const i = waiters.findIndex((w) => w.type === m.type);
    if (i >= 0) waiters.splice(i, 1)[0]!.res(m);
  });
  const closed = new Promise<{ code: number; reason: string }>((r) => ws.on("close", (code, reason) => r({ code, reason: reason.toString() })));
  const opened = new Promise<void>((r) => ws.on("open", () => r()));
  const next = (type: string, ms = 3000) =>
    new Promise<Record<string, unknown>>((res, rej) => {
      const hit = inbox.find((m) => m.type === type);
      if (hit) { inbox.splice(inbox.indexOf(hit), 1); return res(hit); }
      const t = setTimeout(() => rej(new Error(`timeout waiting for "${type}"; got ${JSON.stringify(inbox)}`)), ms);
      waiters.push({ type, res: (m) => { clearTimeout(t); inbox.splice(inbox.indexOf(m), 1); res(m); } });
    });
  const send = (m: object) => ws.send(JSON.stringify(m));
  /** Resolves true if nothing of this type arrives within `ms`. */
  const silent = async (type: string, ms = 400) => { await new Promise((r) => setTimeout(r, ms)); return !inbox.some((m) => m.type === type); };
  return { ws, inbox, opened, closed, next, send, silent };
}
async function authed(tk: string) {
  const c = connect();
  await c.opened;
  c.send({ type: "auth", token: tk });
  await c.next("authed");
  return c;
}

describe("connection and auth", () => {
  it("closes 4008 if no auth frame arrives in time", async () => {
    const c = connect();
    check("4008", (await c.closed).code === 4008);
  });
  it("closes 4001 for a bad token, an unauthenticated join, and a refresh token used as an access token", async () => {
    const a = connect(); await a.opened; a.send({ type: "auth", token: "not.a.jwt.at-all" });
    check("garbage token", (await a.closed).code === 4001);
    const b = connect(); await b.opened; b.send({ type: "join", room: `demand:${demandId}` });
    check("join before auth", (await b.closed).code === 4001);
    const login = await api("post", "/auth/login", undefined, { email: "o1@x.com", password: "Passw0rd!x", role: "medical_owner" });
    const c = connect(); await c.opened; c.send({ type: "auth", token: login.body.refreshToken });
    check("refresh token", (await c.closed).code === 4001);
  });
  it("a valid token authenticates; ping gets pong; junk gets an error, not a crash", async () => {
    const c = await authed(T.o1!);
    c.send({ type: "ping" });
    check("pong", (await c.next("pong")).type === "pong");
    c.ws.send("{not json");
    c.send({ type: "join", room: "demand:xyz" });
    check("bad frames → errors", (await c.next("error")).code === "bad_message");
    c.send({ type: "ping" });
    check("still alive afterwards", (await c.next("pong")).type === "pong");
    c.ws.close();
  });
  it("identity cannot be swapped mid-socket", async () => {
    const c = await authed(T.o1!);
    c.send({ type: "auth", token: T.o2 });
    c.send({ type: "join", room: `demand:${demandId}`, stockistId: s1Id });
    check("still o1 (o2 would get an error)", (await c.next("joined")).type === "joined");
    c.ws.close();
  });
  it("the socket closes 4001 when its access token expires (so the app refreshes)", async () => {
    const real = jwt.decode(T.o1!) as Record<string, unknown>;
    const short = jwt.sign({ userId: real.userId, email: real.email, role: real.role }, process.env.JWT_ACCESS_SECRET!, { expiresIn: 1 });
    const c = await authed(short);
    const t0 = Date.now();
    const r = await c.closed;
    check("4001 token_expired within ~2s", r.code === 4001 && r.reason === "token_expired" && Date.now() - t0 < 3000, r);
  });
  it("terminates sockets that stop answering heartbeats", async () => {
    closeWebSocket();
    initWebSocket(server, { authTimeoutMs: 300, heartbeatMs: 150, pongGraceMs: 100 });
    const dead = connect({ autoPong: false }); // never answers server pings
    await dead.opened;
    const live = await authed(T.o1!);
    check("dead one is dropped", (await Promise.race([dead.closed, new Promise<null>((r) => setTimeout(() => r(null), 2000))])) !== null);
    check("live one survives", live.ws.readyState === WebSocket.OPEN);
    live.ws.close();
    closeWebSocket();
    initWebSocket(server, { authTimeoutMs: 300 });
  });
});

describe("abuse limits", () => {
  it("one IP cannot hold more than 20 unauthenticated sockets open; authenticating frees a slot", async () => {
    closeWebSocket();
    initWebSocket(server, { authTimeoutMs: 5_000 }); // long enough that the idle sockets stay open
    const idle = Array.from({ length: 20 }, () => connect());
    await Promise.all(idle.map((c) => c.opened));
    const extra = connect();
    check("the 21st is turned away (1013)", (await extra.closed).code === 1013);
    idle[0]!.send({ type: "auth", token: T.o1 });
    await idle[0]!.next("authed");
    const again = connect();
    await again.opened;
    again.send({ type: "auth", token: T.o2 });
    check("a slot was freed by authenticating", (await again.next("authed")).type === "authed");
    for (const c of [...idle, again]) c.ws.close();
    await Promise.all(idle.map((c) => c.closed));
    closeWebSocket();
    initWebSocket(server, { authTimeoutMs: 300 });
  });

  it("deleting an account closes its live sockets, deletes its data, and the RevenueCat record", async () => {
    const calls: { url: string; method?: string }[] = [];
    __setFetchForTests((async (url: string, init?: { method?: string }) => { calls.push({ url: String(url), method: init?.method }); return { ok: true, status: 200 }; }) as never);
    const owner = await mk.owner("goner@x.com");
    const staff = await M.Staff.create({ fullName: "Worker One", contact: "9999999999", email: "worker@x.com", password: "x".repeat(20), image: "a/b.jpg", aadharCard: "c/d.jpg", workForType: "medical", workForId: owner._id, workForName: "Pharma", approvalStatus: "approved", approved: true });
    await M.PurchaseCardRequest.create({ requester: owner._id, stockists: [] });
    const tk = await token(await loadApp(), "goner@x.com");
    const c = await authed(tk);
    const r = await api("delete", "/user/account", tk, { password: "Passw0rd!x" });
    check("deleted", r.status === 200, r.body);
    check("its live socket was closed with 4001 (the app signs out)", (await c.closed).code === 4001);
    check("RevenueCat record deleted by app user id", calls.some((x) => x.method === "DELETE" && x.url.includes(`user%3A${owner._id}`)), calls);
    check("its card request is gone", (await M.PurchaseCardRequest.countDocuments({ requester: owner._id })) === 0);
    check("its staff were declined", (await M.Staff.findById(staff._id))?.approvalStatus === "declined");
  });
});

describe("rooms and access (same rules as REST)", () => {
  const join = async (tk: string, room: string, stockistId?: string) => {
    const c = await authed(tk);
    c.send({ type: "join", room, ...(stockistId ? { stockistId } : {}) });
    const r = await Promise.race([c.next("joined"), c.next("error")]);
    return { c, r };
  };
  it("demand thread: owner (with stockistId) and that stockist may join; everyone else is refused", async () => {
    const room = `demand:${demandId}`;
    const ok1 = await join(T.o1!, room, s1Id);
    check("owner joins thread 1", ok1.r.type === "joined" && ok1.r.key === `demand:${sd1}`, ok1.r);
    const ok2 = await join(T.s1!, room);
    check("stockist 1 joins its thread", ok2.r.type === "joined" && ok2.r.key === `demand:${sd1}`, ok2.r);
    check("admin may read", (await join(T.admin!, room, s1Id)).r.type === "joined");
    check("owner without stockistId", (await join(T.o1!, room)).r.code === "bad_request");
    check("other owner", (await join(T.o2!, room, s1Id)).r.type === "error");
    check("stockist not on this demand", (await join(T.s3!, room)).r.type === "error");
    check("purchaser", (await join(T.p1!, room, s1Id)).r.type === "error");
    for (const x of [ok1.c, ok2.c]) x.ws.close();
  });
  it("an account whose trial ended cannot join (subscription gate applies to sockets too)", async () => {
    // late@x.com owns nothing, so a refusal can only come from the gate (not 'chat not found')
    const r = await join(T.late!, `demand:${demandId}`, s1Id);
    check("refused with the payment code", r.r.type === "error" && r.r.code === "payment_required", r.r);
  });

  it("a message sent over REST reaches that thread's sockets only, including the sender's other device", async () => {
    const room = `demand:${demandId}`;
    const [o1a, o1b, s1c, s2c] = [(await join(T.o1!, room, s1Id)).c, (await join(T.o1!, room, s1Id)).c, (await join(T.s1!, room)).c, (await join(T.s2!, room)).c];
    const sent = await api("post", `/demand/${demandId}/messages`, T.o1, { text: "need 10 strips", stockistId: s1Id });
    check("REST still returns 201", sent.status === 201);
    for (const [name, c] of [["owner device A", o1a], ["owner device B", o1b], ["stockist 1", s1c]] as const) {
      const m = await c.next("chat:message");
      const msg = m.message as { _id: string; text: string };
      check(`${name} gets it`, msg.text === "need 10 strips" && msg._id === sent.body.data._id && m.room === `demand:${sd1}`, m);
    }
    check("stockist 2 (other thread of the same demand) gets nothing", await s2c.silent("chat:message"));
    const reply = await api("post", `/demand/${demandId}/messages`, T.s2, { text: "other thread" });
    check("thread 2 message reaches s2 only", reply.status === 201 && (await s2c.next("chat:message")).room === `demand:${sd2}` && (await s1c.silent("chat:message")));
    for (const c of [o1a, o1b, s1c, s2c]) c.ws.close();
  });

  it("a push is skipped while the recipient has the chat open, and sent once they leave", async () => {
    const pushes: string[] = [];
    __setPushTransportForTests({ chunkPushNotifications: (m) => [m], sendPushNotificationsAsync: async (m) => { pushes.push(...m.map((x) => String(x.body))); return m.map(() => ({ status: "ok" as const, id: "t" })); } });
    await M.Stockist.updateOne({ email: "s1@x.com" }, { pushTokens: ["ExponentPushToken[abcdefghijklmnopqrstuv]"] });
    const room = `demand:${demandId}`;
    const s = (await join(T.s1!, room)).c;
    await api("post", `/demand/${demandId}/messages`, T.o1, { text: "while watching", stockistId: s1Id });
    await s.next("chat:message");
    await new Promise((r) => setTimeout(r, 200));
    check("no push: the socket delivered it", pushes.length === 0, pushes);
    s.send({ type: "leave", room });
    await s.next("left");
    await api("post", `/demand/${demandId}/messages`, T.o1, { text: "after leaving", stockistId: s1Id });
    await new Promise((r) => setTimeout(r, 300));
    check("push once they are away", pushes.join() === "after leaving", pushes);
    s.ws.close();
    __setPushTransportForTests(undefined);
  });

  it("status changes (system messages) are pushed too", async () => {
    const o = (await join(T.o1!, `demand:${demandId}`, s1Id)).c;
    await api("patch", `/demand/supplier/${sd1}/status`, T.s1, { status: "accepted" });
    const m = await o.next("chat:message");
    check("system message", (m.message as { senderRole: string }).senderRole === "system", m);
    o.ws.close();
  });

  it("leave stops delivery; closing a socket removes it from its rooms", async () => {
    const room = `demand:${demandId}`;
    const s = (await join(T.s1!, room)).c;
    s.send({ type: "leave", room });
    await s.next("left");
    await api("post", `/demand/${demandId}/messages`, T.o1, { text: "after leave", stockistId: s1Id });
    check("nothing after leave", await s.silent("chat:message"));
    s.ws.close();
    await s.closed;
    const r = await api("post", `/demand/${demandId}/messages`, T.o1, { text: "after close", stockistId: s1Id });
    check("sending with no sockets is fine", r.status === 201);
  });

  it("urgent chat: requester and acceptor only", async () => {
    const u = await api("post", "/urgent-request", T.o1, { items: [{ name: "Insulin", quantity: 1 }] });
    const id = u.body.data._id;
    check("not a participant yet", (await join(T.p1!, `urgent:${id}`)).r.type === "error");
    await api("patch", `/urgent-request/${id}/accept`, T.p1);
    const o = await join(T.o1!, `urgent:${id}`);
    const p = await join(T.p1!, `urgent:${id}`);
    check("requester + acceptor join", o.r.type === "joined" && p.r.type === "joined" && o.r.key === `urgent:${id}`, [o.r, p.r]);
    check("other purchaser refused", (await join(T.p2!, `urgent:${id}`)).r.type === "error");
    await api("post", `/urgent-request/${id}/messages`, T.p1, { text: "on my way" });
    check("requester receives it live", ((await o.c.next("chat:message")).message as { text: string }).text === "on my way");
    o.c.ws.close(); p.c.ws.close();
  });
});
