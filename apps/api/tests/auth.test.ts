import { createHash } from "node:crypto";
import { jest } from "@jest/globals";
import type { Express } from "express";
import request from "supertest";
import { M, check, client, jpeg, loadApp, login, mk, pw, startDb, stopDb } from "./helpers.js";

const uploads: string[] = [];
const deleted: string[] = [];
jest.unstable_mockModule("../src/config/cloudinary.js", () => ({
  uploadToCloudinary: async (_buf: Buffer, folder: string) => {
    await new Promise((r) => setTimeout(r, 40)); // lets concurrent requests overlap
    const id = `meditrap/test/${folder}/${uploads.length}`;
    uploads.push(id);
    return { ref: `${id}.jpg`, publicId: id, bytes: 1, resourceType: "image" };
  },
  deleteFromCloudinary: async (id: string) => void deleted.push(id),
  getCloudinary: () => ({ utils: { private_download_url: (id: string, fmt: string) => `https://api.cloudinary.com/${id}.${fmt}` } }),
}));

let app: Express;
let api: ReturnType<typeof client>;
beforeAll(async () => {
  await startDb();
  app = await loadApp();
  api = client(app);
});
afterAll(stopDb);

const img = (name: string) => ({ filename: `${name}.jpg`, contentType: "image/jpeg" });
const ownerFields = { medicalName: "City Pharmacy", ownerName: "Asha", address: "12 Main Street", email: "new@x.com", contactNo: "9876543210", drugLicenseNo: "MH-1234", password: pw };

