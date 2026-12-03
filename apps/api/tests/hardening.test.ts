import { jest } from "@jest/globals";
import { M, check, mk, startDb, stopDb } from "./helpers.js";

beforeAll(startDb);
afterAll(stopDb);

describe("log retention matches the privacy policy (12 months)", () => {
  it("EventLog and AdminAudit have a TTL index of 365 days", async () => {
    for (const [name, model] of [["EventLog", M.EventLog], ["AdminAudit", M.AdminAudit]] as const) {
      const idx = await model.collection.indexes();
      check(`${name} TTL`, idx.some((i) => i.key?.createdAt === 1 && i.expireAfterSeconds === 365 * 86_400), idx);
    }
  });
});

describe("catalogue cache for demand distribution", () => {
  it("loads once per TTL window, reloads after being busted, and never keeps a failure", async () => {
    process.env.CACHE_IN_TEST = "1"; // caching is off in tests by default (they write straight to the DB)
    try {
      const { getCatalog, bustCatalog } = await import("../src/services/catalogCache.js");
      const spy = jest.spyOn(M.Medicine, "find");
      bustCatalog();
      const a = await getCatalog();
      const b = await getCatalog();
      check("second call is served from the cache: same data, one query", JSON.stringify(a) === JSON.stringify(b) && spy.mock.calls.length === 1, spy.mock.calls.length);
      bustCatalog();
      await getCatalog();
      check("after busting it reloads", spy.mock.calls.length === 2, spy.mock.calls.length);

      bustCatalog();
      spy.mockImplementationOnce((() => ({ select: () => ({ lean: () => Promise.reject(new Error("db down")) }) })) as never);
      await expect(getCatalog()).rejects.toThrow("db down");
      const recovered = await getCatalog();
      check("a failed load is not cached", Array.isArray(recovered[0]));
      spy.mockRestore();
    } finally {
      delete process.env.CACHE_IN_TEST;
    }
  });
});

describe("medicine search uses the indexed prefix path, with a contains fallback", () => {
  it("prefix hits come from the lower-cased index; unmatched text falls back to contains; updates keep the copies in step", async () => {
    const { medicineSearchFilter, backfillMedicineSearch } = await import("../src/services/medicineSearch.js");
    await M.Medicine.create({ name: "Dolo 650", genericName: "Paracetamol" });
    await M.Medicine.create({ name: "Crocin Advance", genericName: "Paracetamol" });
    const f = await medicineSearchFilter("PARA");
    check("prefix filter chosen (uses the index)", JSON.stringify(f).includes("nameLower"), f);
    check("matches by generic prefix, case-insensitively", (await M.Medicine.find(f)).length === 2);
    const explain = await M.Medicine.find(f).explain("queryPlanner");
    check("the plan uses an index, not a collection scan", /IXSCAN/.test(JSON.stringify(explain)), JSON.stringify(explain).slice(0, 300));
    const g = await medicineSearchFilter("650");
    check("'650' is not a prefix of anything: falls back to contains", !JSON.stringify(g).includes("nameLower") && (await M.Medicine.find(g)).length === 1);
    check("special characters are escaped (no regex errors)", (await M.Medicine.find(await medicineSearchFilter("a.*(b"))).length === 0);

    await M.Medicine.collection.insertOne({ name: "Legacy Syrup", active: true }); // written before the search copies existed
    await backfillMedicineSearch();
    check("backfill fills old rows", (await M.Medicine.findOne({ name: "Legacy Syrup" }))?.nameLower === "legacy syrup");
  });
});

describe("concurrent upload cap", () => {
  it("refuses new uploads (503) while 3 are in flight, and frees the slot when one finishes or the client drops", async () => {
    const { EventEmitter } = await import("node:events");
    const { limitConcurrentUploads } = await import("../src/middlewares/upload.js");
    const mw = limitConcurrentUploads(3);
    const res = () => new EventEmitter();
    const call = (r: InstanceType<typeof EventEmitter>) => { let err: unknown; try { mw({} as never, r as never, () => undefined); } catch (e) { err = e; } return err as { status?: number; code?: string } | undefined; };
    const [a, b, c] = [res(), res(), res()];
    check("first three are admitted", !call(a) && !call(b) && !call(c));
    const refused = call(res());
    check("the fourth gets 503 busy", refused?.status === 503 && refused?.code === "busy", refused);
    a.emit("finish");
    check("a finished upload frees a slot", !call(res()));
    b.emit("close");
    b.emit("finish"); // close + finish must not release twice
    check("a dropped connection frees one slot, only once", !call(res()) && call(res())?.status === 503);
  });
});

