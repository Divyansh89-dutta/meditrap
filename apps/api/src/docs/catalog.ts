import type { ZodTypeAny } from "zod";
import type { Role } from "../models/roles.js";
import * as b from "../validators/business.js";
import * as s from "../validators/schemas.js";

export type Method = "get" | "post" | "put" | "patch" | "delete";
/** "public" = no token. "any" = any signed-in role. */
export type Access = "public" | "any" | Role[];

export interface Endpoint {
  method: Method;
  /** OpenAPI-style path relative to /api, e.g. /demand/{id} */
  path: string;
  tag: string;
  summary: string;
  access: Access;
  body?: ZodTypeAny;
  query?: ZodTypeAny;
  /** multipart file fields */
  files?: string[];
  /** true when requireActiveAccount also applies (active trial/subscription needed) */
  gated: boolean;
  /** hand-written example body (overrides the generated one) */
  example?: unknown;
  note?: string;
}

const list: Endpoint[] = [];
const add = (method: Method, path: string, tag: string, summary: string, access: Access, o: Partial<Endpoint> = {}) =>
  void list.push({ method, path, tag, summary, access, gated: true, ...o });

const ADMIN: Access = ["admin"];
const OWNER: Access = ["medical_owner"];

// ---------------- Auth (public, or authenticate-only)
add("get", "/app-config", "App", "Minimum and latest app versions and store links (public)", "public", { gated: false, note: "The app calls this at launch: a version below minVersion is told to update." });

const A = "Auth";
add("post", "/auth/signup", A, "Register a pharmacy (starts the 90-day trial)", "public", { body: s.signupSchema, files: ["drugLicenseImage"], gated: false, note: "multipart/form-data" });
add("post", "/auth/purchaser-signup", A, "Register a purchaser (starts the 90-day trial)", "public", { body: s.purchaserSignupSchema, files: ["aadharImage", "photo"], gated: false, note: "multipart/form-data" });
add("post", "/auth/staff-signup", A, "Register staff (needs workplace approval)", "public", { body: s.staffSignupSchema, files: ["image", "aadharCard"], gated: false, note: "multipart/form-data" });
add("post", "/auth/stockist-signup", A, "Register a stockist (needs admin approval)", "public", { body: s.stockistSignupSchema, files: ["licenseImage", "profileImage"], gated: false, note: "multipart/form-data" });
add("post", "/auth/login", A, "Sign in", "public", { body: s.loginSchema, gated: false, example: { email: "owner@example.com", password: "Passw0rd!x", role: "medical_owner" }, note: "403 responses for payment/verification states still include tokens (except rejected/declined)." });
add("post", "/auth/refresh", A, "Rotate the refresh token", "public", { body: s.refreshSchema, gated: false, note: "Single use. Re-using a refresh token revokes every session." });
add("post", "/auth/logout", A, "Revoke a refresh token (or all sessions)", "public", { body: s.logoutSchema, gated: false });
add("post", "/auth/forgot-password", A, "Email a password-reset link", "public", { body: s.forgotPasswordSchema, gated: false, note: "Always 200 (no account enumeration)." });
add("post", "/auth/reset-password", A, "Reset password with a token", "public", { body: s.resetPasswordSchema, gated: false });
add("post", "/auth/reset-password/{token}", A, "Reset password (token in URL)", "public", { body: s.resetPasswordByParamSchema, gated: false });
add("get", "/auth/workplaces", A, "Search stockists / pharmacies (signup picker)", "public", { query: s.workplaceQuery, gated: false });
add("get", "/auth/medical-owners", A, "Search pharmacies (signup picker)", "public", { query: s.workplaceQuery, gated: false });
add("get", "/auth/me", A, "Current account + trial/subscription state", "any", { gated: false });
add("put", "/auth/profile", A, "Update pharmacy profile", OWNER, { body: s.updateProfileSchema, gated: false });

// ---------------- User
const U = "User";
add("get", "/user/profile", U, "Own profile", "any", { gated: false });
add("put", "/user/profile", U, "Update own profile (role-specific fields only)", "any", { gated: false, example: { ownerName: "New Name" } });
add("post", "/user/push-token", U, "Register an Expo push token (moves it off any other account)", "any", { body: b.pushTokenSchema, gated: false });
add("delete", "/user/push-token", U, "Unregister this device's push token (sign-out)", "any", { body: b.pushTokenSchema, gated: false });
add("delete", "/user/account", U, "Delete my account and personal data", "any", { body: b.deleteAccountSchema, gated: false, note: "Required by Google Play and the App Store. Admins cannot self-delete." });

