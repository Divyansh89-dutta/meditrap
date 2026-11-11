import type { Express } from "express";
import mongoose from "mongoose";
import { distribute } from "../src/services/demandDistribution.js";
import { M, check, client, loadApp, mk, startDb, stopDb, token } from "./helpers.js";

let app: Express, api: ReturnType<typeof client>;
let o1: M.UserDoc, s1: M.StockistDoc, s2: M.StockistDoc, s3: M.StockistDoc;
let T: Record<"admin" | "o1" | "o2" | "s1" | "s2" | "p1" | "p2", string>;
let demandId: string, sdS1: string, urgentId: string;

beforeAll(async () => {
  await startDb();
  app = await loadApp();
  api = client(app);
  await mk.admin("admin@x.com");
  o1 = await mk.owner("o1@x.com");
  await mk.owner("o2@x.com");
  s1 = await mk.stockist("s1@x.com");
  s2 = await mk.stockist("s2@x.com", { medicines: ["Paracetamol"] });
  s3 = await mk.stockist("s3@x.com", { status: "processing", approved: false }); // must never receive demands
  await mk.purchaser("p1@x.com");
  await mk.purchaser("p2@x.com");
  const co = await M.Company.create({ name: "Cipla" });
  await M.Medicine.create({ name: "Dolo 650", company: co._id, companyName: "Cipla", stockists: [s1._id, s3._id] });
  T = {
    admin: await token(app, "admin@x.com", "admin"), o1: await token(app, "o1@x.com"), o2: await token(app, "o2@x.com"),
    s1: await token(app, "s1@x.com", "stockist"), s2: await token(app, "s2@x.com", "stockist"),
    p1: await token(app, "p1@x.com", "purchaser"), p2: await token(app, "p2@x.com", "purchaser"),
  };
});
afterAll(stopDb);

describe("distribution (pure)", () => {
  const id = () => new mongoose.Types.ObjectId();
  const a = id(), b = id();
  const d = distribute(
    [{ name: "Dolo-650", qty: 2 }, { name: "a", qty: 1 }, { name: "Zzzz Unknown", qty: 1 }, { name: "Aspirin", qty: 1, medicineId: undefined }],
    [{ _id: id(), name: "Dolo 650", stockists: [a] }, { _id: id(), name: "Aspirin", stockists: [b, id()] }],
    [{ _id: a, name: "A", medicines: [] }, { _id: b, name: "B", medicines: ["zzzzunknown"] }],
  );
  it("matches by normalised name (case/punctuation-insensitive)", () => check("assigned", d.lines[0].status === "assigned" && d.lines[0].assignedStockistIds.length === 1));
  it("a 1-character name never fuzzy-matches the whole catalogue", () => check("unmatched", d.lines[1].status === "unmatched"));
  it("falls back to the stockist's own medicines list", () => check("B", d.lines[2].assignedStockistNames[0] === "B"));
  it("ignores stockists that are not in the approved list", () => check("only approved", d.lines[3].assignedStockistIds.length === 1 && String(d.lines[3].assignedStockistIds[0]) === String(b)));
  it("reports unfulfilled lines", () => check("none for matched", d.unfulfilled.length === 1 && d.unfulfilled[0].name === "a"));
});