describe("compression and cache headers", () => {
  it("gzips big JSON lists; sets private, per-account cache headers on read-only catalogue routes; leaves the rest alone", async () => {
    const request = (await import("supertest")).default;
    const { loadApp, client, token } = await import("./helpers.js");
    await mk.owner("c1@x.com");
    await mk.admin("cadmin@x.com");
    await M.Medicine.insertMany(Array.from({ length: 40 }, (_, i) => ({ name: `Medicine number ${i}`, genericName: "Generic", nameLower: `medicine number ${i}`, genericLower: "generic" })));
    const app = await loadApp();
    const api = client(app);
    const [u, a] = [await token(app, "c1@x.com"), await token(app, "cadmin@x.com", "admin")];

    const big = await request(app).get("/api/medicine?limit=40").set("Authorization", `Bearer ${u}`).set("Accept-Encoding", "gzip");
    check("gzip on a large list", big.headers["content-encoding"] === "gzip" && big.body.data.length === 40, big.headers);
    check("tiny responses are not compressed", !(await request(app).get("/health").set("Accept-Encoding", "gzip")).headers["content-encoding"]);

    const med = await api("get", "/medicine", u);
    check("medicine: private, 60 s, varies by account", med.headers["cache-control"] === "private, max-age=60" && /authorization/i.test(med.headers["vary"] ?? ""), med.headers);
    check("company 120 s", (await api("get", "/company", u)).headers["cache-control"] === "private, max-age=120");
    check("stockist 60 s", (await api("get", "/stockist", u)).headers["cache-control"] === "private, max-age=60");
    const ads = await api("get", "/ads", u);
    check("ads: 60 s and NO stale-while-revalidate (their media URLs expire after 5 min)", ads.headers["cache-control"] === "private, max-age=60", ads.headers);
    check("admins are never cached on these lists (they edit them)", (await api("get", "/medicine", a)).headers["cache-control"] === "no-store");
    check("admin dashboard: 15 s", (await api("get", "/admin/dashboard", a)).headers["cache-control"] === "private, max-age=15");

    check("announcements are per-user (read state): no cache header", !(await api("get", "/announcements", u)).headers["cache-control"]);
    check("demand data is live: no cache header", !(await api("get", "/demand", u)).headers["cache-control"]);
    check("auth/me: no cache header", !(await api("get", "/auth/me", u)).headers["cache-control"]);
  });
});

describe("ETag revalidation (Express built-in, no custom middleware needed)", () => {
  it("res.json responses carry a weak ETag and answer a matching If-None-Match with 304, also when gzipped; other content never matches", async () => {
    const request = (await import("supertest")).default;
    const { loadApp, token } = await import("./helpers.js");
    await mk.owner("etag@x.com");
    await mk.admin("etagadmin@x.com");
    await M.Medicine.insertMany(Array.from({ length: 30 }, (_, i) => ({ name: `Etag medicine ${i}`, genericName: "G", nameLower: `etag medicine ${i}`, genericLower: "g" })));
    await M.Medicine.create({ name: "Etag hidden", active: false, nameLower: "etag hidden" });
    const app = await loadApp();
    const [u, a] = [await token(app, "etag@x.com"), await token(app, "etagadmin@x.com", "admin")];
    const get = (tk: string, path: string, etag?: string) => {
      const r = request(app).get(path).set("Authorization", `Bearer ${tk}`).set("Accept-Encoding", "gzip");
      return etag ? r.set("If-None-Match", etag) : r;
    };

    const first = await get(u, "/api/medicine?limit=30");
    const etag = first.headers["etag"] as string;
    check("weak ETag present on a gzipped JSON list", /^W\//.test(etag) && first.headers["content-encoding"] === "gzip", first.headers);
    const again = await get(u, "/api/medicine?limit=30", etag);
    check("304 with no body, still private and varying by account", again.status === 304 && !again.text && again.headers["cache-control"] === "private, max-age=60" && /authorization/i.test(again.headers["vary"] ?? ""), again.headers);
    const other = await get(a, "/api/medicine?limit=30&includeInactive=true", etag);
    check("a different response (admin's inactive view) is NOT 304 for that ETag", other.status === 200 && other.body.data.some((m: { name: string }) => m.name === "Etag hidden"));
    check("a changed list gets a new ETag", (await (async () => { await M.Medicine.create({ name: "Etag new", nameLower: "etag new" }); return get(u, "/api/medicine?limit=30", etag); })()).status === 200);
  });
});