describe("signup", () => {
  it("pharmacy: creates account, 90-day trial, tokens, stores private ref (not a URL), hides documents", async () => {
    const r = await request(app).post("/api/auth/signup").field(ownerFields).attach("drugLicenseImage", jpeg, img("lic"));
    check("201", r.status === 201, r.body);
    check("tokens + trial", r.body.accessToken && r.body.refreshToken && r.body.access.trial.daysRemaining === 90);
    check("sensitive fields stripped from response", !("password" in r.body.user) && !("drugLicenseImage" in r.body.user) && !("drugLicenseNo" in r.body.user));
    const doc = await M.User.findOne({ email: "new@x.com" }).select("+password");
    check("password hashed", doc?.password.startsWith("$2"));
    check("stores cloudinary ref, never a public URL", doc?.drugLicenseImage.endsWith(".jpg") && !doc.drugLicenseImage.startsWith("http"));
    check("licence number upper-cased, role fixed", doc?.drugLicenseNo === "MH-1234" && doc.role === "medical_owner");
    check("can use the access token", (await api("get", "/auth/me", r.body.accessToken)).status === 200);
  });

  it("duplicate email or licence → generic 409 that doesn't say which", async () => {
    const a = await request(app).post("/api/auth/signup").field(ownerFields).attach("drugLicenseImage", jpeg, img("l"));
    const b = await request(app).post("/api/auth/signup").field({ ...ownerFields, email: "other@x.com" }).attach("drugLicenseImage", jpeg, img("l"));
    check("both 409", a.status === 409 && b.status === 409);
    check("no enumeration", a.body.message === b.body.message && !/email|licen/i.test(a.body.message.replace("these details", "")));
  });

  it("validation and upload hardening", async () => {
    let r = await request(app).post("/api/auth/signup").field("email", "nope");
    check("invalid payload 400 with field errors", r.status === 400 && r.body.code === "validation_error" && r.body.errors.length > 1);
    r = await request(app).post("/api/auth/signup").field({ ...ownerFields, email: "q@x.com", password: "short" }).attach("drugLicenseImage", jpeg, img("l"));
    check("weak password rejected", r.status === 400);
    r = await request(app).post("/api/auth/signup").field({ ...ownerFields, email: "q@x.com", drugLicenseNo: "Q1234" });
    check("image required", r.status === 400 && /drugLicenseImage/.test(r.body.message));
    r = await request(app).post("/api/auth/signup").field({ ...ownerFields, email: "q@x.com", drugLicenseNo: "Q1234" }).attach("drugLicenseImage", Buffer.from("MZ not an image at all, an exe"), img("l"));
    check("file content sniffed, not trusted by mimetype", r.status === 400 && /not a valid image/.test(r.body.message));
    r = await request(app).post("/api/auth/signup").field({ ...ownerFields, email: "q@x.com", drugLicenseNo: "Q1234" }).attach("drugLicenseImage", jpeg, { filename: "a.txt", contentType: "text/plain" });
    check("bad mimetype rejected", r.status === 400);
    r = await request(app).post("/api/auth/signup").field({ ...ownerFields, email: "q@x.com", drugLicenseNo: "Q1234" }).attach("drugLicenseImage", Buffer.concat([jpeg, Buffer.alloc(5 * 1024 * 1024)]), img("big"));
    check("over 5MB rejected", r.status === 400 && /large/i.test(r.body.message), r.body);
    check("nothing was created", (await M.User.countDocuments({ email: "q@x.com" })) === 0);
  });

  it("purchaser: trial + both documents uploaded", async () => {
    const r = await request(app).post("/api/auth/purchaser-signup")
      .field({ fullName: "Ravi Kumar", email: "pur@x.com", password: pw, address: "5 Lake Road", contactNo: "9876543210" })
      .attach("aadharImage", jpeg, img("a")).attach("photo", jpeg, img("p"));
    check("201 + tokens + trial", r.status === 201 && !!r.body.accessToken && r.body.access.trial.active, r.body);
    const doc = await M.Purchaser.findOne({ email: "pur@x.com" });
    check("both refs stored privately", doc?.aadharImage.endsWith(".jpg") && doc.photo.endsWith(".jpg") && !("aadharImage" in r.body.user));
  });

  it("stockist: unapproved, no tokens, cannot log in until approved", async () => {
    const r = await request(app).post("/api/auth/stockist-signup")
      .field({ name: "Wholesale Co", phone: "9876543210", email: "wh@x.com", password: pw, licenseNumber: "WL-1234", city: "Pune", state: "MH" })
      .attach("licenseImage", jpeg, img("l"));
    check("201 no tokens", r.status === 201 && !r.body.accessToken, r.body);
    const doc = await M.Stockist.findOne({ email: "wh@x.com" });
    check("starts unapproved (old app auto-approved)", doc?.status === "processing" && doc.approved === false);
    const l = await login(app, "wh@x.com", "stockist");
    check("login blocked", l.code === "pending_approval" && !l.accessToken);
    await M.Stockist.updateOne({ email: "wh@x.com" }, { status: "approved", approved: true });
    check("login ok once approved", (await login(app, "wh@x.com", "stockist")).success === true);
  });

  it("staff: workplace validated server-side, starts pending", async () => {
    const st = await mk.stockist("work@x.com");
    const f = { fullName: "Staff One", contact: "9876543210", email: "staff@x.com", password: pw, workForType: "stockist" };
    let r = await request(app).post("/api/auth/staff-signup").field({ ...f, workForId: "64b000000000000000000000" }).attach("image", jpeg, img("i")).attach("aadharCard", jpeg, img("a"));
    check("unknown workplace 400", r.status === 400 && /workplace/i.test(r.body.message), r.body);
    r = await request(app).post("/api/auth/staff-signup").field({ ...f, workForId: String(st._id) }).attach("image", jpeg, img("i")).attach("aadharCard", jpeg, img("a"));
    check("201", r.status === 201 && !r.body.accessToken, r.body);
    const doc = await M.Staff.findOne({ email: "staff@x.com" });
    check("pending + workplace name taken from DB, not the client", doc?.approvalStatus === "pending" && doc.workForName === st.name && String(doc.stockist) === String(st._id));
    check("login blocked until approved", (await login(app, "staff@x.com", "staff")).code === "pending_approval");
  });

  it("failed create after upload deletes the orphaned files (concurrent duplicate)", async () => {
    const st = await mk.stockist("work2@x.com");
    const send = () => request(app).post("/api/auth/staff-signup")
      .field({ fullName: "Dup Staff", contact: "9876543210", email: "dup@x.com", password: pw, workForType: "stockist", workForId: String(st._id) })
      .attach("image", jpeg, img("i")).attach("aadharCard", jpeg, img("a"));
    const before = { up: uploads.length, del: deleted.length };
    const rs = await Promise.all([send(), send()]);
    check("one wins, one conflicts", rs.map((r) => r.status).sort().join() === "201,409", rs.map((r) => r.body));
    check("loser's 2 uploads were cleaned up", uploads.length - before.up === 4 && deleted.length - before.del === 2, { up: uploads.length, del: deleted.length });
    check("exactly one account", (await M.Staff.countDocuments({ email: "dup@x.com" })) === 1);
  });
});