// ---------------- Payment
const P = "Payment";
add("get", "/payment/plans", P, "Subscription plans", "any", { gated: false });
add("get", "/payment/history", P, "My payments", ["medical_owner", "purchaser"], { query: s.paginationQuery, gated: false });
add("post", "/payment/create-order", P, "Create a Razorpay order (amount is decided server-side)", ["medical_owner", "purchaser"], { body: s.createOrderSchema, gated: false });
add("post", "/payment/verify", P, "Verify a completed checkout", ["medical_owner", "purchaser"], { body: s.verifyPaymentSchema, gated: false, note: "The order must belong to the caller." });
add("post", "/payment/webhook", P, "Razorpay webhook (HMAC-signed, raw body)", "public", { gated: false, note: "Called by Razorpay. Header x-razorpay-signature." });

add("post", "/billing/sync", P, "Verify a store purchase/restore with RevenueCat (server-to-server) and apply it", ["medical_owner", "purchaser"], { gated: false, note: "Call after a purchase or restore in the app. The device is never trusted: the server asks RevenueCat what the user owns." });
add("post", "/billing/revenuecat/webhook", P, "RevenueCat webhook (Authorization header)", "public", { gated: false, note: "Called by RevenueCat. Header `Authorization` must equal REVENUECAT_WEBHOOK_AUTH." });

// ---------------- Demand
const D = "Demand";
add("post", "/demand", D, "Create a demand and distribute it to stockists", OWNER, { body: s.createDemandSchema });
add("get", "/demand", D, "List demands (owner: own, admin: all, stockist: assigned slices)", ["medical_owner", "stockist", "admin"], { query: b.demandListQuery });
add("get", "/demand/{id}", D, "Demand detail", ["medical_owner", "stockist", "admin"]);
add("patch", "/demand/supplier/{supplierDemandId}/status", D, "Stockist: accept / reject / dispatch / complete", ["stockist"], { body: b.supplierStatusSchema });
add("get", "/demand/{demandId}/messages", D, "Chat messages (owner must pass stockistId)", ["medical_owner", "stockist", "admin"], { query: b.chatQuery });
add("post", "/demand/{demandId}/messages", D, "Send a chat message", ["medical_owner", "stockist"], { body: b.chatSendSchema });

// ---------------- Urgent
const R = "Urgent Request";
add("post", "/urgent-request", R, "Create an urgent request", OWNER, { body: s.createUrgentRequestSchema });
add("get", "/urgent-request", R, "List (owner: own, purchaser: open feed or ?scope=mine, admin: all)", ["medical_owner", "purchaser", "admin"], { query: b.urgentListQuery });
add("get", "/urgent-request/{id}", R, "Urgent request detail", ["medical_owner", "purchaser", "admin"]);
add("patch", "/urgent-request/{id}/accept", R, "Purchaser claims a pending request (first wins, else 409)", ["purchaser"]);
add("patch", "/urgent-request/{id}/complete", R, "Mark completed", ["medical_owner", "purchaser", "admin"]);
add("patch", "/urgent-request/{id}/cancel", R, "Cancel (requester or admin)", ["medical_owner", "admin"]);
add("get", "/urgent-request/{id}/messages", R, "Chat messages", ["medical_owner", "purchaser", "admin"], { query: b.chatQuery });
add("post", "/urgent-request/{id}/messages", R, "Send a chat message (only while accepted)", ["medical_owner", "purchaser"], { body: s.messageSchema });

// ---------------- Medicine / Company
const M = "Medicine";
add("get", "/medicine", M, "Search medicines", "any", { query: b.medicineListQuery });
add("post", "/medicine", M, "Create a medicine", ADMIN, { body: s.createMedicineSchema });
add("put", "/medicine/{id}", M, "Update a medicine", ADMIN, { body: b.updateMedicineSchema });
add("delete", "/medicine/{id}", M, "Deactivate a medicine (soft delete)", ADMIN);
const C = "Company";
add("get", "/company", C, "List companies", "any", { query: b.companyListQuery });
add("post", "/company", C, "Create a company", ADMIN, { body: s.createCompanySchema });
add("put", "/company/{id}", C, "Update a company", ADMIN, { body: b.updateCompanySchema });
add("delete", "/company/{id}", C, "Deactivate a company", ADMIN);

