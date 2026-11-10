import express from "express";
import request from "supertest";
import mongoose from "mongoose";
import { authenticate, optionalAuthenticate } from "../src/middlewares/authenticate.js";
import { authorize } from "../src/middlewares/authorize.js";
import { errorHandler } from "../src/middlewares/errorHandler.js";
import { requireActiveAccount } from "../src/middlewares/requireActiveAccount.js";
import { checkTrialStatus, computeTrialEndDate } from "../src/utils/trialStatus.js";
import { DAY, M, check, client, loadApp, login, mk, startDb, stopDb, token } from "./helpers.js";

beforeAll(startDb);
afterAll(stopDb);

/** Minimal app wired exactly like routes/index.ts, so we test the middleware contract itself. */
const harness = () => {
  const a = express();
  a.use(express.json());
  a.get("/ping", authenticate, requireActiveAccount, (req, res) => void res.json({ ok: true, role: req.user?.role }));
  a.get("/admin", authenticate, requireActiveAccount, authorize("admin"), (_q, r) => void r.json({ ok: true }));
  a.get("/open", optionalAuthenticate, (req, res) => void res.json({ user: req.user?.role ?? null }));
  // the old app's bug: the gate mounted with NO authenticate before it
  a.get("/broken", requireActiveAccount, (_q, r) => void r.json({ ok: true }));
  a.use(errorHandler);
  return a;
};
const get = (a: express.Express, p: string, tk?: string) => (tk ? request(a).get(p).set("Authorization", `Bearer ${tk}`) : request(a).get(p));

describe("authenticate → requireActiveAccount ordering (the old app's #1 bug)", () => {
  it("the gate fails closed when authenticate did not run", async () => {
    const r = await get(harness(), "/broken");
    check("401, not a silent pass-through", r.status === 401, r.body);
  });

  it("authenticate rejects missing / malformed / forged / wrong-secret / refresh tokens", async () => {
    const a = harness();
    await mk.owner("a@x.com");
    const l = await login(await loadApp(), "a@x.com");
    check("no header", (await get(a, "/ping")).body.code === "no_token");
    check("not Bearer", (await request(a).get("/ping").set("Authorization", "Basic abc")).status === 401);
    check("garbage", (await get(a, "/ping", "garbage")).body.code === "invalid_token");
    check("refresh token is not an access token", (await get(a, "/ping", l.refreshToken)).status === 401);
    check("valid", (await get(a, "/ping", l.accessToken)).status === 200);
  });

  it("an expired access token says so (so the app knows to refresh)", async () => {
    const jwt = (await import("jsonwebtoken")).default;
    const u = await M.User.findOne({ email: "a@x.com" });
    const old = jwt.sign({ userId: String(u!._id), email: "a@x.com", role: "medical_owner" }, "a".repeat(40), { expiresIn: -10 });
    const r = await get(harness(), "/ping", old);
    check("401 token_expired", r.status === 401 && r.body.code === "token_expired", r.body);
  });

  it("a token for a deleted account is dead", async () => {
    const u = await mk.owner("gone@x.com");
    const t = await token(await loadApp(), "gone@x.com");
    await M.User.deleteOne({ _id: u._id });
    check("401 account_missing", (await get(harness(), "/ping", t)).body.code === "account_missing");
  });

  it("role claims can't be forged: the role comes from the database, and a mismatch fails", async () => {
    const jwt = (await import("jsonwebtoken")).default;
    const u = await M.User.findOne({ email: "a@x.com" }); // really a medical_owner
    const forged = jwt.sign({ userId: String(u!._id), email: "a@x.com", role: "admin" }, "a".repeat(40), { expiresIn: 60 });
    check("claiming admin with a valid signature still gets nothing", (await get(harness(), "/admin", forged)).status === 401);
  });

  it("optionalAuthenticate never rejects", async () => {
    const a = harness();
    check("anonymous", (await get(a, "/open")).body.user === null);
    check("bad token treated as anonymous", (await get(a, "/open", "garbage")).body.user === null);
    check("good token attaches the user", (await get(a, "/open", await token(await loadApp(), "a@x.com"))).body.user === "medical_owner");
  });
});