describe("login", () => {
  beforeAll(async () => {
    await mk.owner("a@x.com");
    await mk.admin("adm@x.com");
  });

  it("success returns tokens and strips sensitive fields", async () => {
    const r = await login(app, "a@x.com");
    check("ok", r.success && r.accessToken && r.refreshToken && !r.user.password && r.access.trial.active, r);
  });
  it("wrong password / unknown account / wrong role all look identical (401)", async () => {
    const rs = await Promise.all([login(app, "a@x.com", "medical_owner", "nope12345"), login(app, "ghost@x.com"), login(app, "a@x.com", "admin"), login(app, "adm@x.com", "medical_owner")]);
    check("all invalid_credentials", rs.every((r) => r.code === "invalid_credentials" && r.message === "Invalid credentials"), rs);
  });
  it("only one request shape is accepted", async () => {
    const r = await request(app).post("/api/auth/login").send({ identifier: "a@x.com", password: pw, role: "medical_owner" });
    check("400", r.status === 400);
  });
  it("blocked states: declined / rejected → no tokens; payment states → tokens (to reach payment)", async () => {
    await mk.owner("rej@x.com", { accountStatus: "rejected" });
    await mk.owner("dec@x.com", { declined: true, approved: false });
    await mk.owner("exp@x.com", mk.expiredTrial);
    await mk.owner("sub@x.com", { subscriptionEndDate: new Date(Date.now() - 1000) });
    await mk.owner("pv@x.com", { accountStatus: "pending_admin_verification" });
    const [rej, dec, exp, sub, pv] = await Promise.all(["rej", "dec", "exp", "sub", "pv"].map((n) => login(app, `${n}@x.com`)));
    check("rejected", rej.code === "account_rejected" && !rej.accessToken);
    check("declined", dec.code === "account_declined" && !dec.accessToken);
    check("trial expired", exp.code === "trial_expired" && !!exp.accessToken && exp.paymentRequired === true);
    check("subscription expired", sub.code === "subscription_expired" && !!sub.accessToken);
    check("pending verification", pv.code === "pending_admin_verification" && !!pv.accessToken && pv.paymentRequired === false);
  });
  it("login via cross-collection roles", async () => {
    await mk.purchaser("p@x.com");
    check("purchaser", (await login(app, "p@x.com", "purchaser")).success);
    check("admin", (await login(app, "adm@x.com", "admin")).success);
  });
});

