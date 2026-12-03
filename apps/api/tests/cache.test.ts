import { jest } from "@jest/globals";
import { M, check, client, loadApp, mk, startDb, stopDb, token } from "./helpers.js";
import { __setRedisForTests } from "../src/config/redis.js";
import { cacheDel, cacheFlush, cacheGet, cacheSet } from "../src/services/cache.js";

beforeAll(async () => { process.env.CACHE_IN_TEST = "1"; await startDb(); });
afterAll(async () => { delete process.env.CACHE_IN_TEST; __setRedisForTests(undefined); await stopDb(); });
beforeEach(() => { cacheFlush(); __setRedisForTests(null); });

/** Just enough of ioredis for the cache: string keys with expiry, DEL, and SCAN. KEYS is a trap: it must never be used. */
class FakeRedis {
  data = new Map<string, string>();
  calls: string[] = [];
  broken = false;
  private guard() { if (this.broken) throw new Error("ECONNREFUSED"); }
  async get(k: string) { this.calls.push("get"); this.guard(); return this.data.get(k) ?? null; }
  async set(k: string, v: string, _ex: string, ttl: number) { this.calls.push(`set:${ttl}`); this.guard(); this.data.set(k, v); return "OK"; }
  async del(...ks: string[]) { this.calls.push("del"); this.guard(); ks.forEach((k) => this.data.delete(k)); return ks.length; }
  async keys() { throw new Error("KEYS blocks Redis: use SCAN"); }
  scanStream({ match }: { match: string }) {
    this.calls.push("scan");
    this.guard();
    const prefix = match.slice(0, -1);
    const hits = [...this.data.keys()].filter((k) => k.startsWith(prefix));
    return (async function* () { yield hits; })();
  }
}

describe("cache utility, in-memory fallback (no REDIS_URL)", () => {
  it("get/set round-trips JSON, expires, deletes exactly or by prefix", async () => {
    await cacheSet("a:1", { n: 1, d: new Date(0) }, 60);
    await cacheSet("a:2", [2], 60);
    await cacheSet("b:1", "x", 60);
    check("hit (dates become ISO strings, as they would in a response)", JSON.stringify(await cacheGet("a:1")) === '{"n":1,"d":"1970-01-01T00:00:00.000Z"}');
    check("miss", (await cacheGet("nope")) === null);
    await cacheDel("a:1");
    check("exact delete", (await cacheGet("a:1")) === null && (await cacheGet("a:2")) !== null);
    await cacheDel("a:*");
    check("prefix delete leaves other families alone", (await cacheGet("a:2")) === null && (await cacheGet("b:1")) === "x");
    await cacheSet("short", 1, -1);
    check("an expired entry is a miss", (await cacheGet("short")) === null);
  });
  it("stays bounded: many distinct keys cannot grow memory without limit", async () => {
    for (let i = 0; i < 1200; i++) await cacheSet(`k:${i}`, i, 60);
    let present = 0;
    for (let i = 0; i < 1200; i++) if ((await cacheGet(`k:${i}`)) !== null) present++;
    check("at most 500 entries kept, newest survive", present <= 500 && (await cacheGet("k:1199")) === 1199, present);
  });
  it("is off in tests unless CACHE_IN_TEST is set (tests write straight to the DB)", async () => {
    delete process.env.CACHE_IN_TEST;
    await cacheSet("off", 1, 60);
    process.env.CACHE_IN_TEST = "1";
    check("nothing was stored", (await cacheGet("off")) === null);
  });
});

