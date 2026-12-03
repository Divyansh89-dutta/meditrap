import mongoose from "mongoose";
import request from "supertest";
import { __setRedisForTests } from "../src/config/redis.js";
import { startDraining } from "../src/utils/lifecycle.js";
import { check, loadApp, startDb, stopDb } from "./helpers.js";

beforeAll(startDb);
afterAll(async () => { __setRedisForTests(undefined); await stopDb(); });

describe("/health", () => {
  it("reports db and redis; Redis trouble degrades but stays 200; only the database makes it 503", async () => {
    const app = await loadApp();
    __setRedisForTests(null);
    const ok = await request(app).get("/health");
    check("ok: 200, db up, redis not configured", ok.status === 200 && ok.body.status === "ok" && ok.body.db === "up" && ok.body.redis === "not_configured", ok.body);

    __setRedisForTests({ status: "ready" });
    check("redis up", (await request(app).get("/health")).body.redis === "up");

    __setRedisForTests({ status: "reconnecting" });
    const degraded = await request(app).get("/health");
    check("redis down: degraded but still 200 (the in-memory fallback works)", degraded.status === 200 && degraded.body.status === "degraded" && degraded.body.redis === "down", degraded.body);

  });
});

describe("request ids", () => {
  it("every response has one; a well-formed incoming id is kept, a malformed one is replaced", async () => {
    const app = await loadApp();
    const fresh = await request(app).get("/health");
    check("generated uuid", /^[0-9a-f-]{36}$/.test(fresh.headers["x-request-id"] ?? ""), fresh.headers);
    const kept = await request(app).get("/health").set("X-Request-Id", "render-abc_123.4");
    check("kept", kept.headers["x-request-id"] === "render-abc_123.4");
    for (const bad of ["x".repeat(100), "has space<script>", "a/b"]) {
      const r = await request(app).get("/health").set("X-Request-Id", bad);
      check(`replaced: ${bad.slice(0, 20)}`, r.headers["x-request-id"] !== bad && /^[0-9a-f-]{36}$/.test(r.headers["x-request-id"] ?? ""), r.headers["x-request-id"]);
    }
  });

  it("error bodies carry the same request id as the header (404, validation, auth)", async () => {
    const app = await loadApp();
    for (const [name, r] of [
      ["404", await request(app).get("/api/nope")],
      ["400", await request(app).post("/api/auth/login").send({})],
      ["401", await request(app).get("/api/demand")],
    ] as const) {
      check(`${name} body.requestId === header`, !!r.body.requestId && r.body.requestId === r.headers["x-request-id"] && r.body.success === false, r.body);
    }
    const custom = await request(app).get("/api/nope").set("X-Request-Id", "trace-me-1");
    check("a caller's id is echoed in the error body", custom.body.requestId === "trace-me-1");
  });
});

describe("security headers (helmet)", () => {
  it("nosniff, no framing, HSTS, no X-Powered-By, on API and error responses alike", async () => {
    const app = await loadApp();
    for (const r of [await request(app).get("/health"), await request(app).get("/api/nope")]) {
      check("nosniff", r.headers["x-content-type-options"] === "nosniff");
      check("never framed", r.headers["x-frame-options"] === "DENY" || /frame-ancestors/.test(r.headers["content-security-policy"] ?? ""), r.headers);
      check("HSTS", /max-age=\d+/.test(r.headers["strict-transport-security"] ?? ""));
      check("no X-Powered-By", !r.headers["x-powered-by"]);
    }
    check("API routes are not framable (DENY)", (await request(app).get("/api/nope")).headers["x-frame-options"] === "DENY");
  });
});

describe("graceful shutdown", () => {
  it("once draining starts, responses tell keep-alive clients to close the connection", async () => {
    // supertest always sends "Connection: close" itself, so use a real keep-alive client against a real listener
    const http = await import("node:http");
    const server = (await loadApp()).listen(0);
    const agent = new http.Agent({ keepAlive: true });
    const get = () => new Promise<string | undefined>((resolve, reject) => {
      http.get({ port: (server.address() as { port: number }).port, path: "/health", agent }, (res) => { res.resume(); res.on("end", () => resolve(String(res.headers["connection"]))); }).on("error", reject);
    });
    check("before: the connection is kept alive", /keep-alive/i.test((await get()) ?? ""));
    startDraining();
    check("after: Connection: close", /close/i.test((await get()) ?? ""));
    agent.destroy();
    await new Promise((r) => server.close(r));
  });
});

describe("GET /api/app-config", () => {
  it("is public and tells old app versions what to do", async () => {
    const { env } = await import("../src/config/env.js");
    const app = await loadApp();
    const r = await request(app).get("/api/app-config");
    check("200 with defaults, no token needed", r.status === 200 && r.body.minVersion === "1.0.0" && r.body.latestVersion === "1.0.0", r.body);
    check("android store link by default, no iOS link until an App Store id is configured", /play\.google\.com.*com\.meditrap\.app/.test(r.body.storeUrl.android) && r.body.storeUrl.ios === undefined, r.body);
    check("cacheable for 5 minutes", /max-age=300/.test(r.headers["cache-control"] ?? ""));
    Object.assign(env, { APP_MIN_VERSION: "1.4.0", APP_LATEST_VERSION: "1.5.2", APP_STORE_URL_IOS: "https://apps.apple.com/app/id123" });
    const cfg = await request(app).get("/api/app-config");
    Object.assign(env, { APP_MIN_VERSION: undefined, APP_LATEST_VERSION: undefined, APP_STORE_URL_IOS: undefined });
    check("reflects configuration", cfg.body.minVersion === "1.4.0" && cfg.body.latestVersion === "1.5.2" && cfg.body.storeUrl.ios === "https://apps.apple.com/app/id123", cfg.body);
  });
});

describe("/health when the database is gone", () => {
  it("answers 503 (this is what makes Render restart the service) and says why", async () => {
    const app = await loadApp();
    __setRedisForTests(null);
    await mongoose.disconnect(); // last test of the file: nothing after it needs the database
    const down = await request(app).get("/health");
    check("503, db down, degraded", down.status === 503 && down.body.db === "down" && down.body.status === "degraded" && down.body.success === false, down.body);
  });
});

