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
    process.env.CATALOG_CACHE_IN_TEST = "1"; // caching is off in tests by default (they write straight to the DB)
    try {
      const { getCatalog, bustCatalog } = await import("../src/services/catalogCache.js");
      const spy = jest.spyOn(M.Medicine, "find");
      bustCatalog();
      const a = await getCatalog();
      const b = await getCatalog();
      check("second call reuses the first result, one query", a === b && spy.mock.calls.length === 1, spy.mock.calls.length);
      bustCatalog();
      check("after busting it reloads", (await getCatalog()) !== a && spy.mock.calls.length === 2);

      bustCatalog();
      spy.mockImplementationOnce((() => ({ select: () => ({ lean: () => Promise.reject(new Error("db down")) }) })) as never);
      await expect(getCatalog()).rejects.toThrow("db down");
      const recovered = await getCatalog();
      check("a failed load is not cached", Array.isArray(recovered[0]));
      spy.mockRestore();
    } finally {
      delete process.env.CATALOG_CACHE_IN_TEST;
    }
  });
});
