> **Describes v1 (the old Express/Expo-JS app).** For the rebuild see [ARCHITECTURE.md](ARCHITECTURE.md).

# ANALYSIS — Meditrap / MedTrap (old app)

Source (read-only, untouched): `/Volumes/Untitled/medi/monster` (backend), `/Volumes/Untitled/medi/Nebula` (mobile app).
Also found: `/Volumes/Untitled/medi/Medi-trap-frontend` (Vite+React web shell, boilerplate README). Not in scope unless you say so.

Coverage note: backend models, server, auth, payment, middleware, validation, route table, and the security-relevant parts of demand / purchasing-card / ads / uploads were read in full. Large UI screens (Home/Nav 1.8k lines, dashboards) were skimmed for flow, endpoints and copy, not line-by-line. `.env` files: only variable **names** were read, no values.

---

## 1. What the app does

B2B pharma supply marketplace for India. Four roles:

| Role | Who | Core job |
|---|---|---|
| Medical owner / retailer (`User`, role `medical_owner`) | pharmacy | Create demand lists, auto-sent to matching stockists; urgent requests; chat with stockist; browse stockists/medicines/companies |
| Stockist (wholesaler) | distributor | Inbox of supplier-demands, accept/dispatch/complete, chat, manage staff, Aadhaar-style identity card, approve purchasing-card requests |
| Purchaser | field buyer for a pharmacy | ID card (needs 3 stockist approvals = "purchasing card"), accept urgent requests from pharmacies, medicine search |
| Staff | employee of stockist/pharmacy | Signup, approved by their org |
| Admin | operator | Approve/decline stockists, users, staff; verify payments; manage medicines, companies, ads, announcements; user timeline |

Business model: retailers and purchasers get a **90-day free trial**, then pay a subscription via Razorpay (₹300 / 1 mo, ₹600 / 3 mo, ₹1200 / 12 mo), then wait for **manual admin verification**. Stockists are free and ad-funded (Admin uploads image/video ads per stockist; click/impression counters).

## 2. Screens (Nebula, Expo Router, 60 files)

- Entry/auth: `index` (role picker), `login`, `forgot-password`, `reset-password/[token]`, signups for Medical / Purchaser / Stockist / Staff, `Stockist/stockist-verification` (waiting for approval), `payment`, `payment-pending`, `SubscriptionPlans`.
- Retailer: `Home/` (Screen+Nav: stockist list, search medicine, partner companies, banner, urgent CTA, admin shortcut), `MedicalOwner/` (create-demand, instant-demand, demand-history, urgent-request, MedicalMiddle), `demand`, `demand-chat/[id]`, `company/[id]/products`, `profile`.
- Stockist: dashboard (1.5k lines), `demand-inbox`, `orders`, `order-detail/[id]`, `Stockist/[id]`, approvals component, IdentityCard.
- Purchaser: `Purchaser/[id]` (ID card + search + urgent), `urgent-requests`, `purchasermiddle`, `urgent-request-chat/[id]`.
- Staff: `staff-login`, `Createstaff`, `Staff/[id]`, `StaffModel`.
- Admin: index, users, stockists, medical-management, pending-payments, create-medicine, create-company, ads, announcements, user-timeline.
- Shared: announcements (`announcement/[id]`), full-screen ad toast / banner / carousel, legal pages (about, privacy, terms, refund, return, shipping, contact), screen-capture protection (`SecurityContext`, `SecureScreen`).

## 3. API endpoints (backend `monster`, Express 5, mounted in `server.js`)

Auth `/api/auth`: `POST signup` (multipart, medical), `POST purchaser-signup`, `POST staff-signup`, `POST login` (role in body), `POST refresh`, `GET me`, `GET status/:id` (public), `GET medical-owners` (public), `POST logout`, `POST forgot-password`, `POST/PUT reset-password…`. Also `/reset-password/:token` server-rendered HTML page (GET/POST).
Users `/api/user` (admin): list, get, `PATCH :id/approve|decline`.
Stockist `/api/stockist`: `GET /` (optional auth), `GET by-medicine`, `GET me`, `GET :id`, `POST /` (**any authed user**), `POST register`, 2 upload endpoints, `POST verify-password`, `PATCH :id/approve|decline` (admin).
Purchaser `/api/purchaser`: `POST /`, `POST login`, `GET /`, `GET :id`, `DELETE :id` (all: any authed user).
Staff `/api/staff`: `POST /`, `GET /`, `GET approvals/pending`, `GET :id`, `PATCH|PUT :id/approve`, `PATCH :id/decline`, `DELETE :id` (all: any authed user).
Medicine `/api/medicine`: `GET /`, `POST /` (admin), `POST quick`. Company `/api/company`: `GET /`, `POST /` (any authed), `PUT :id` (admin).
Demand `/api/demand`: `POST /create` (optional auth), `POST /` (**no auth**), `GET /`, `POST :id/send`, `PATCH :id`, `POST :id/dispatch`, `GET|POST :id/messages`.
Urgent `/api/urgent-request`: `create`, `mine`, `pending`, `dashboard`, `accepted`, `:id/accept`, `:id/cancel`, `:id`, `:id/messages` (GET/POST).
Purchasing card `/api/purchasing-card`: `POST request`, `GET stream` (SSE, token in query), `GET requests`, `POST approve/:requestId`, `GET status/:id`, `GET approve-web?token=` (GET that mutates state).
Ads `/api/ads`: `GET active`, `GET /`, `POST /` (admin, image/video), `POST :id/click|impression`, `PATCH|DELETE :id`.
Announcements `/api/announcements`: list, all, get, create, read, patch, delete.
Payment `/api/payment`: `POST create-order`, `POST verify`, `POST webhook`.
Admin `/api/admin`: `pending-users[/count]`, `verify-user/:id`, `reject-user/:id`, `users/:id/timeline`.
Misc: `/health`, `/test-version`, `/api/debug/*` (dev), `/api/migration/*`, static `/uploads`.