describe("cache utility with Redis", () => {
  it("uses Redis with the TTL, deletes by prefix with SCAN (never KEYS), and does not touch memory", async () => {
    const r = new FakeRedis();
    __setRedisForTests(r);
    await cacheSet("medicines:1", { x: 1 }, 60);
    await cacheSet("medicines:2", { x: 2 }, 60);
    await cacheSet("stockists:1", { y: 1 }, 60);
    check("stored with EX 60", r.calls.includes("set:60") && r.data.size === 3);
    check("read back", JSON.stringify(await cacheGet("medicines:1")) === '{"x":1}');
    await cacheDel("medicines:*");
    check("prefix bust via SCAN", r.calls.includes("scan") && r.data.size === 1 && r.data.has("stockists:1"));
    __setRedisForTests(null);
    check("nothing leaked into the in-memory fallback", (await cacheGet("stockists:1")) === null);
  });
  it("a broken Redis is a cache miss, never an error", async () => {
    const r = new FakeRedis();
    r.broken = true;
    __setRedisForTests(r);
    check("get → miss", (await cacheGet("k")) === null);
    await cacheSet("k", 1, 60); // must not throw
    await cacheDel("k");
    await cacheDel("k:*");
    check("set/del/prefix-del swallow the error", true);
  });
});

describe("cached endpoints are role-safe and are busted by writes", () => {
  it("medicines: second read is served from cache; a write busts it; admin inactive view never leaks to users", async () => {
    const app = await loadApp();
    const api = client(app);
    await mk.owner("cu@x.com");
    await mk.admin("ca@x.com");
    const [u, a] = [await token(app, "cu@x.com"), await token(app, "ca@x.com", "admin")];
    await M.Medicine.create({ name: "Alpha Tab" });
    await M.Medicine.create({ name: "Hidden Tab", active: false });

    const find = jest.spyOn(M.Medicine, "find");
    const first = await api("get", "/medicine", u);
    const callsAfterFirst = find.mock.calls.length;
    const second = await api("get", "/medicine", u);
    check("second read did not query MongoDB", find.mock.calls.length === callsAfterFirst && JSON.stringify(second.body) === JSON.stringify(first.body), [callsAfterFirst, find.mock.calls.length]);
    find.mockRestore();

    const adminView = await api("get", "/medicine?includeInactive=true", a);
    check("admin sees the inactive medicine", adminView.body.data.some((m: { name: string }) => m.name === "Hidden Tab"));
    const userView = await api("get", "/medicine?includeInactive=true", u);
    check("a normal user asking the same thing does not (separate cache entry)", !userView.body.data.some((m: { name: string }) => m.name === "Hidden Tab"));

    const created = await api("post", "/medicine", a, { name: "Beta Tab" });
    check("created", created.status === 201, created.body);
    check("the cached list was busted: the new medicine shows at once", (await api("get", "/medicine", u)).body.data.some((m: { name: string }) => m.name === "Beta Tab"));
  });

  it("stockists: only the public view is cached; approving one busts it", async () => {
    const app = await loadApp();
    const api = client(app);
    const a = await token(app, "ca@x.com", "admin");
    const u = await token(app, "cu@x.com");
    const pending = await mk.stockist("pend@x.com", { status: "processing", approved: false });
    check("pending stockist not in the public list", !(await api("get", "/stockist", u)).body.data.some((s: { name: string }) => s.name === pending.name));
    check("admin sees it (admin view is not served from the public cache)", (await api("get", "/stockist?status=processing", a)).body.data.some((s: { name: string }) => s.name === pending.name));
    await api("patch", `/stockist/${pending._id}/approve`, a);
    check("after approval the public list has it", (await api("get", "/stockist", u)).body.data.some((s: { name: string }) => s.name === pending.name));
  });

  it("admin dashboard is cached briefly", async () => {
    const app = await loadApp();
    const api = client(app);
    const a = await token(app, "ca@x.com", "admin");
    const before = (await api("get", "/admin/dashboard", a)).body.data.users.medicalOwners;
    await mk.owner("late-owner@x.com");
    check("within the 15 s window the number is unchanged", (await api("get", "/admin/dashboard", a)).body.data.users.medicalOwners === before);
    cacheFlush();
    check("after expiry it is fresh", (await api("get", "/admin/dashboard", a)).body.data.users.medicalOwners === before + 1);
  });
});
