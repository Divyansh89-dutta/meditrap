import { readFileSync } from "node:fs";
import { parse } from "dotenv";
import { parseEnv } from "../src/config/env.js";
import { check } from "./helpers.js";

const example = parse(readFileSync(new URL("../.env.example", import.meta.url)));
const secrets = { MONGO_URI: "mongodb://localhost/x", JWT_ACCESS_SECRET: "a".repeat(40), JWT_REFRESH_SECRET: "b".repeat(40) };

describe("environment parsing", () => {
  it("a copy of .env.example with only the required secrets filled in boots (blank optional values = not set)", () => {
    const env = parseEnv({ ...example, ...secrets });
    check("optional blanks are undefined, not errors", env.SENTRY_DSN === undefined && env.EXPO_ACCESS_TOKEN === undefined && env.REVENUECAT_SECRET_KEY === undefined);
    check("defaults survive", env.PORT === 5000 && env.SMTP_PORT === 587);
  });
  it("app version settings: blank is unset, x.y.z is accepted, anything else is refused", () => {
    const base = { ...example, ...secrets };
    check("blank ok", parseEnv({ ...base, APP_MIN_VERSION: "" }).APP_MIN_VERSION === undefined);
    check("1.2.3 ok", parseEnv({ ...base, APP_MIN_VERSION: "1.2.3", APP_LATEST_VERSION: "10.0.1" }).APP_LATEST_VERSION === "10.0.1");
    for (const bad of ["1.2", "v1.2.3", "1.2.3-beta", "latest"]) {
      let msg = ""; try { parseEnv({ ...base, APP_MIN_VERSION: bad }); } catch (e) { msg = String(e); }
      check(`rejects ${bad}`, /APP_MIN_VERSION/.test(msg), msg);
    }
  });
  it("still refuses to boot without the required secrets", () => {
    let msg = "";
    try { parseEnv({ ...example }); } catch (e) { msg = String(e); }
    check("names the missing keys", /MONGO_URI/.test(msg) && /JWT_ACCESS_SECRET/.test(msg), msg);
  });
  it("production lists every blank integration key, including PUBLIC_URL", () => {
    let msg = "";
    try { parseEnv({ ...example, ...secrets, NODE_ENV: "production" }); } catch (e) { msg = String(e); }
    for (const k of ["REVENUECAT_SECRET_KEY", "CLOUDINARY_API_KEY", "SMTP_PASS", "PUBLIC_URL"]) check(`${k} required`, msg.includes(k), msg);
    check("Razorpay is optional in production (store billing is the main path)", !msg.includes("RAZORPAY"), msg);
  });
});