## 4. DB schemas (MongoDB / Mongoose, 17 models)

`User` (retailer+admin; creds, license no/image, Aadhaar, trial + subscription + razorpay fields inline), `Purchaser` (same subscription fields duplicated), `Stockist`, `Staff` (`workForType/Id/Name`), `Medicine`, `Company`, `Demand` (lines[], inventorySnapshot), `SupplierDemand` (per-stockist slice; status pending→sent→accepted→dispatched→completed/rejected; unique per demand+stockist), `DemandMessage`, `UrgentRequest`, `UrgentRequestMessage`, `PurchaseCardRequest` (needs 3 approvals via emailed tokens), `PurchasingRequest` (looks unused/legacy), `Ad`, `Announcement`, `AdminAudit` (only used by nothing found in controllers), `EventLog` (signup/payment/admin/login events).
Denormalisation everywhere (`stockistNames`, `companyNames`, `purchaserName`) and ids stored as `String` in `Demand.purchaserId`. Few indexes: Medicine `name`, Purchaser `email`, a handful on request/message collections. No text index, no pagination in most lists.

## 5. Auth flow

Login: `POST /api/auth/login {email,password,role}` → bcrypt(12) compare → blocks on `accountStatus` / expired subscription / expired trial (but still hands back tokens so the client can pay) → access JWT (15m) + refresh JWT (7d), both in JSON. Client keeps them in `expo-secure-store` (native) or AsyncStorage (web), auto-refreshes once on 401. Refresh is stateless: no rotation, no revocation, `logout` is a no-op. Four account collections resolved by `role` claim. Password reset by emailed link to a server-rendered page.

## 6. Payments (Razorpay)

`create-order` (server picks amount from plan table — good) stores `razorpayOrderId` + `pendingPlanKey` **on the user doc** → client opens Razorpay in a WebView (`checkout.js` via injected HTML) → `verify` checks HMAC → sets `paymentStatus=paid`, `accountStatus=pending_admin_verification` → admin must press "verify" → `active`. Webhook (`payment.captured`/`order.paid`) does the same by order id. No payments/orders collection.

## 7. Third-party services

MongoDB Atlas, Razorpay, Cloudinary (license/ID images, partly local disk first), Gmail SMTP via nodemailer, Redis/BullMQ-style email queue + worker (Redis “removed per user request” but code remains), Tesseract.js OCR + jsQR scripts, Expo push (`expo-notifications`, channel only; no server push found), hosting at `api.medi-trap.com` (PM2 style), Vercel for the Vite shell.

## 8. Bugs

1. **Subscription gate never runs.** `app.use("/api/demand", requireActiveAccount, …)` executes before any route-level `authenticate`, so `req.user` is undefined and the middleware `return next()`s. Expired/unpaid users keep full access to medicine, demand, urgent-request, purchasing-card. Only login blocks them.
2. **Renewals and real first payments are silently skipped.** `paymentStatus` defaults to `"paid"` in the schema (and signup sets `"unpaid"` only for new retailers; purchasers default `paid`). `verify`/`webhook` do `if (paymentStatus !== "paid")` as the idempotency check → already-`paid` accounts never get `applySubscription`, so a renewing user pays and gets nothing. (Plus a dead ternary `… ? null : null` in `verify`.)
3. `verify` never checks that `razorpay_order_id` equals the order created for that user, nor amount/currency via Razorpay API, so any valid order+payment+signature from the same Razorpay account satisfies it. Webhook can’t be the source of truth because of bug 2.
4. Login client sends up to ~6 payload shapes × several endpoints per attempt (`requestWithFallback`); every wrong password burns several slots of the 10 / 15 min `authLimiter` → users lock themselves out.
5. `Staff`, `Stockist`, `Purchaser` signups auto-`approved: true` / `status: "approved"`; “pending approval” flows are mostly cosmetic.
6. Static `/uploads` is public and contains Aadhaar, drug-licence, personal-photo files (61 on disk). Render/PM2 disk is ephemeral anyway.
7. Cross-module drift: `Medicine.stockists`, `Stockist.medicines`, `Stockist.availableItems`, `Company.stockists` all describe the same relation; matching is in-memory substring search over the whole catalogue on every demand.
8. CORS code duplicated three times (cors lib + manual fallback + 413 handler); in non-production **all origins allowed**; `isDevelopment` is true whenever `NODE_ENV !== "production"`.
9. Express 5 shim for read-only `req.query` is a hack to make `express-mongo-sanitize`/`xss-clean` work; `xss-clean` is unmaintained.
10. Process crashes on any unhandled rejection (`process.exit(1)`).
11. Dead/legacy: Redis config, `PurchasingRequest`, `AdminAudit`, `/test-version`, `/api/debug`, `scratch/`, `test-output.txt`, `global_error.txt`, `.swp` file in components, `debug_dots.txt`, `mock-api-server.js`.

