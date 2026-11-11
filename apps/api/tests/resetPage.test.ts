import request from "supertest";
import { check, loadApp } from "./helpers.js";

const token = "a1".repeat(32);

describe("GET /reset-password (target of the reset email)", () => {
  it("serves a page that hands off to the app, never caches it, and never leaks the token onward", async () => {
    const r = await request(await loadApp()).get(`/reset-password?token=${token}&role=medical_owner`);
    check("200 html", r.status === 200 && /text\/html/.test(r.headers["content-type"] ?? ""));
    check("deep link to the app, with token and role", r.text.includes(`meditrapapp://reset-password?token=${token}&role=medical_owner`));
    check("auto-open + manual button", r.text.includes('http-equiv="refresh"') && r.text.includes('class="btn"'));
    check("not cacheable, no referrer, no scripts, no third-party resources", r.headers["cache-control"] === "no-store" && r.headers["referrer-policy"] === "no-referrer" && !/<script|https?:\/\//.test(r.text.replace(/meditrapapp:\/\//g, "")));
  });
  it("rejects anything that is not a 64-hex token and a known role, and echoes nothing back", async () => {
    const app = await loadApp();
    for (const q of [
      "token=short&role=medical_owner",
      `token=${token}&role=hacker`,
      `token=${token}`,
      `token="><script>alert(1)</script>&role=medical_owner`,
      `token=${token}&role=medical_owner"><img src=x onerror=alert(1)>`,
    ]) {
      const r = await request(app).get(`/reset-password?${q}`);
      check(`400 for ${q.slice(0, 40)}`, r.status === 400 && !r.text.includes("alert(1)") && !r.text.includes("hacker"), r.text.slice(0, 80));
    }
    check("repeated params (array) are rejected too", (await request(app).get(`/reset-password?token=${token}&token=${token}&role=medical_owner`)).status === 400);
  });
});
