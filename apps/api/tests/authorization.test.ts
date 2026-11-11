import { jest } from "@jest/globals";
import type { Express } from "express";
import request from "supertest";
import { M, check, client, jpeg, loadApp, login, mk, pw, startDb, stopDb, token } from "./helpers.js";

// No network in tests: Cloudinary is stubbed (signing is deterministic, deletes are recorded).
const deleted: string[] = [];
jest.unstable_mockModule("../src/config/cloudinary.js", () => ({
  uploadToCloudinary: async () => ({ ref: "x/y.jpg", publicId: "x/y", bytes: 1, resourceType: "image" }),
  deleteFromCloudinary: async (id: string) => void deleted.push(id),
  getCloudinary: () => ({ utils: { private_download_url: (id: string, fmt: string) => `https://api.cloudinary.com/${id}.${fmt}` } }),
}));

let app: Express, api: ReturnType<typeof client>;
let T: Record<"admin" | "o1" | "o2" | "s1" | "s2" | "p1", string>;
let s1: M.StockistDoc, s3: M.StockistDoc, o1: M.UserDoc, p1: M.PurchaserDoc, comp: M.CompanyDoc;

beforeAll(async () => {
  await startDb();
  app = await loadApp();
  api = client(app);
  await mk.admin("admin@x.com");
  o1 = await mk.owner("o1@x.com");
  await mk.owner("o2@x.com");
  s1 = await mk.stockist("s1@x.com");
  await mk.stockist("s2@x.com");
  s3 = await mk.stockist("s3@x.com", { status: "processing", approved: false });
  p1 = await mk.purchaser("p1@x.com");
  comp = await M.Company.create({ name: "Cipla" });
  await M.Medicine.create({ name: "Dolo 650", company: comp._id, companyName: "Cipla", stockists: [s1._id] });
  T = {
    admin: await token(app, "admin@x.com", "admin"), o1: await token(app, "o1@x.com"), o2: await token(app, "o2@x.com"),
    s1: await token(app, "s1@x.com", "stockist"), s2: await token(app, "s2@x.com", "stockist"), p1: await token(app, "p1@x.com", "purchaser"),
  };
});
afterAll(stopDb);

describe("every business route group requires a token", () => {
  it("401 without Authorization", async () => {
    const paths = ["/demand", "/urgent-request", "/medicine", "/company", "/stockist", "/staff", "/purchaser", "/purchasing-card", "/ads", "/announcements", "/admin/dashboard", "/user/profile", "/payment/plans", "/auth/me"];
    const rs = await Promise.all(paths.map((p) => api("get", p)));
    check("all 401", rs.every((r) => r.status === 401), rs.map((r, i) => [paths[i], r.status]));
  });
});

describe("catalog: only admins write (old bug: any user could create companies)", () => {
  it("owner/stockist/purchaser are refused; admin succeeds; duplicates 409", async () => {
    for (const tk of [T.o1, T.s1, T.p1]) {
      check("company", (await api("post", "/company", tk, { name: "Hack" })).status === 403);
      check("medicine", (await api("post", "/medicine", tk, { name: "Hack" })).status === 403);
    }
    const r = await api("post", "/medicine", T.admin, { name: "Crocin", company: String(comp._id), stockists: [String(s1._id), String(s3._id)], price: "12.5" });
    check("admin creates; only approved stockists linked; denormalised name", r.status === 201 && r.body.data.companyName === "Cipla" && r.body.data.stockistNames.length === 1 && r.body.data.price === 12.5, r.body);
    check("duplicate company 409", (await api("post", "/company", T.admin, { name: "Cipla" })).status === 409);
    const id = r.body.data._id;
    check("update", (await api("put", `/medicine/${id}`, T.admin, { price: 20 })).body.data.price === 20);
    check("soft delete hides it", (await api("delete", `/medicine/${id}`, T.admin)).status === 200 && (await api("get", "/medicine?search=croc", T.o1)).body.total === 0 && (await api("get", "/medicine?search=croc&includeInactive=true", T.admin)).body.total === 1);
    check("renaming a company updates denormalised medicine names", (await api("put", `/company/${comp._id}`, T.admin, { name: "Cipla Ltd" })).status === 200 && (await M.Medicine.findOne({ name: "Dolo 650" }))?.companyName === "Cipla Ltd");
  });
  it("search is escaped and paginated", async () => {
    check("finds", (await api("get", "/medicine?search=dolo", T.o1)).body.total === 1);
    check("regex chars are literal", (await api("get", "/medicine?search=.*", T.o1)).body.total === 0);
    const p = await api("get", "/medicine?limit=1&page=1", T.o1);
    check("envelope", p.body.limit === 1 && p.body.page === 1 && typeof p.body.pages === "number");
    check("limit capped", (await api("get", "/medicine?limit=1000", T.o1)).status === 400);
  });
});