describe("refresh + logout (tokens are revocable, single-use)", () => {
  it("rotation, reuse detection revokes the whole family", async () => {
    const { refreshToken } = await login(app, "a@x.com");
    let r = await request(app).post("/api/auth/refresh").send({ refreshToken });
    check("rotates", r.status === 200 && r.body.refreshToken !== refreshToken && !!r.body.accessToken);
    const next = r.body.refreshToken;
    await M.RefreshToken.updateOne({ tokenHash: createHash("sha256").update(refreshToken).digest("hex") }, { revokedAt: new Date(Date.now() - 60_000) }); // not a lost-response retry any more
    r = await request(app).post("/api/auth/refresh").send({ refreshToken });
    check("replay → refresh_reuse", r.status === 401 && r.body.code === "refresh_reuse");
    r = await request(app).post("/api/auth/refresh").send({ refreshToken: next });
    check("…and the legitimately-rotated token is dead too", r.status === 401);
  });
  it("a lost response is survivable: the same token retried within the grace window continues the session", async () => {
    const { refreshToken } = await login(app, "a@x.com");
    const first = await request(app).post("/api/auth/refresh").send({ refreshToken });
    const retry = await request(app).post("/api/auth/refresh").send({ refreshToken }); // the app never saw `first`
    check("retry is accepted with a fresh pair", retry.status === 200 && !!retry.body.accessToken && retry.body.refreshToken !== first.body.refreshToken, retry.body);
    check("the retried chain keeps working", (await request(app).post("/api/auth/refresh").send({ refreshToken: retry.body.refreshToken })).status === 200);
    check("the superseded successor is dead (one chain only)", (await request(app).post("/api/auth/refresh").send({ refreshToken: first.body.refreshToken })).status === 401);
  });
  it("garbage / forged / access-token-as-refresh are rejected", async () => {
    const l = await login(app, "a@x.com");
    for (const refreshToken of ["x".repeat(30), l.accessToken]) check("401", (await request(app).post("/api/auth/refresh").send({ refreshToken })).status === 401);
  });
  it("logout revokes; logout all revokes every session", async () => {
    const s1 = await login(app, "a@x.com"), s2 = await login(app, "a@x.com");
    await request(app).post("/api/auth/logout").send({ refreshToken: s1.refreshToken }).expect(200);
    check("s1 dead", (await request(app).post("/api/auth/refresh").send({ refreshToken: s1.refreshToken })).status === 401);
    const s3 = await login(app, "a@x.com");
    await request(app).post("/api/auth/logout").send({ refreshToken: s3.refreshToken, all: true }).expect(200);
    check("s2 also dead", (await request(app).post("/api/auth/refresh").send({ refreshToken: s2.refreshToken })).status === 401);
  });
  it("refresh is refused for an account that has since been declined", async () => {
    await mk.stockist("soon@x.com");
    const s = await login(app, "soon@x.com", "stockist");
    await M.Stockist.updateOne({ email: "soon@x.com" }, { status: "declined", declined: true });
    check("403", (await request(app).post("/api/auth/refresh").send({ refreshToken: s.refreshToken })).status === 403);
    check("access token also stops working", (await api("get", "/auth/me", s.accessToken)).status === 403);
  });
  it("tokens are not stored in plain text", async () => {
    const l = await login(app, "a@x.com");
    check("only a hash", !JSON.stringify(await M.RefreshToken.find().lean()).includes(l.refreshToken));
  });
});

/** Waits (up to 3 s) for background work, e.g. the reset email, which is deliberately sent after the response. */
const settle = async (done: () => boolean) => { for (let i = 0; i < 60 && !done(); i++) await new Promise((r) => setTimeout(r, 50)); };

