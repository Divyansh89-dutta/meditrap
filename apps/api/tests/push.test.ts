import { Expo, type ExpoPushMessage, type ExpoPushReceipt, type ExpoPushTicket } from "expo-server-sdk";
import { M, check, client, loadApp, mk, startDb, stopDb, token } from "./helpers.js";
import { __setPushTransportForTests, checkPushReceipts, sendPushNotifications, sendToRole } from "../src/services/pushService.js";

let api: ReturnType<typeof client>;
let T: Record<string, string>;
const tok = (n: string) => `ExponentPushToken[${n.padEnd(22, "x")}]`;
const TK = { o1: tok("o1"), o2: tok("o2"), s1: tok("s1"), s2: tok("s2"), p1: tok("p1"), p2: tok("p2"), staff: tok("staff") };

const sent: ExpoPushMessage[] = [];
let dead = new Set<string>();
let failSending = false;
const real = new Expo();
let ticketSeq = 0;
const ticketToken = new Map<string, string>(); // ticket id -> device token, to build receipts
let receiptDead = new Set<string>(); // tokens whose receipt says DeviceNotRegistered
const fake = {
  chunkPushNotifications: (m: ExpoPushMessage[]) => real.chunkPushNotifications(m),
  sendPushNotificationsAsync: async (m: ExpoPushMessage[]): Promise<ExpoPushTicket[]> => {
    if (failSending) throw new Error("expo is down");
    sent.push(...m);
    return m.map((x) => {
      if (dead.has(String(x.to))) return { status: "error", message: "gone", details: { error: "DeviceNotRegistered" } } as ExpoPushTicket;
      const id = `tk-${++ticketSeq}`;
      ticketToken.set(id, String(x.to));
      return { status: "ok", id } as ExpoPushTicket;
    });
  },
  chunkPushNotificationReceiptIds: (ids: string[]) => [ids],
  getPushNotificationReceiptsAsync: async (ids: string[]): Promise<Record<string, ExpoPushReceipt>> =>
    Object.fromEntries(ids.filter((id) => !id.startsWith("tk-pending")).map((id) => [id, receiptDead.has(ticketToken.get(id) ?? "") ? ({ status: "error", message: "gone", details: { error: "DeviceNotRegistered" } } as ExpoPushReceipt) : ({ status: "ok" } as ExpoPushReceipt)])),
};
/** Pushes are fire-and-forget; wait until the expected number arrived (or fail with what did). */
const until = async (n: number, ms = 3000) => {
  const t0 = Date.now();
  while (sent.length < n && Date.now() - t0 < ms) await new Promise((r) => setTimeout(r, 25));
  if (sent.length < n) throw new Error(`expected ${n} pushes, got ${sent.length}: ${JSON.stringify(sent.map((s) => [s.to, s.title]))}`);
};
const quiet = async (ms = 250) => { const n = sent.length; await new Promise((r) => setTimeout(r, ms)); return sent.length === n; };
const to = (t: string) => sent.filter((s) => s.to === t);
const reset = () => { sent.length = 0; dead = new Set(); receiptDead = new Set(); failSending = false; };

let s1Id: string, s2Id: string;
beforeAll(async () => {
  await startDb();
  const app = await loadApp();
  api = client(app);
  __setPushTransportForTests(fake);
  await mk.admin("admin@x.com");
  await mk.owner("o1@x.com");
  await mk.owner("o2@x.com");
  const s1 = await mk.stockist("s1@x.com", { medicines: ["Dolo"] });
  const s2 = await mk.stockist("s2@x.com", { medicines: ["Crocin"] });
  s1Id = String(s1._id); s2Id = String(s2._id);
  await mk.purchaser("p1@x.com");
  await mk.purchaser("p2@x.com");
  await M.Purchaser.updateOne({ email: "p2@x.com" }, { accountStatus: "rejected" }); // must not get urgent pushes
  T = {};
  for (const [k, e, r] of [["admin", "admin@x.com", "admin"], ["o1", "o1@x.com", "medical_owner"], ["o2", "o2@x.com", "medical_owner"], ["s1", "s1@x.com", "stockist"], ["s2", "s2@x.com", "stockist"], ["p1", "p1@x.com", "purchaser"]] as const)
    T[k] = await token(app, e, r).catch(() => "");
  await M.User.updateOne({ email: "o1@x.com" }, { pushTokens: [TK.o1] });
  await M.User.updateOne({ email: "o2@x.com" }, { pushTokens: [TK.o2] });
  await M.Stockist.updateOne({ email: "s1@x.com" }, { pushTokens: [TK.s1] });
  await M.Stockist.updateOne({ email: "s2@x.com" }, { pushTokens: [TK.s2] });
  await M.Purchaser.updateOne({ email: "p1@x.com" }, { pushTokens: [TK.p1] });
  await M.Purchaser.updateOne({ email: "p2@x.com" }, { pushTokens: [TK.p2] });
});
afterAll(async () => { __setPushTransportForTests(undefined); await stopDb(); });
beforeEach(reset);