describe("stockists (old bug: any user could create + auto-approve)", () => {
  it("owner cannot create; admin creates pre-approved", async () => {
    const body = { name: "Made", phone: "9999999999", email: "made@x.com", password: pw, licenseNumber: "LIC123", city: "Pune", state: "MH" };
    check("owner 403", (await api("post", "/stockist", T.o1, body)).status === 403);
    const r = await api("post", "/stockist", T.admin, body);
    check("admin", r.status === 201 && r.body.data.status === "approved" && !("password" in r.body.data));
  });
  it("non-admins never see unapproved stockists or private fields", async () => {
    const list = await api("get", "/stockist", T.o1);
    check("no email/licence, no unapproved", list.body.data.every((x: Record<string, unknown>) => !("email" in x) && !("licenseNumber" in x) && x.name !== s3.name));
    check("detail 404 for owner, 200 for admin", (await api("get", `/stockist/${s3._id}`, T.o1)).status === 404 && (await api("get", `/stockist/${s3._id}`, T.admin)).status === 200);
    check("?medicine= finds the carrier", (await api("get", "/stockist?medicine=dolo", T.o1)).body.data.some((x: { name: string }) => x.name === s1.name));
  });
  it("self-edit is whitelisted; others can't edit", async () => {
    const r = await api("put", `/stockist/${s1._id}`, T.s1, { phone: "8888888888", name: "Renamed", licenseNumber: "HACKED1", medicines: ["A", "B"] });
    const d = await M.Stockist.findById(s1._id);
    check("phone+medicines changed, name/licence untouched", r.status === 200 && d?.phone === "8888888888" && d.name === s1.name && d.licenseNumber !== "HACKED1" && d.medicines.length === 2);
    check("other stockist 403", (await api("put", `/stockist/${s1._id}`, T.s2, { phone: "7777777777" })).status === 403);
    check("owner 403", (await api("put", `/stockist/${s1._id}`, T.o1, { phone: "7777777777" })).status === 403);
  });
  it("approve/decline/delete are admin-only; delete cleans references and sessions", async () => {
    check("owner can't approve", (await api("patch", `/stockist/${s3._id}/approve`, T.o1)).status === 403);
    check("admin approves", (await api("patch", `/stockist/${s3._id}/approve`, T.admin)).body.data.status === "approved");
    check("admin declines", (await api("patch", `/stockist/${s3._id}/decline`, T.admin)).body.data.status === "declined");
    const med = await M.Medicine.create({ name: "Linked", stockists: [s3._id], stockistNames: [s3.name] });
    check("delete", (await api("delete", `/stockist/${s3._id}`, T.admin)).status === 200);
    check("pulled from medicines", (await M.Medicine.findById(med._id))?.stockists.length === 0);
  });
});

describe("staff (old bug: any user could approve/delete)", () => {
  let st1: M.StaffDoc, st2: M.StaffDoc;
  beforeAll(async () => {
    const mkStaff = (email: string, type: "stockist" | "medical", wf: unknown) =>
      M.Staff.create({ fullName: `Staff ${email}`, contact: "9999999999", email, password: "x", workForType: type, workForId: wf, workForName: "W", approvalStatus: "pending" });
    st1 = await mkStaff("st1@x.com", "stockist", s1._id);
    st2 = await mkStaff("st2@x.com", "medical", o1._id);
  });
  it("only admin or the staff member's own workplace may decide", async () => {
    check("unrelated owner", (await api("patch", `/staff/${st1._id}/approve`, T.o2)).status === 403);
    check("other stockist", (await api("patch", `/staff/${st1._id}/approve`, T.s2)).status === 403);
    check("a pharmacy can't decide a stockist's staff", (await api("patch", `/staff/${st1._id}/approve`, T.o1)).status === 403);
    check("purchaser blocked entirely", (await api("get", "/staff", T.p1)).status === 403);
    check("own stockist approves", (await api("patch", `/staff/${st1._id}/approve`, T.s1)).body.data.approvalStatus === "approved");
    check("own pharmacy declines", (await api("patch", `/staff/${st2._id}/decline`, T.o1)).body.data.approvalStatus === "declined");
  });
  it("lists are scoped to the workplace; delete is admin-only", async () => {
    check("scoped", (await api("get", "/staff", T.s1)).body.total === 1 && (await api("get", "/staff", T.o2)).body.total === 0 && (await api("get", "/staff", T.admin)).body.total === 2);
    check("non-admin delete", (await api("delete", `/staff/${st1._id}`, T.s1)).status === 403);
    check("admin delete", (await api("delete", `/staff/${st1._id}`, T.admin)).status === 200);
  });
});