describe("password reset", () => {
  it("full flow: generic response, single-use token, old password dead, sessions revoked", async () => {
    const logs: string[] = [];
    const spy = jest.spyOn(console, "info").mockImplementation((...a: unknown[]) => void logs.push(a.join(" ")));
    const known = await request(app).post("/api/auth/forgot-password").send({ email: "a@x.com", role: "medical_owner" });
    const unknown = await request(app).post("/api/auth/forgot-password").send({ email: "ghost@x.com", role: "medical_owner" });
    await settle(() => logs.length >= 1); // the email is sent AFTER the response (so timing cannot reveal which accounts exist)
    await new Promise((r) => setTimeout(r, 100)); // ...and the unknown address must not produce one
    spy.mockRestore();
    check("identical response (no enumeration)", known.status === 200 && unknown.status === 200 && known.body.message === unknown.body.message);
    const token = /token=([0-9a-f]{64})&role=medical_owner/.exec(logs.join("\n"))?.[1];
    check("exactly one email, with a 256-bit token", !!token && logs.length === 1);
    check("the link is an https URL on this API (tappable in mail apps)", logs.join("\n").includes("https://api.example.test/reset-password?token="), logs);
    check("token stored hashed", !JSON.stringify(await M.User.findOne({ email: "a@x.com" }).select("+resetPasswordToken").lean()).includes(token!));

    const session = await login(app, "a@x.com");
    check("bad token 400", (await request(app).post("/api/auth/reset-password").send({ token: "f".repeat(64), role: "medical_owner", newPassword: "NewPassw0rd!" })).status === 400);
    check("wrong role can't use the token", (await request(app).post(`/api/auth/reset-password/${token}`).send({ role: "stockist", newPassword: "NewPassw0rd!" })).status === 400);
    check("weak new password 400", (await request(app).post(`/api/auth/reset-password/${token}`).send({ role: "medical_owner", newPassword: "short" })).status === 400);
    check("reset ok", (await request(app).post(`/api/auth/reset-password/${token}`).send({ role: "medical_owner", newPassword: "NewPassw0rd!" })).status === 200);
    check("old password dead, new works", (await login(app, "a@x.com")).code === "invalid_credentials" && (await login(app, "a@x.com", "medical_owner", "NewPassw0rd!")).success === true);
    check("existing sessions revoked", (await request(app).post("/api/auth/refresh").send({ refreshToken: session.refreshToken })).status === 401);
    check("token is single-use", (await request(app).post("/api/auth/reset-password").send({ token, role: "medical_owner", newPassword: "Another1234!" })).status === 400);
  });
  it("expired token refused", async () => {
    await mk.owner("exp2@x.com");
    const logs: string[] = [];
    const spy = jest.spyOn(console, "info").mockImplementation((...a: unknown[]) => void logs.push(a.join(" ")));
    await request(app).post("/api/auth/forgot-password").send({ email: "exp2@x.com", role: "medical_owner" });
    await settle(() => logs.length >= 1);
    spy.mockRestore();
    const token = /token=([0-9a-f]{64})/.exec(logs.join("\n"))![1];
    await M.User.updateOne({ email: "exp2@x.com" }, { resetPasswordExpires: new Date(Date.now() - 1000) });
    check("400", (await request(app).post("/api/auth/reset-password").send({ token, role: "medical_owner", newPassword: "NewPassw0rd!" })).status === 400);
  });
});

describe("profile + public lookups", () => {
  it("PUT /profile updates only whitelisted fields", async () => {
    const t = (await login(app, "adm@x.com", "admin")).accessToken;
    check("admin can't use the pharmacy profile route", (await api("put", "/auth/profile", t, { ownerName: "X" })).status === 403);
    await mk.owner("prof@x.com");
    const tk = (await login(app, "prof@x.com")).accessToken;
    const r = await api("put", "/auth/profile", tk, { ownerName: "Renamed", role: "admin", email: "evil@x.com" });
    const d = await M.User.findOne({ ownerName: "Renamed" });
    check("updated, no escalation", r.status === 200 && d?.role === "medical_owner" && d.email === "prof@x.com", r.body);
    check("empty update 400", (await api("put", "/auth/profile", tk, {})).status === 400);
  });
  it("workplace search is minimal, capped and needs 2+ chars", async () => {
    check("needs q", (await request(app).get("/api/auth/workplaces?q=a")).status === 400);
    const r = await request(app).get("/api/auth/medical-owners?q=Pharma");
    check("only _id + name", r.status === 200 && r.body.data.length > 0 && Object.keys(r.body.data[0]).sort().join() === "_id,name", r.body);
    const s = await request(app).get("/api/auth/workplaces?type=stockist&q=Stock");
    check("stockists list name+city only, approved only", s.status === 200 && s.body.data.every((x: { name: string }) => !x.name.includes("soon@x.com")), s.body);
    check("regex chars are escaped", (await request(app).get("/api/auth/workplaces?q=.*")).body.data.length === 0);
  });
});