describe("requireActiveAccount: trial and subscription expiry", () => {
  const app = harness();
  const T = async (email: string, role = "medical_owner") => {
    const b = await login(await loadApp(), email, role);
    return b.accessToken as string;
  };

  it("active trial passes", async () => {
    await mk.owner("trial@x.com");
    check("200", (await get(app, "/ping", await T("trial@x.com"))).status === 200);
  });

  it("trial that expires mid-session blocks on the very next request and flips the account", async () => {
    const t = await T("trial@x.com");
    await M.User.updateOne({ email: "trial@x.com" }, { trialEndDate: new Date(Date.now() - 1000) });
    const r = await get(app, "/ping", t);
    check("403 trial_expired + paymentRequired", r.status === 403 && r.body.code === "trial_expired" && r.body.paymentRequired === true && r.body.accountStatus === "pending_payment", r.body);
    const u = await M.User.findOne({ email: "trial@x.com" });
    check("persisted", u?.accountStatus === "pending_payment" && u.isTrialActive === false && u.paymentRequired === true);
    check("stays blocked", (await get(app, "/ping", t)).body.code === "payment_required");
  });

  it("subscription expiry blocks; a live subscription passes even after the trial window", async () => {
    await mk.owner("subexp@x.com", { subscriptionEndDate: new Date(Date.now() - 1000), subscriptionPlan: "monthly" });
    const first = await login(await loadApp(), "subexp@x.com");
    check("login itself is blocked, with tokens so the user can renew", first.code === "subscription_expired" && !!first.accessToken, first);
    await mk.owner("live@x.com", { ...mk.expiredTrial, subscriptionEndDate: new Date(Date.now() + 20 * DAY), subscriptionPlan: "monthly" });
    check("paid user passes", (await get(app, "/ping", await T("live@x.com"))).status === 200);
    const t2 = await T("live@x.com");
    await M.User.updateOne({ email: "live@x.com" }, { subscriptionEndDate: new Date(Date.now() - 1000) });
    const r = await get(app, "/ping", t2);
    check("expires mid-session", r.status === 403 && r.body.code === "subscription_expired");
  });

  it("each account state maps to the right code", async () => {
    await mk.owner("pv@x.com", { accountStatus: "pending_admin_verification" });
    await mk.owner("pp@x.com", { accountStatus: "pending_payment" });
    const l = await login(await loadApp(), "pv@x.com");
    check("pending verification", (await get(app, "/ping", l.accessToken)).body.code === "pending_admin_verification");
    check("pending payment", (await get(app, "/ping", (await login(await loadApp(), "pp@x.com")).accessToken)).body.code === "payment_required");
    await M.User.updateOne({ email: "pv@x.com" }, { accountStatus: "rejected" });
    const r = await get(app, "/ping", l.accessToken);
    check("rejected is not 'payment required'", r.body.code === "account_rejected" && r.body.paymentRequired === false);
  });

  it("an active account with neither trial nor subscription is treated as unpaid", async () => {
    await mk.owner("ghost@x.com", { trialStartDate: undefined, trialEndDate: undefined, isTrialActive: false });
    const r = await get(app, "/ping", await T("ghost@x.com").catch(() => ""));
    check("blocked", r.status !== 200);
  });

  it("only pharmacies and purchasers are subject to the gate", async () => {
    await mk.admin("adm@x.com");
    await mk.stockist("st@x.com");
    await mk.purchaser("pu@x.com");
    check("admin", (await get(app, "/ping", await T("adm@x.com", "admin"))).status === 200);
    check("stockist", (await get(app, "/ping", await T("st@x.com", "stockist"))).status === 200);
    check("purchaser with a live trial", (await get(app, "/ping", await T("pu@x.com", "purchaser"))).status === 200);
    await M.Purchaser.updateOne({ email: "pu@x.com" }, mk.expiredTrial);
    const exp = await get(app, "/ping", await T("pu@x.com", "purchaser"));
    check("purchaser with an expired trial is blocked and told to pay", exp.status === 403 && exp.body.paymentRequired === true, exp.body);
  });
});