describe("demand", () => {
  it("only medical owners may create; input is validated (old bug: route had no auth)", async () => {
    check("no token", (await api("post", "/demand", undefined, { lines: [{ name: "x" }] })).status === 401);
    check("stockist", (await api("post", "/demand", T.s1, { lines: [{ name: "x" }] })).status === 403);
    check("purchaser", (await api("post", "/demand", T.p1, { lines: [{ name: "x" }] })).status === 403);
    check("admin", (await api("post", "/demand", T.admin, { lines: [{ name: "x" }] })).status === 403);
    check("empty lines", (await api("post", "/demand", T.o1, { lines: [] })).status === 400);
    check("a client-supplied purchaserId is ignored", (await api("post", "/demand", T.o1, { lines: [{ name: "x" }], purchaserId: String(s1._id) })).body.data.demand.purchaserId === String(o1._id));
    await M.Demand.deleteMany({}); await M.SupplierDemand.deleteMany({});
  });

  it("creates the demand and distributes it to approved stockists only", async () => {
    const r = await api("post", "/demand", T.o1, { lines: [{ name: "Dolo-650", qty: 3 }, { name: "paracetamol", qty: 1 }, { name: "Unknown drug xyz", qty: 1 }], note: "asap" });
    const d = r.body.data;
    check("201 with 2 suppliers and 1 unfulfilled", r.status === 201 && d.suppliersInvolved === 2 && d.unfulfilledItems.length === 1, r.body);
    const slice = (s: M.StockistDoc) => d.supplierDemands.find((x: { stockistId: string }) => x.stockistId === String(s._id));
    check("S1 got Dolo", slice(s1)?.items[0].name === "Dolo-650" && slice(s1)?.status === "sent");
    check("S2 got Paracetamol (via its own medicines list)", slice(s2)?.items[0].name === "paracetamol");
    check("unapproved S3 got nothing even though the catalogue lists it", !slice(s3));
    demandId = d.demand._id;
    sdS1 = slice(s1)._id;
  });

  it("visibility is scoped per role; outsiders get 404, not 403", async () => {
    check("owner list + pagination envelope", (await api("get", "/demand", T.o1)).body.total === 1);
    check("other owner sees none", (await api("get", "/demand", T.o2)).body.total === 0);
    check("admin sees all", (await api("get", "/demand", T.admin)).body.total === 1);
    check("other owner GET → 404", (await api("get", `/demand/${demandId}`, T.o2)).status === 404);
    const own = await api("get", `/demand/${demandId}`, T.o1);
    check("owner detail has populated stockists", own.body.data.supplierDemands.length === 2 && !!own.body.data.supplierDemands[0].stockistId.name);
    const st = await api("get", `/demand/${demandId}`, T.s1);
    check("stockist sees only its own slice (no other stockists, no other lines)", !st.body.data.supplierDemands && !st.body.data.lines && st.body.data.supplierDemand.items.length === 1);
    check("stockist inbox", (await api("get", "/demand", T.s1)).body.total === 1);
  });

  it("stockist workflow only moves forward and only for the owning stockist", async () => {
    const st = (tk: string, s: string, status: string) => api("patch", `/demand/supplier/${s}/status`, tk, { status });
    check("other stockist 404", (await st(T.s2, sdS1, "accepted")).status === 404);
    check("owner 403", (await st(T.o1, sdS1, "accepted")).status === 403);
    check("illegal jump 400", (await st(T.s1, sdS1, "completed")).status === 400);
    for (const s of ["accepted", "dispatched", "completed"]) check(`→ ${s}`, (await st(T.s1, sdS1, s)).status === 200);
    check("can't go backwards", (await st(T.s1, sdS1, "accepted")).status === 400);
  });
});

describe("demand chat", () => {
  it("participants only; owner must name the stockist; admin read-only", async () => {
    const path = `/demand/${demandId}/messages`;
    check("owner must pass stockistId", (await api("post", path, T.o1, { text: "hi" })).status === 400);
    check("owner sends", (await api("post", path, T.o1, { text: "hi", stockistId: String(s1._id) })).status === 201);
    const r = await api("get", path, T.s1);
    check("stockist reads, oldest first, incl. system messages from status changes", r.status === 200 && r.body.total >= 4 && r.body.data[0].createdAt <= r.body.data.at(-1).createdAt, r.body.total);
    check("stockist replies", (await api("post", path, T.s1, { text: "ok" })).status === 201);
    const other = await api("get", path, T.s2);
    check("another stockist only ever sees its own (empty) thread", other.status === 200 && other.body.total === 0);
    check("unrelated owner → 404", (await api("get", `${path}?stockistId=${s1._id}`, T.o2)).status === 404);
    check("admin can read, not write", (await api("get", `${path}?stockistId=${s1._id}`, T.admin)).status === 200 && (await api("post", path, T.admin, { text: "x", stockistId: String(s1._id) })).status === 403);
    check("?after= returns only newer messages", (await api("get", `${path}?after=${new Date(Date.now() + 5000).toISOString()}`, T.s1)).body.total === 0);
    const desc = await api("get", `${path}?order=desc&limit=1`, T.s1);
    check("order=desc returns the newest message first", desc.body.data.length === 1 && desc.body.data[0].text === "ok", desc.body.data);
    check("empty text 400", (await api("post", path, T.s1, { text: "  " })).status === 400);
  });
});

