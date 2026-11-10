import { Types } from "mongoose";
import { endpoints } from "../src/docs/catalog.js";
import { openApiDocument } from "../src/docs/openapi.js";
import { buildPostman } from "../src/docs/postman.js";
import request from "supertest";
import { check, loadApp, mk, startDb, stopDb, token } from "./helpers.js";

beforeAll(startDb);
afterAll(stopDb);

describe("API docs stay in sync with the real routes", () => {
  it("every documented endpoint exists (probed as admin; a missing route returns 'Route not found')", async () => {
    const app = await loadApp();
    await mk.admin("admin@x.com");
    // Anonymous requests get 401 from the auth gate even for routes that don't exist, so probe as an admin.
    const auth = `Bearer ${await token(app, "admin@x.com", "admin")}`;
    const missing: string[] = [];
    for (const e of endpoints) {
      const path = e.path.replace(/\{\w+\}/g, () => String(new Types.ObjectId()));
      const r = await request(app)[e.method](`/api${path}`).set("Authorization", auth);
      if (r.status === 404 && r.body.code === "not_found" && r.body.message === "Route not found") missing.push(`${e.method.toUpperCase()} ${e.path}`);
    }
    check("no documented route is missing", missing.length === 0, missing);
  });

  it("OpenAPI covers every catalog entry with security and request bodies", () => {
    const ops = Object.values(openApiDocument.paths).flatMap((p) => Object.values(p as Record<string, { security?: unknown; requestBody?: unknown }>));
    check("same number of operations", ops.length === endpoints.length, { ops: ops.length, endpoints: endpoints.length });
    const login = (openApiDocument.paths as Record<string, any>)["/auth/login"].post;
    check("login is public", !login.security && !!login.requestBody);
    const demand = (openApiDocument.paths as Record<string, any>)["/demand"].post;
    check("demand needs bearer + has a schema", demand.security[0].bearerAuth && demand.requestBody.content["application/json"].schema.properties.lines);
    const signup = (openApiDocument.paths as Record<string, any>)["/auth/signup"].post;
    check("multipart file field documented as binary", signup.requestBody.content["multipart/form-data"].schema.properties.drugLicenseImage.format === "binary");
  });

  it("every Postman request points at a catalog route", () => {
    const c = buildPostman();
    const items = c.item.flatMap((f) => f.item);
    check("same count", items.length === endpoints.length);
    check("login saves tokens", JSON.stringify(items.find((i) => i.name.startsWith("Sign in"))).includes("accessToken"));
    check("uses a base-url variable and bearer auth", items.every((i) => i.request.url.raw.startsWith("{{baseUrl}}/api/")) && c.auth.type === "bearer");
  });

  it("catalog access levels match reality for sensitive routes", () => {
    const find = (m: string, p: string) => endpoints.find((e) => e.method === m && e.path === p)!;
    check("demand create is owner-only", JSON.stringify(find("post", "/demand").access) === '["medical_owner"]');
    check("company create is admin-only", JSON.stringify(find("post", "/company").access) === '["admin"]');
    check("payment routes are not behind the subscription gate", !find("post", "/payment/create-order").gated && !find("delete", "/user/account").gated);
  });
});