describe("push token endpoints", () => {
  it("validates the token, accepts an optional platform, and is authenticated", async () => {
    check("no auth", (await api("post", "/user/push-token", undefined, { token: tok("a") })).status === 401);
    check("not an Expo token", (await api("post", "/user/push-token", T.o1, { token: "fcm:abcdefghijkl" })).status === 400);
    check("valid + platform", (await api("post", "/user/push-token", T.o1, { token: tok("dev1"), platform: "ios" })).status === 200);
    check("bad platform", (await api("post", "/user/push-token", T.o1, { token: tok("dev1"), platform: "symbian" })).status === 400);
    const doc = await M.User.findOne({ email: "o1@x.com" });
    check("stored once, newest first", doc?.pushTokens[0] === tok("dev1"));
    await api("post", "/user/push-token", T.o1, { token: tok("dev1") });
    check("no duplicates", (await M.User.findOne({ email: "o1@x.com" }))!.pushTokens.filter((t) => t === tok("dev1")).length === 1);
  });
  it("a device belongs to one account: registering it elsewhere removes it from the old account", async () => {
    await api("post", "/user/push-token", T.o1, { token: tok("shared") });
    await api("post", "/user/push-token", T.s1, { token: tok("shared") });
    check("moved to the stockist", (await M.Stockist.findOne({ email: "s1@x.com" }))!.pushTokens.includes(tok("shared")) && !(await M.User.findOne({ email: "o1@x.com" }))!.pushTokens.includes(tok("shared")));
  });
  it("DELETE removes only this account's token", async () => {
    await api("post", "/user/push-token", T.o2, { token: tok("gone") });
    check("200", (await api("delete", "/user/push-token", T.o2, { token: tok("gone") })).status === 200);
    const doc = await M.User.findOne({ email: "o2@x.com" });
    check("removed, others kept", !doc!.pushTokens.includes(tok("gone")) && doc!.pushTokens.includes(TK.o2));
    check("needs auth", (await api("delete", "/user/push-token", undefined, { token: tok("gone") })).status === 401);
    await M.User.updateOne({ email: "o1@x.com" }, { pushTokens: [TK.o1] });
    await M.Stockist.updateOne({ email: "s1@x.com" }, { pushTokens: [TK.s1] });
  });
});

describe("pushService", () => {
  it("sends in chunks, ignores malformed tokens, and returns dead tokens", async () => {
    const many = Array.from({ length: 250 }, (_, i) => tok(`bulk${i}`));
    dead = new Set([many[3]!, many[200]!]);
    const bad = await sendPushNotifications([...many, "not-a-token", many[0]!], "T", "B", { type: "account" });
    check("every valid token once", sent.length === 250, sent.length);
    check("dead tokens reported (across chunks)", bad.sort().join() === [many[3]!, many[200]!].sort().join(), bad);
    check("payload", sent[0]!.title === "T" && sent[0]!.body === "B" && (sent[0]!.data as { type: string }).type === "account");
  });
  it("removes tokens Expo reports as DeviceNotRegistered from the database", async () => {
    dead = new Set([TK.s2]);
    await sendToRole("stockist", "Hi", "there");
    await until(2);
    await new Promise((r) => setTimeout(r, 200));
    check("s2's dead token is gone, s1's stays", (await M.Stockist.findOne({ email: "s2@x.com" }))!.pushTokens.length === 0 && (await M.Stockist.findOne({ email: "s1@x.com" }))!.pushTokens.length === 1);
  });
  it("receipts: a token reported DeviceNotRegistered in the receipt (not the ticket) is removed later", async () => {
    await M.PushTicket.deleteMany({});
    await M.Stockist.updateOne({ email: "s1@x.com" }, { pushTokens: [TK.s1] });
    await M.Stockist.updateOne({ email: "s2@x.com" }, { pushTokens: [TK.s2] });
    await sendToRole("stockist", "Hello", "world");
    await until(2);
    await new Promise((r) => setTimeout(r, 150));
    check("both accepted tickets were remembered", (await M.PushTicket.countDocuments()) === 2);
    await M.PushTicket.create({ ticketId: "tk-pending-1", token: TK.o1 }); // Expo has no receipt for this one yet

    check("too fresh: nothing is looked up before the minimum age", (await checkPushReceipts(60_000)).checked === 0);
    receiptDead = new Set([TK.s2]); // the app behind s2 was uninstalled
    const r = await checkPushReceipts(0);
    check("2 resolved, 1 token removed", r.checked === 2 && r.removed === 1, r);
    check("s2's dead token is gone, s1's stays", (await M.Stockist.findOne({ email: "s2@x.com" }))!.pushTokens.length === 0 && (await M.Stockist.findOne({ email: "s1@x.com" }))!.pushTokens.includes(TK.s1));
    check("resolved tickets deleted, the pending one kept for the next run", (await M.PushTicket.countDocuments()) === 1 && !!(await M.PushTicket.exists({ ticketId: "tk-pending-1" })));
    await M.Stockist.updateOne({ email: "s2@x.com" }, { pushTokens: [TK.s2] });
  });

  it("never throws, and a push outage does not fail the request", async () => {
    failSending = true;
    const r = await api("post", "/urgent-request", T.o1, { items: [{ name: "Insulin", quantity: 1 }] });
    check("request still succeeds", r.status === 201, r.body);
    check("nothing delivered", await quiet());
  });
});