describe("urgent requests", () => {
  it("create is owner-only", async () => {
    check("purchaser 403", (await api("post", "/urgent-request", T.p1, { items: [{ name: "x" }] })).status === 403);
    const r = await api("post", "/urgent-request", T.o1, { items: [{ name: "Insulin", quantity: 2 }], urgencyNote: "now" });
    check("201 pending", r.status === 201 && r.body.data.status === "pending");
    urgentId = r.body.data._id;
  });
  it("purchasers see the open feed; other owners don't see it", async () => {
    check("feed", (await api("get", "/urgent-request", T.p1)).body.total === 1);
    check("other owner", (await api("get", "/urgent-request", T.o2)).body.total === 0);
    check("chat closed before accept", (await api("post", `/urgent-request/${urgentId}/messages`, T.o1, { text: "x" })).status === 400);
  });
  it("two purchasers racing: exactly one wins, the other gets 409", async () => {
    const [a, b] = await Promise.all([api("patch", `/urgent-request/${urgentId}/accept`, T.p1), api("patch", `/urgent-request/${urgentId}/accept`, T.p2)]);
    check("200 + 409", [a.status, b.status].sort().join() === "200,409", [a.body, b.body]);
    const win = a.status === 200 ? T.p1 : T.p2, lose = a.status === 200 ? T.p2 : T.p1;
    check("loser can no longer see it", (await api("get", `/urgent-request/${urgentId}`, lose)).status === 404);
    check("owner sees the acceptor", (await api("get", `/urgent-request/${urgentId}`, T.o1)).body.data.acceptedByName?.startsWith("Buyer"));
    const chat = `/urgent-request/${urgentId}/messages`;
    check("both sides chat", (await api("post", chat, T.o1, { text: "hello" })).status === 201 && (await api("post", chat, win, { text: "on it" })).status === 201 && (await api("get", chat, win)).body.total === 2);
    check("loser can't read the chat", (await api("get", chat, lose)).status === 404);
    check("purchaser can't cancel", (await api("patch", `/urgent-request/${urgentId}/cancel`, win)).status === 403);
    check("?scope=mine", (await api("get", "/urgent-request?scope=mine", win)).body.total === 1);
    check("complete", (await api("patch", `/urgent-request/${urgentId}/complete`, T.o1)).status === 200);
    check("can't cancel once completed", (await api("patch", `/urgent-request/${urgentId}/cancel`, T.o1)).status === 400);
    check("chat closes after completion", (await api("post", chat, T.o1, { text: "late" })).status === 400);
  });
});

describe("deleted stockists", () => {
  it("a demand whose stockist was deleted still loads, with a placeholder name (no null for clients to trip over)", async () => {
    const r = await api("post", "/demand", T.o1, { lines: [{ name: "Dolo-650", qty: 1 }] });
    const id = r.body.data.demand._id;
    await M.Stockist.deleteOne({ _id: s1._id });
    const detail = await api("get", `/demand/${id}`, T.o1);
    const names = detail.body.data.supplierDemands.map((x: { stockistId: { name: string } }) => x.stockistId?.name);
    check("200 and every stockist has a name", detail.status === 200 && names.length > 0 && names.every((n: unknown) => typeof n === "string"), detail.body);
    check("placeholder used", names.includes("Deleted stockist"), names);
  });
});
