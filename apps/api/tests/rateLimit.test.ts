import express from "express";
import mongoose from "mongoose";
import request from "supertest";
import jwt from "jsonwebtoken";
import * as limiters from "../src/middlewares/rateLimiter.js";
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

describe("pre-auth limiters", () => {
  const { loginLimiter, signupLimiter, forgotEmailLimiter, forgotIpLimiter, refreshLimiter, resetLimiter } = limiters;
  const post = (a: express.Express, path: string, body: object = {}) => request(a).post(path).send(body);
  const run = async (a: express.Express, path: string, n: number, body: (i: number) => object = () => ({})) => {
    const out: number[] = [];
    for (let i = 0; i < n; i++) out.push((await post(a, path, body(i))).status);
    return out;
  };
  const make = () => {
    const a = express();
    a.use(express.json());
    a.post("/login", loginLimiter, (req, res) => void res.status((req.body as { bad?: boolean }).bad ? 401 : 200).json({}));
    a.post("/signup", signupLimiter, (_q, r) => void r.status(201).json({}));
    a.post("/forgot", forgotIpLimiter, forgotEmailLimiter, (_q, r) => void r.json({ ok: true }));
    a.post("/reset", resetLimiter, (_q, r) => void r.json({ ok: true }));
    a.post("/refresh", refreshLimiter, (_q, r) => void r.json({ ok: true }));
    return a;
  };

  it("login: only FAILED attempts count (5), successes never do", async () => {
    const a = make();
    check("30 successful logins pass", (await run(a, "/login", 30)).every((c) => c === 200));
    const bad = await run(a, "/login", 7, () => ({ bad: true }));
    check("failures: 5 x 401 then 429", bad.join() === "401,401,401,401,401,429,429", bad);
  });

  it("signup counts successful requests too (it was unlimited before)", async () => {
    const codes = await run(make(), "/signup", 22);
    check("20 x 201 then 429", codes.slice(0, 20).every((c) => c === 201) && codes[20] === 429 && codes[21] === 429, codes);
  });

  it("forgot-password: 3 per email per hour even though every answer is 200; other emails unaffected", async () => {
    const a = make();
    const mail = (e: string) => () => ({ email: e });
    const first = await run(a, "/forgot", 4, mail("Victim@x.com"));
    check("3 x 200 then 429", first.join() === "200,200,200,429", first);
    check("same email in another case is the same bucket", (await post(a, "/forgot", { email: "VICTIM@X.COM" })).status === 429);
    check("a different email still works", (await post(a, "/forgot", { email: "other@x.com" })).status === 200);
    const flood = await run(a, "/forgot", 20, (i) => ({ email: `u${i}@x.com` }));
    check("one IP cannot spray many emails past the per-IP cap (20/hour in total)", flood.includes(429), flood);
  });

  it("reset-password attempts are capped (token guessing)", async () => {
    const codes = await run(make(), "/reset", 12);
    check("10 then 429", codes.slice(0, 10).every((c) => c === 200) && codes[10] === 429, codes);
  });

  it("urgent requests: 5 per hour per user (each one pushes to every purchaser)", async () => {
    const a = express();
    a.use((req, _res, next) => { req.user = { _id: new mongoose.Types.ObjectId(req.header("x-uid")), role: "medical_owner" } as unknown as Express.Request["user"]; next(); });
    a.post("/urgent", limiters.urgentCreateLimiter, (_q, r) => void r.status(201).json({}));
    const u = new mongoose.Types.ObjectId().toHexString();
    const out: number[] = [];
    for (let i = 0; i < 7; i++) out.push((await request(a).post("/urgent").set("x-uid", u)).status);
    check("5 x 201 then 429", out.join() === "201,201,201,201,201,429,429", out);
    check("another user is unaffected", (await request(a).post("/urgent").set("x-uid", new mongoose.Types.ObjectId().toHexString())).status === 201);
  });

  it("refresh is limited per token id, so users sharing one carrier IP do not block each other", async () => {
    const a = make();
    const tok = (jti: string) => jwt.sign({ jti }, "x".repeat(40));
    const same = await run(a, "/refresh", 11, () => ({ refreshToken: tok("same-token") }));
    check("one token id: 10 then 429", same.slice(0, 10).every((c) => c === 200) && same[10] === 429, same);
    const many = await run(a, "/refresh", 25, (i) => ({ refreshToken: tok(`user-${i}`) }));
    check("25 different users on the same IP all pass", many.every((c) => c === 200), many);
  });
});