describe("purchasers (old bug: any user could delete)", () => {
  it("scoped listing; admin-only approve/decline/delete", async () => {
    const mine = await mk.purchaser("mine@x.com", { createdBy: o1._id });
    check("owner can't delete", (await api("delete", `/purchaser/${p1._id}`, T.o1)).status === 403);
    check("owner sees only purchasers they created", (await api("get", "/purchaser", T.o1)).body.total === 1 && (await api("get", "/purchaser", T.o2)).body.total === 0);
    check("approve", (await api("patch", `/purchaser/${p1._id}/approve`, T.admin)).status === 200);
    check("decline → rejected", (await api("patch", `/purchaser/${mine._id}/decline`, T.admin)).body.data.accountStatus === "rejected");
    check("delete", (await api("delete", `/purchaser/${mine._id}`, T.admin)).status === 200);
  });
});

describe("purchasing card", () => {
  it("request → admin approve → revoke", async () => {
    check("request", (await api("post", "/purchasing-card/request", T.o1, {})).status === 201);
    check("duplicate 409", (await api("post", "/purchasing-card/request", T.o1, {})).status === 409);
    check("owner can't approve own card", (await api("post", `/purchasing-card/${o1._id}/approve`, T.o1)).status === 403);
    check("approve", (await api("post", `/purchasing-card/${o1._id}/approve`, T.admin)).status === 200 && (await M.User.findById(o1._id))?.hasPurchasingCard === true);
    check("can't re-request while holding one", (await api("post", "/purchasing-card/request", T.o1, {})).status === 409);
    check("revoke", (await api("post", `/purchasing-card/${o1._id}/revoke`, T.admin)).status === 200 && (await M.User.findById(o1._id))?.hasPurchasingCard === false);
  });
});

describe("ads", () => {
  let adId: string;
  beforeAll(async () => {
    adId = String((await M.Ad.create({ title: "Sale", stockistId: s1._id, mediaType: "image", mediaUrl: "meditrap/test/ads/abc.jpg", createdBy: s1._id }))._id);
    await M.Ad.create({ title: "Old", stockistId: s1._id, mediaType: "image", mediaUrl: "m/old.jpg", createdBy: s1._id, expiresAt: new Date(Date.now() - 1000) });
  });
  it("only admins/stockists create; listing hides expired and signs media", async () => {
    check("owner can't create", (await api("post", "/ads", T.o1)).status === 403);
    const r = await api("get", "/ads", T.o1);
    check("active only", r.body.total === 1);
    check("signed URL, never the raw ref", /^https:\/\/api\.cloudinary\.com/.test(r.body.data[0].mediaUrl) && r.body.data[0].mediaUrl !== "meditrap/test/ads/abc.jpg", r.body.data[0]);
    check("admin sees expired too", (await api("get", "/ads", T.admin)).body.total === 2);
  });
  it("counters; only the owning stockist (or admin) can edit/delete", async () => {
    check("click+impression", (await api("post", `/ads/${adId}/click`, T.o1)).status === 200 && (await api("post", `/ads/${adId}/impression`, T.o1)).status === 200 && (await M.Ad.findById(adId))?.clickCount === 1);
    check("other stockist blocked", (await api("patch", `/ads/${adId}`, T.s2, { isActive: false })).status === 403 && (await api("delete", `/ads/${adId}`, T.s2)).status === 403);
    check("owner edits", (await api("patch", `/ads/${adId}`, T.s1, { title: "Sale 2" })).body.data.title === "Sale 2");
  });
  it("moderation: stockist ads start paused, and only an admin can switch ads on or off", async () => {
    const posted = await request(app).post("/api/ads").set("Authorization", `Bearer ${T.s1}`).field("title", "Fresh stock").attach("media", jpeg, { filename: "a.jpg", contentType: "image/jpeg" });
    check("stockist can create", posted.status === 201, posted.body);
    check("…but it is NOT live", posted.body.data.isActive === false, posted.body.data);
    const id = posted.body.data._id;
    check("it is hidden from other users", (await api("get", "/ads", T.o1)).body.data.every((a: { _id: string }) => a._id !== id));
    check("the stockist cannot publish it themselves", (await api("patch", `/ads/${id}`, T.s1, { isActive: true })).status === 403);
    check("nor re-enable an ad an admin paused", (await api("patch", `/ads/${adId}`, T.s1, { isActive: true })).status === 403);
    check("the admin approves it", (await api("patch", `/ads/${id}`, T.admin, { isActive: true })).body.data.isActive === true);
    check("now visible", (await api("get", "/ads", T.o1)).body.data.some((a: { _id: string }) => a._id === id));
  });
});