// ---------------- Stockist / Staff / Purchaser / Purchasing card
const S = "Stockist";
add("get", "/stockist", S, "List/search stockists (?medicine= finds who carries it)", "any", { query: b.stockistListQuery });
add("post", "/stockist", S, "Create a pre-approved stockist", ADMIN, { body: s.stockistSignupSchema });
add("get", "/stockist/{id}", S, "Stockist detail", "any");
add("put", "/stockist/{id}", S, "Update (admin: all fields; stockist: own contact/medicines)", ["admin", "stockist"], { body: b.updateStockistSchema });
add("patch", "/stockist/{id}/approve", S, "Approve", ADMIN);
add("patch", "/stockist/{id}/decline", S, "Decline", ADMIN);
add("delete", "/stockist/{id}", S, "Delete", ADMIN);
const T = "Staff";
add("get", "/staff", T, "List staff (scoped to the caller's workplace)", ["admin", "stockist", "medical_owner"], { query: b.staffListQuery });
add("patch", "/staff/{id}/approve", T, "Approve (admin or the staff member's workplace)", ["admin", "stockist", "medical_owner"]);
add("patch", "/staff/{id}/decline", T, "Decline (admin or the staff member's workplace)", ["admin", "stockist", "medical_owner"]);
add("delete", "/staff/{id}", T, "Delete", ADMIN);
const PU = "Purchaser";
add("get", "/purchaser", PU, "List purchasers (admin: all, pharmacy: own)", ["admin", "medical_owner"], { query: b.purchaserListQuery });
add("patch", "/purchaser/{id}/approve", PU, "Approve / activate after payment", ADMIN);
add("patch", "/purchaser/{id}/decline", PU, "Decline", ADMIN);
add("delete", "/purchaser/{id}", PU, "Delete", ADMIN);
const PC = "Purchasing Card";
add("post", "/purchasing-card/request", PC, "Request a purchasing card", OWNER, { body: b.cardRequestSchema });
add("get", "/purchasing-card", PC, "List card requests", ADMIN, { query: b.cardListQuery });
add("post", "/purchasing-card/{userId}/approve", PC, "Approve a request", ADMIN);
add("post", "/purchasing-card/{userId}/revoke", PC, "Revoke a card", ADMIN);

// ---------------- Ads / Announcements
const AD = "Ads";
add("post", "/ads", AD, "Create an ad (image or video)", ["admin", "stockist"], { body: s.createAdSchema, files: ["media"], note: "multipart/form-data. Media is private; responses carry 5-minute signed URLs." });
add("get", "/ads", AD, "List ads (active only, except admin)", "any", { query: b.adsListQuery });
add("patch", "/ads/{id}", AD, "Update an ad (admin or owning stockist)", ["admin", "stockist"], { body: b.updateAdSchema });
add("delete", "/ads/{id}", AD, "Delete an ad", ["admin", "stockist"]);
add("post", "/ads/{id}/click", AD, "Count a click", "any");
add("post", "/ads/{id}/impression", AD, "Count an impression", "any");
const AN = "Announcements";
add("post", "/announcements", AN, "Publish an announcement", ADMIN, { body: s.createAnnouncementSchema });
add("get", "/announcements", AN, "My announcements (by role)", "any", { query: b.announcementListQuery });
add("patch", "/announcements/{id}/read", AN, "Mark as read", "any");
add("delete", "/announcements/{id}", AN, "Delete", ADMIN);

// ---------------- Admin
const AM = "Admin";
add("get", "/admin/dashboard", AM, "Headline counts and revenue", ADMIN);
add("get", "/admin/users", AM, "List pharmacies/admins", ADMIN, { query: b.adminUsersQuery });
add("get", "/admin/pending-verifications", AM, "Paid accounts awaiting activation", ADMIN);
add("patch", "/admin/users/{id}/approve", AM, "Approve / activate", ADMIN);
add("patch", "/admin/users/{id}/decline", AM, "Decline", ADMIN, { body: b.adminNoteSchema });
add("get", "/admin/documents/{model}/{id}", AM, "Signed links to private identity documents (audited)", ADMIN);
add("get", "/admin/event-log", AM, "Account event log", ADMIN, { query: b.eventLogQuery });
add("get", "/admin/cumulative-report", AM, "Monthly signups / demands / revenue", ADMIN, { query: b.reportQuery });

export const endpoints: readonly Endpoint[] = list;
