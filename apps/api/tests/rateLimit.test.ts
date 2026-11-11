import express from "express";
import mongoose from "mongoose";
import request from "supertest";
import { tieredLimiter } from "../src/middlewares/rateLimiter.js";
import { MongoRateLimitStore } from "../src/utils/rateLimitStore.js";
import { ensureRateLimitIndex } from "../src/utils/rateLimitCleanup.js";
import { check, loadApp, startDb, stopDb } from "./helpers.js";

beforeAll(async () => {
  process.env.RATE_LIMIT_IN_TEST = "1"; // limits are skipped in tests by default
  await startDb();
});
afterAll(async () => {
  delete process.env.RATE_LIMIT_IN_TEST;
  await stopDb();
});

/** Fake-auth app: user id and role come from headers, then the real tiered limiter, then 200 OK. */
const harness = () => {
  const a = express();
  a.use((req, _res, next) => {
    req.user = { _id: new mongoose.Types.ObjectId(req.header("x-uid")), role: req.header("x-role") ?? "medical_owner" } as unknown as Express.Request["user"];
    next();
  });
  a.use("/api", tieredLimiter);
  a.use((_req, res) => void res.json({ ok: true }));
  return a;
};
const uid = () => new mongoose.Types.ObjectId().toHexString();
const hit = (a: express.Express, u: string, method: "get" | "post", path: string, role?: string) =>
  request(a)[method](`/api${path}`).set("x-uid", u).set("x-role", role ?? "medical_owner");
const burst = async (n: number, f: () => Promise<{ status: number }>) => {
  const out: number[] = [];
  for (let i = 0; i < n; i++) out.push((await f()).status);
  return out;
};

describe("per-user tiered rate limiting", () => {
  it("chat: 30/min per user, then 429 with code + retryAfter + standard headers", async () => {
    const a = harness();
    const u = uid();
    const codes = await burst(30, () => hit(a, u, "post", "/demand/1/messages"));
    check("first 30 pass", codes.every((c) => c === 200), codes);
    const r = await hit(a, u, "post", "/demand/1/messages");
    check("31st is limited", r.status === 429, r.body);
    check("body shape", r.body.success === false && r.body.code === "rate_limited" && r.body.retryAfter >= 1 && r.body.retryAfter <= 60, r.body);
    check("Retry-After header", Number(r.headers["retry-after"]) >= 1, r.headers);
    check("RateLimit header present", !!r.headers["ratelimit"] || !!r.headers["ratelimit-policy"], r.headers);
  });

  it("budgets are per user, not per IP", async () => {
    const a = harness();
    const [u1, u2] = [uid(), uid()];
    await burst(31, () => hit(a, u1, "post", "/urgent-request/1/messages"));
    check("user 1 limited", (await hit(a, u1, "post", "/urgent-request/1/messages")).status === 429);
    check("user 2 (same IP) unaffected", (await hit(a, u2, "post", "/urgent-request/1/messages")).status === 200);
  });

  it("chat does not consume the write or general budget", async () => {
    const a = harness();
    const u = uid();
    await burst(31, () => hit(a, u, "post", "/demand/1/messages"));
    check("write still open", (await hit(a, u, "post", "/demand")).status === 200);
    check("read still open", (await hit(a, u, "get", "/demand")).status === 200);
  });

  it("writes: 50 per 15 min", async () => {
    const a = harness();
    const u = uid();
    const codes = await burst(50, () => hit(a, u, "post", "/demand"));
    check("50 pass", codes.every((c) => c === 200));
    check("51st limited", (await hit(a, u, "post", "/demand")).status === 429);
  });

  it("ad click/impression and payment writes use the general budget, not the write budget", async () => {
    const a = harness();
    const u = uid();
    await burst(50, () => hit(a, u, "post", "/demand"));
    check("write exhausted", (await hit(a, u, "post", "/demand")).status === 429);
    check("ad click still allowed", (await hit(a, u, "post", "/ads/abc/click")).status === 200);
    check("payment route not blocked by write budget", (await hit(a, u, "post", "/payment/verify")).status === 200);
  });

  it("directory reads: 60/min", async () => {
    const a = harness();
    const u = uid();
    const codes = await burst(60, () => hit(a, u, "get", "/medicine?search=a"));
    check("60 pass", codes.every((c) => c === 200));
    check("61st limited", (await hit(a, u, "get", "/medicine")).status === 429);
    check("other reads unaffected", (await hit(a, u, "get", "/demand")).status === 200);
  });

  it("admin routes have their own, larger budget (500)", async () => {
    const a = harness();
    const u = uid();
    const codes = await burst(60, () => hit(a, u, "get", "/admin/users", "admin"));
    check("admin bucket accepts 60 requests", codes.every((c) => c === 200));
    check("admin writes not charged to write budget", (await hit(a, u, "post", "/admin/verify-user/1", "admin")).status === 200);
  });
});

describe("MongoRateLimitStore (shared store used in production)", () => {
  it("counts atomically, isolates prefixes, resets after the window, TTL index is created", async () => {
    const s = new MongoRateLimitStore("t1", 1500);
    const other = new MongoRateLimitStore("t2", 1500);
    const k = uid();
    const hits = await Promise.all([s.increment(k), s.increment(k), s.increment(k)]);
    check("3 concurrent hits count to 3 (no lost updates)", Math.max(...hits.map((h) => h.totalHits)) === 3, hits);
    check("prefix isolates limiters", (await other.increment(k)).totalHits === 1);
    await s.decrement(k);
    check("decrement", (await s.increment(k)).totalHits === 3);
    await new Promise((r) => setTimeout(r, 1600));
    const r = await s.increment(k);
    check("window expired → restarts at 1 with a new reset time", r.totalHits === 1 && r.resetTime!.getTime() > Date.now(), r);
    await s.resetKey(k);
    check("resetKey", (await s.increment(k)).totalHits === 1);
    await ensureRateLimitIndex();
    const idx = await mongoose.connection.collection("rateLimits").indexes();
    check("TTL index", idx.some((i) => i.name === "rateLimits_ttl" && i.expireAfterSeconds === 0), idx);
  });
});

describe("health", () => {
  it("reports the active rate-limit store", async () => {
    const r = await request(await loadApp()).get("/health");
    check("memory outside production", r.body.rateLimitStore === "memory", r.body);
  });
});