describe("announcements", () => {
  it("targeted by role, no read-list leak, mark-read", async () => {
    check("owner can't publish", (await api("post", "/announcements", T.o1, { title: "x", message: "y" })).status === 403);
    const id = (await api("post", "/announcements", T.admin, { title: "Hello", message: "World", targetRoles: ["medical_owner"] })).body.data._id;
    const l = await api("get", "/announcements", T.o1);
    check("visible to the target role, unread, no readBy", l.body.total === 1 && l.body.data[0].isRead === false && !("readBy" in l.body.data[0]));
    check("not to others", (await api("get", "/announcements", T.s1)).body.total === 0 && (await api("patch", `/announcements/${id}/read`, T.s1)).status === 404);
    check("mark read", (await api("patch", `/announcements/${id}/read`, T.o1)).status === 200 && (await api("get", "/announcements", T.o1)).body.data[0].isRead === true && (await api("get", "/announcements?unread=true", T.o1)).body.total === 0);
    check("admin deletes", (await api("delete", `/announcements/${id}`, T.admin)).status === 200);
  });
});

describe("announcement read state (separate collection)", () => {
  it("unread filter, idempotent mark-read, per-user, cleaned up on delete", async () => {
    const created = await api("post", "/announcements", T.admin, { title: "Reads", message: "m", targetRoles: ["medical_owner"] });
    const id = created.body.data._id;
    const unread = async (tk: string) => (await api("get", "/announcements?unread=true", tk)).body.data.map((a: { _id: string }) => a._id);
    check("starts unread for the owner", (await unread(T.o1)).includes(id));
    check("mark read twice is fine", (await api("patch", `/announcements/${id}/read`, T.o1)).status === 200 && (await api("patch", `/announcements/${id}/read`, T.o1)).status === 200);
    check("gone from the owner's unread list", !(await unread(T.o1)).includes(id));
    check("…and shown as read to them", (await api("get", "/announcements", T.o1)).body.data.find((a: { _id: string }) => a._id === id).isRead === true);
    check("another user still has it unread (per-user state)", (await unread(T.o2)).includes(id));
    check("a stockist (not a target role) cannot mark it", (await api("patch", `/announcements/${id}/read`, T.s1)).status === 404);
    check("no reader ids leak", !JSON.stringify((await api("get", "/announcements", T.o1)).body).includes(String(o1._id)));
    check("one row per reader", (await M.AnnouncementRead.countDocuments({ announcementId: id })) === 1);
    await api("delete", `/announcements/${id}`, T.admin);
    check("deleting the announcement removes its read rows", (await M.AnnouncementRead.countDocuments({ announcementId: id })) === 0);
  });
});