## 9. Security problems

| # | Severity | Issue |
|---|---|---|
| S1 | **Critical** | Missing authorization: `POST /api/demand` is fully unauthenticated and trusts client `purchaserId`; staff approve/decline/delete, purchaser list/get/delete, company create, stockist create (auto-approved) are open to **any logged-in user** (no role check). A retailer can approve themselves as staff or delete purchasers. |
| S2 | **Critical** | Subscription gate is a no-op (bug 1) → paywall bypass. |
| S3 | High | PII (Aadhaar, licence, photo) served from public `/uploads` and returned to clients; no signed URLs, no retention policy; DPDP Act exposure. |
| S4 | High | Signup handler logs `req.body` (including plaintext password) to console; error responses leak `error.message`. |
| S5 | High | Refresh tokens: no rotation/revocation/reuse detection, logout does nothing, 7-day stateless tokens; same secret model for all roles. |
| S6 | High | State-changing `GET /purchasing-card/approve-web?token=` (email scanners/prefetchers can click it); SSE auth token in query string (lands in logs). |
| S7 | Medium | Public enumeration: `GET /auth/medical-owners`, `GET /auth/status/:id`. |
| S8 | Medium | Account-enumeration: signup returns “Email already registered / Drug licence already registered”. |
| S9 | Medium | 200 MB JSON/urlencoded body limit; global limiter keyed on IP only; rate limits not per-account. |
| S10 | Medium | Admin by email list (`EXTRA_ADMIN_EMAILS`/`EXTRA_ADMIN_PASSWORD` in env); no MFA; no audit trail in use. |
| S11 | Medium | Razorpay key id/secret, SMTP creds, JWT secrets sit in `.env` on disk next to uploads; `.env` is not git-tracked (good) but treat as exposed if the folder was ever shared/zipped → **rotate**. |
| S12 | Low | Razorpay WebView `originWhitelist=["*"]`, order data interpolated into HTML string (injection if server data ever tainted). |
| S13 | Low | Screen-capture blocking is client-side only; `FLAG_SECURE` hurts accessibility. |

## 10. Bad patterns

JavaScript only, no types; 1–2k-line screens mixing fetch, state and UI; ~25 route files with inline handlers (1 file = 825 lines of auth); resilient-require hack that silently serves 501 if a route file fails to load; copy-pasted subscription fields across two models; no tests; role strings inconsistent (`user`/`medical_owner`/`medicalOwner`/`medical`/`retailer`); hard-coded production URL fallback in the client; no data-fetching layer (manual `fetch` + `useEffect` + polling every 5 s for chat/notifications); no pagination contract; Windows-only e2e script; secrets-adjacent files kept in repo folder; Android permission list empty but app uses camera/photo (iOS strings present).

## 11. Store/compliance observations (feeds Step 3)

- **iOS**: the paid thing is a subscription that unlocks access to in-app features (Guideline 3.1.1 → In-App Purchase required). It is not physical goods; the physical medicine trade happens off-platform between businesses. The 3.1.3(c) “enterprise services” exemption is narrow (organisation-wide, sold to businesses by sales channel); a self-serve ₹300 plan will most likely be rejected. Plan: **App Store build uses StoreKit IAP (RevenueCat or direct), Android/web keep Razorpay**, or ship iOS free-with-web-subscription messaging per current rules. Decision needed from you.
- **Google Play**: digital subscriptions also nominally require Play Billing; India has an alternative-billing programme you must opt into. Same decision.
- **Health/pharma category**: must not facilitate sale of prescription drugs to consumers; app is B2B licensed traders only → state this in listing + Data Safety.
- Sensitive data (Aadhaar, licence) → privacy policy, deletion flow (account deletion is mandatory on both stores).

---

## 12. Proposed new architecture (summary; full plan in chat)

`app-v2/` npm-workspaces monorepo: `apps/api` (Express 5 + TS + Mongoose + zod), `apps/mobile` (Expo SDK latest + Expo Router + TS). Separate `Payment` collection (state machine created→paid→failed→refunded, unique `razorpayOrderId`/`razorpayPaymentId`, webhook-first), single `Account` model discriminated by role, `Subscription` embedded or separate, signed-URL file access, refresh-token rotation stored hashed, RBAC middleware, real active-subscription guard applied after `authenticate`.