describe("events", () => {
  let demandId: string, sd1: string;
  it("new demand: only the matched stockists are notified", async () => {
    const r = await api("post", "/demand", T.o1, { lines: [{ name: "Dolo", qty: 2 }] });
    demandId = r.body.data.demand._id;
    sd1 = r.body.data.supplierDemands.find((x: { stockistId: string }) => x.stockistId === s1Id)._id;
    await until(1);
    check("s1 notified with a demand deep link", to(TK.s1).length === 1 && (to(TK.s1)[0]!.data as { type: string; id: string }).id === demandId && (to(TK.s1)[0]!.data as { type: string }).type === "demand", sent);
    check("s2 (no match) and the owner are not", to(TK.s2).length === 0 && to(TK.o1).length === 0 && (await quiet()));
  });
  it("status change goes to the pharmacy; chat goes to the other side only", async () => {
    await api("patch", `/demand/supplier/${sd1}/status`, T.s1, { status: "accepted" });
    await until(1);
    check("owner told", to(TK.o1).length === 1 && /accepted|Accepted/.test(String(to(TK.o1)[0]!.body)), sent);
    reset();
    await api("post", `/demand/${demandId}/messages`, T.s1, { text: "Stock available, dispatching today" });
    await until(1);
    check("pharmacy gets the stockist's message", to(TK.o1).length === 1 && to(TK.o1)[0]!.body === "Stock available, dispatching today" && to(TK.s1).length === 0, sent);
    reset();
    await api("post", `/demand/${demandId}/messages`, T.o1, { text: "Thanks", stockistId: s1Id });
    await until(1);
    check("stockist gets the pharmacy's message", to(TK.s1).length === 1 && to(TK.o1).length === 0 && (to(TK.s1)[0]!.data as { id: string }).id === demandId, sent);
  });
  it("urgent request: eligible purchasers, then accept / chat / complete notify the right person", async () => {
    const u = await api("post", "/urgent-request", T.o1, { items: [{ name: "Insulin", quantity: 1 }] });
    const id = u.body.data._id;
    await until(1);
    check("active purchaser notified, rejected one is not", to(TK.p1).length === 1 && to(TK.p2).length === 0 && (to(TK.p1)[0]!.data as { id: string }).id === id, sent);
    reset();
    await api("patch", `/urgent-request/${id}/accept`, T.p1);
    await until(1);
    check("requester told it was accepted", to(TK.o1).length === 1 && /Request accepted/.test(String(to(TK.o1)[0]!.title)), sent);
    reset();
    await api("post", `/urgent-request/${id}/messages`, T.p1, { text: "On my way" });
    await until(1);
    check("chat reaches the requester only", to(TK.o1).length === 1 && to(TK.p1).length === 0, sent);
    reset();
    await api("patch", `/urgent-request/${id}/complete`, T.o1);
    await until(1);
    check("completion notifies the purchaser, not the actor", to(TK.p1).length === 1 && to(TK.o1).length === 0, sent);
  });
  it("account decisions and announcements", async () => {
    const owner = await M.User.findOne({ email: "o2@x.com" });
    await M.User.updateOne({ _id: owner!._id }, { accountStatus: "pending_admin_verification", paymentStatus: "paid" });
    check("approve ok", (await api("patch", `/admin/users/${owner!._id}/approve`, T.admin)).status === 200);
    await until(1);
    check("user told", to(TK.o2).length === 1 && (to(TK.o2)[0]!.data as { type: string }).type === "account", sent);
    reset();
    await M.Stockist.updateOne({ email: "s2@x.com" }, { pushTokens: [TK.s2] }); // the dead-token test removed it
    await api("patch", `/stockist/${s2Id}/decline`, T.admin);
    await until(1);
    check("stockist told", to(TK.s2).length === 1, sent);
    reset();
    const a = await api("post", "/announcements", T.admin, { title: "Holiday", message: "Closed on Friday", targetRoles: ["stockist"] });
    check("announcement created", a.status === 201, a.body);
    await until(2);
    check("only the target role is pushed", to(TK.s1).length === 1 && to(TK.o1).length === 0 && to(TK.p1).length === 0, sent);
  });
});