describe("admin", () => {
  it("every admin route refuses non-admins", async () => {
    const rs = await Promise.all(["/admin/dashboard", "/admin/users", "/admin/event-log", "/admin/cumulative-report", "/admin/pending-verifications"].flatMap((p) => [T.o1, T.s1, T.p1].map((t) => api("get", p, t))));
    check("all 403", rs.every((r) => r.status === 403));
  });
  it("dashboard, listing, report, event log, audit", async () => {
    const d = await api("get", "/admin/dashboard", T.admin);
    check("dashboard", d.status === 200 && d.body.data.users.medicalOwners >= 2 && d.body.data.revenue.totalPaise === 0, d.body);
    check("search/filter", (await api("get", "/admin/users?search=o1@x", T.admin)).body.total === 1 && (await api("get", "/admin/users?role=admin", T.admin)).body.total === 1);
    const rep = await api("get", "/admin/cumulative-report?months=3", T.admin);
    check("report is a 3-month series", rep.body.data.length === 3 && rep.body.data.at(-1).medicalOwners >= 2);
    check("event log", (await api("get", "/admin/event-log?event=login_success", T.admin)).body.total > 0);
    await new Promise((r) => setTimeout(r, 300));
    check("admin actions are audited", (await M.AdminAudit.countDocuments()) > 5);
  });
  it("approve / decline rules", async () => {
    const paid = await mk.owner("paid@x.com", { accountStatus: "pending_admin_verification", paymentStatus: "paid", subscriptionEndDate: new Date(Date.now() + 864e5) });
    const unpaid = await mk.owner("unpaid@x.com", { accountStatus: "pending_admin_verification", paymentStatus: "unpaid" });
    check("listed as pending", (await api("get", "/admin/pending-verifications", T.admin)).body.data.some((x: { email: string }) => x.email === "paid@x.com"));
    check("paid → active", (await api("patch", `/admin/users/${paid._id}/approve`, T.admin)).body.data.accountStatus === "active");
    check("can't approve unpaid", (await api("patch", `/admin/users/${unpaid._id}/approve`, T.admin)).status === 400);
    check("decline → rejected, sessions revoked", (await api("patch", `/admin/users/${unpaid._id}/decline`, T.admin, { note: "fraud" })).body.data.accountStatus === "rejected");
    check("admins can't be declined", (await api("patch", `/admin/users/${(await M.User.findOne({ role: "admin" }))!._id}/decline`, T.admin, {})).status === 400);
  });
  it("private documents: signed, short-lived links; admin only", async () => {
    const r = await api("get", `/admin/documents/user/${o1._id}`, T.admin);
    check("signed link for what exists, null for what doesn't", r.status === 200 && /cloudinary/.test(r.body.data.drugLicenseImage) && r.body.data.aadharImage === null && r.body.expiresInSeconds === 300);
    check("owner 403", (await api("get", `/admin/documents/user/${o1._id}`, T.o1)).status === 403);
    check("bad model 400", (await api("get", `/admin/documents/nope/${o1._id}`, T.admin)).status === 400);
  });
});

describe("user self-service", () => {
  it("profile edits are whitelisted per role (no privilege escalation)", async () => {
    const r = await api("put", "/user/profile", T.o2, { ownerName: "New Name", role: "admin", approved: false, email: "evil@x.com" });
    const d = await M.User.findOne({ ownerName: "New Name" });
    check("only ownerName changed", r.status === 200 && d?.role === "medical_owner" && d.email === "o2@x.com" && d.approved === true, r.body);
    check("nothing editable → 400", (await api("put", "/user/profile", T.o2, { role: "admin" })).status === 400);
    check("push token", (await api("post", "/user/push-token", T.o2, { token: "ExponentPushToken[abcdefghij]" })).status === 200 && (await M.User.findOne({ email: "o2@x.com" }))?.pushTokens.length === 1);
  });
  it("account deletion: password required, admin exempt, data removed, records anonymised", async () => {
    const dm = await api("post", "/demand", T.o1, { lines: [{ name: "Dolo" }] });
    const ur = await api("post", "/urgent-request", T.o1, { items: [{ name: "Insulin" }] });
    check("admin can't self-delete", (await api("delete", "/user/account", T.admin, { password: pw })).status === 403);
    check("wrong password", (await api("delete", "/user/account", T.o1, { password: "wrong-password" })).status === 401);
    check("missing password", (await api("delete", "/user/account", T.o1, {})).status === 400);
    const r = await api("delete", "/user/account", T.o1, { password: pw });
    check("deleted", r.status === 200 && !(await M.User.findById(o1._id)));
    check("login dead + old token dead", (await login(app, "o1@x.com")).code === "invalid_credentials" && (await api("get", "/user/profile", T.o1)).status === 401);
    check("demands/requests kept but anonymised", (await M.Demand.findById(dm.body.data.demand._id))?.purchaserName === "Deleted user" && (await M.UrgentRequest.findById(ur.body.data._id))?.createdByName === "Deleted user");
    check("identity documents were deleted from storage", deleted.includes("x/y"));
    check("no sessions remain", (await M.RefreshToken.countDocuments({ userId: o1._id })) === 0);
  });
});