describe("authorize", () => {
  it("fails closed without a user, and enforces roles", async () => {
    const a = express();
    a.get("/x", authorize("admin"), (_q, r) => void r.json({}));
    a.use(errorHandler);
    check("no user → 401", (await request(a).get("/x")).status === 401);
    const app = harness();
    check("owner → 403", (await get(app, "/admin", await token(await loadApp(), "trial@x.com").catch(() => ""))).status !== 200);
    check("admin → 200", (await get(app, "/admin", await token(await loadApp(), "adm@x.com", "admin"))).status === 200);
  });
});

describe("trial maths", () => {
  it("90 days, edges, and 'no trial'", () => {
    const start = new Date("2026-01-01T00:00:00Z");
    check("end = +90d", computeTrialEndDate(start).getTime() - start.getTime() === 90 * DAY);
    check("day 0", checkTrialStatus({ trialStartDate: start }, start).daysRemaining === 90);
    check("last day still active", checkTrialStatus({ trialStartDate: start }, new Date(start.getTime() + 89.5 * DAY)).trialActive);
    check("exact end is expired", !checkTrialStatus({ trialStartDate: start }, new Date(start.getTime() + 90 * DAY)).trialActive);
    check("no trial", !checkTrialStatus({}).applicable && !checkTrialStatus(null).applicable);
  });
});

describe("app-level hardening", () => {
  let app: express.Express;
  beforeAll(async () => void (app = await loadApp()));

  it("health reports DB state", async () => {
    const r = await request(app).get("/health");
    check("200 ok", r.status === 200 && r.body.db === "up" && r.body.status === "ok");
  });
  it("404 and error shape are consistent", async () => {
    const r = await request(app).get("/api/nope").set("Authorization", `Bearer ${await token(app, "adm@x.com", "admin")}`);
    check("404 json", r.status === 404 && r.body.success === false && r.body.code === "not_found");
    check("anonymous probing unknown paths learns nothing (401)", (await request(app).get("/api/nope")).status === 401);
    const j = await request(app).post("/api/auth/login").set("Content-Type", "application/json").send("{bad json");
    check("malformed JSON → 400 json, not a stack trace", j.status === 400 && j.body.success === false && !/at |node_modules/.test(JSON.stringify(j.body)));
  });
  it("body limit is 1MB (old app allowed 200MB)", async () => {
    const r = await request(app).post("/api/auth/login").send({ email: "a@x.com", password: "x".repeat(2 * 1024 * 1024), role: "admin" });
    check("413", r.status === 413, r.status);
  });
  it("Mongo operator injection is rejected before it reaches a query", async () => {
    const r = await request(app).post("/api/auth/login").send({ email: { $gt: "" }, password: { $gt: "" }, role: "medical_owner" });
    check("400", r.status === 400, r.body);
    const q = await request(app).get("/api/auth/workplaces?q[$ne]=x");
    check("query operators rejected too", q.status === 400);
    const dotted = await request(app).post("/api/auth/login").send({ "email.x": "a", password: "p", role: "admin" });
    check("dotted keys rejected", dotted.status === 400);
  });
  it("duplicate query params can't smuggle arrays past validation", async () => {
    check("400 or sanitised, never 500", (await request(app).get("/api/auth/workplaces?q=ab&q=cd")).status < 500);
  });
  it("security headers are set; x-powered-by is off; request id echoed", async () => {
    const r = await request(app).get("/health").set("x-request-id", "abc-123");
    check("headers", r.headers["x-content-type-options"] === "nosniff" && !r.headers["x-powered-by"] && !!r.headers["strict-transport-security"] && r.headers["x-request-id"] === "abc-123");
  });
  it("the webhook is reachable only through the raw-body router and is never behind auth", async () => {
    const r = await request(app).post("/api/payment/webhook").set("Content-Type", "application/json").send("{}");
    check("400 (bad signature), not 401", r.status === 400);
  });
  it("Swagger UI and the OpenAPI document are served", async () => {
    const j = await request(app).get("/api/openapi.json");
    check("openapi", j.status === 200 && j.body.openapi === "3.0.3" && Object.keys(j.body.paths).length > 50);
    const ui = await request(app).get("/api/docs/");
    check("swagger ui", ui.status === 200 && /swagger/i.test(ui.text));
  });
  it("mongoose is connected", () => check("ready", mongoose.connection.readyState === 1));
  it("client helper sanity", async () => check("api()", (await client(app)("get", "/auth/me")).status === 401));
});
