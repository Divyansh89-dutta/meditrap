# Meditrap v2 — Full Project Audit

**Date:** December 2026
**Project:** meditrap-v2 (B2B pharma supply-chain marketplace, India)
**Company:** Luvox Pvt Ltd, Bhopal, MP

---

## 1. Project Status Overview

### What's DONE (committed & tested)

| Area | Status | Key Commits |
|---|---|---|
| **Backend API** (Express 5 + TypeScript) | COMPLETE | 85 source files, 6,139 lines |
| **17+ Mongoose Models** | COMPLETE | User, Stockist, Company, Medicine, Purchaser, Staff, Demand, DemandMessage, UrgentRequest, UrgentRequestMessage, SupplierDemand, Ad, Announcement, AnnouncementRead, Payment, BillingEvent, EventLog, AdminAudit, PurchaseCardRequest, PushTicket, RefreshToken |
| **Auth System** | COMPLETE | JWT (access 15min + refresh 7day), single-use rotation, SecureStore |
| **WebSocket Chat** | COMPLETE | ws library, JWT auth, room-based, REST fallback, Redis pub/sub scaling |
| **Push Notifications** | COMPLETE | expo-server-sdk, dead token cleanup, receipt polling |
| **Subscription/Billing** | COMPLETE | RevenueCat (store billing) + Razorpay (debug/web), 90-day free trial |
| **Performance: Compression** | COMPLETE | gzip >1KB responses, Cache-Control headers |
| **Performance: Redis Caching** | COMPLETE | In-memory fallback, catalogue cache |
| **Performance: ETag/304** | COMPLETE | Express weak ETags, mobile prefetching |
| **Performance: Redis Pub/Sub** | COMPLETE | Multi-instance WebSocket, cross-instance presence |
| **Performance: Mobile Polish** | COMPLETE | List render windows, memoized rows |
| **Mobile App** (Expo SDK 54) | COMPLETE | 59 route files, 14 API hooks, 30+ UI components, 14 feature modules |
| **5-Role System** | COMPLETE | medical_owner, stockist, purchaser, staff, admin — with guards |
| **Image Optimization** | COMPLETE | Sharp, Cloudinary signed URLs, optimizeUpload middleware |
| **Rate Limiting** | COMPLETE | IP backstop + tiered per-user, in-memory store |
| **CI/CD** | COMPLETE | 4 GitHub Actions (CI, deploy-api, EAS build, EAS update), Dependabot |
| **Store Assets** | COMPLETE | ASO docs (Apple + Google), privacy/terms/refund HTML, data-safety, release checklist |
| **Documentation** | COMPLETE | ARCHITECTURE.md, API.md, BILLING.md, ANALYSIS.md, OpenAPI spec, Postman collection |
| **Legal/Store Listings** | COMPLETE | All FILL markers resolved |
| **Pre-launch Review Fixes** | COMPLETE | env, limits, billing gate fixes |
| **Error Boundaries** | COMPLETE | Mobile error boundary, no-storage photo picker |
| **Tests** | COMPLETE | 17 test files, 209 tests, 91% statement coverage |

**Codebase health:** Zero TODO/FIXME/HACK markers. Zero FILL markers. Clean lint. Clean typecheck.

### What's NOT YET DONE

| Area | Status | Blocking? |
|---|---|---|
| **Expo Web Frontend** | NOT STARTED | Prompts ready (MEDITRAP-WEB-PROMPTS.md) |
| **Subscription-Expiry Reminders** | NOT BUILT | Needs a scheduler (cron job) — noted in ARCHITECTURE.md |
| **External Service Accounts** | NOT CONFIGURED | Sentry, Mixpanel, Expo/EAS, RevenueCat — Divyansh handling |
| **Real Device Testing** | NOT DONE | iOS + Android — zero device testing so far |
| **Production Deployment** | NOT DONE | MongoDB Atlas, Render, Cloudinary, SMTP, domains |
| **Store Submission** | NOT DONE | Depends on device testing, billing setup, legal review |

---

## 2. Backend Structure Audit

### File Organization (apps/api/src/)

The backend is **well-organized** with clear separation of concerns:

```
apps/api/src/
├── config/          (7 files) — env, db, redis, cloudinary, razorpay, sentry, subscriptionPlans
├── controllers/     (13 files) — one per domain: admin, ads, announcements, auth, billing,
│                                  catalog, demand, payment, people, purchasingCard,
│                                  stockist, urgent, user
├── middlewares/     (10 files) — authenticate, authorize, errorHandler, noSqlGuard,
│                                  optimizeUpload, rateLimiter, requestLogger,
│                                  requireActiveAccount, upload, validate
├── models/          (23 files) — 21 Mongoose models + _shared + index + roles
├── routes/          (19 files) — clean REST mapping, chat routes separate
├── services/        (15 files) — business logic separated from controllers
├── utils/           (10 files) — pure utilities, no business logic
├── validators/      (2 files) — Zod schemas + business validators
├── docs/            (3 files) — OpenAPI spec, catalog docs, Postman
├── tests/           (17 files) — comprehensive, 91% coverage
├── scripts/         (4 files) — createAdmin, devServer, generateDocs, seedReviewAccounts
├── app.ts                      — Express app setup
└── server.ts                   — HTTP + WebSocket server startup
```

### Assessment: GOOD — No reorganization needed

The backend follows a standard, clean architecture:
- **Controllers** handle HTTP request/response only
- **Services** contain business logic
- **Models** are pure data schemas
- **Middlewares** are composable and ordered correctly (documented in ARCHITECTURE.md)
- **Routes** have a clear 3-tier security model: public → authenticated → guarded (subscription gate)
- **Validators** use Zod for schema validation

### Route Architecture

```
Tier 1 — Public:        /auth/*
Tier 2 — Auth only:     /user, /billing, /payment (so unpaid users can still pay/check status)
Tier 3 — Auth + Gate:   /demand, /urgent-request, /medicine, /company, /stockist,
                        /staff, /purchaser, /purchasing-card, /ads, /announcements, /admin
```

---

## 3. Data Structure / Schema Review

### Models Summary (21 models)

| Model | Purpose | Key Relations |
|---|---|---|
| **User** | All user accounts, 5 roles | → Stockist/Purchaser/Staff via role |
| **Stockist** | Wholesale distributor profile | → User (owner), → Company |
| **Company** | Business entity (pharmacy/wholesale) | → Stockist[] |
| **Medicine** | Drug catalogue entries | → Company (owner) |
| **Purchaser** | Buyer profile | → User (owner) |
| **Staff** | Employee of stockist/pharmacy | → User (owner), → Company |
| **Demand** | Purchase request from pharmacy | → User (creator), → Medicine |
| **DemandMessage** | Chat in demand thread | → Demand, → SupplierDemand |
| **SupplierDemand** | Per-stockist view of a demand | → Demand, → Stockist |
| **UrgentRequest** | Emergency drug request | → User (creator) |
| **UrgentRequestMessage** | Chat in urgent thread | → UrgentRequest |
| **Ad** | Sponsored content from stockists | → Stockist (owner) |
| **Announcement** | System-wide announcements | → User (admin author) |
| **AnnouncementRead** | Per-user read tracking | → Announcement, → User |
| **Payment** | Transaction records | → User |
| **BillingEvent** | RevenueCat webhook events (90-day TTL) | event_id (dedupe) |
| **EventLog** | System activity log (12-month TTL) | — |
| **AdminAudit** | Admin action log (12-month TTL) | → User (admin) |
| **PurchaseCardRequest** | Visiting card requests | → User |
| **PushTicket** | Expo push notification receipts | ticketId |
| **RefreshToken** | JWT refresh token hashes | → User |

### Assessment: SOLID — No changes needed except adding reminder tracking for cron jobs.

---

## 4. App vs Web Feature Comparison

### Mobile App — Feature Matrix (COMPLETE)

| Feature | medical_owner | stockist | purchaser | staff | admin |
|---|---|---|---|---|---|
| **Dashboard/Home** | Demands overview | Inbox (orders) | Urgent requests | Company view | System stats |
| **Demands** | Create, view, chat | Receive, respond, chat | — | View (read-only) | Manage all |
| **Urgent Requests** | Create, view, chat | — | Respond, chat | — | Manage all |
| **Medicine Catalogue** | View/search | View/search | View/search | View/search | CRUD |
| **Company Profile** | Own company | Own company | — | Employer view | Manage all |
| **Staff Management** | Manage own staff | Manage own staff | — | View | Manage all |
| **Ads** | — | Create/manage | — | — | Approve/manage |
| **Announcements** | View | View | View | View | Create/manage |
| **Subscription/Payment** | Required (90d trial) | Free | Required (90d trial) | Free | Free |
| **Push Notifications** | Yes | Yes | Yes | Yes | Yes |
| **Real-time Chat** | WebSocket | WebSocket | WebSocket | — | — |
| **Profile** | Edit | Edit | Edit | Edit | Edit |

### Web Frontend — Status: NOT STARTED

**Prompts Ready:** MEDITRAP-WEB-PROMPTS.md (5 prompts)

| Web Prompt | What It Builds |
|---|---|
| **Prompt 1: Web Shell** | Responsive sidebar/topbar, useMediaQuery, +html.tsx |
| **Prompt 2: Marketing Pages** | Landing, features, pricing, about, contact |
| **Prompt 3: Admin Dashboard** | DataTable, StatGrid, ChartCard — desktop-optimized |
| **Prompt 4: User Portal** | ResponsiveGrid, WebFormLayout, ChatPanel split-view |
| **Prompt 5: Legal & Polish** | Privacy/terms/refund, SEO, 404, error boundary |

### Web Readiness of Existing Code

Already has web-awareness:
- `app.config.ts` → `web: { bundler: "metro", output: "single" }`
- `TabBar.tsx` → `Platform.OS === "web"` checks
- `secureStorage.ts` → Falls back to `localStorage` on web
- `authStore.ts` → Zustand works unchanged on web
- `api/client.ts` → Axios works unchanged on web

---

## 5. Blockers & Risk Assessment

### HARD BLOCKERS (must fix before store submission)

| # | Blocker | Action |
|---|---|---|
| 1 | **RevenueCat not configured** | Configure RC, create store products, test sandbox |
| 2 | **No real device testing** | Test on physical iPhone + Android |
| 3 | **Sentry not configured** | Set up Sentry project, add DSN to env |
| 4 | **Legal pages not on HTTPS** | Host privacy/terms/refund on medi-trap.com |
| 5 | **EAS not initialized** | eas init, set project ID, configure env |
| 6 | **MongoDB Atlas not provisioned** | Create cluster, set IP restrictions, backups |
| 7 | **No subscription-expiry reminders** | Build cron job (see Prompt below) |

### SOFT BLOCKERS (should fix before launch)

| # | Item | Action |
|---|---|---|
| 8 | Custom API domain + SSL | Set up on Render |
| 9 | Cloudinary production account | Create prod account |
| 10 | SMTP with SPF + DKIM | Configure email domain |
| 11 | Deep links / Universal links | Configure after domain setup |
| 12 | App icons & splash (designed art) | Design final assets |
| 13 | Store screenshots (EN + HI) | Capture after device testing |
| 14 | Mixpanel not configured | Optional for v1.0 |

### Empty Environment Variables

**apps/api/.env:**
- EXPO_ACCESS_TOKEN, REVENUECAT_SECRET_KEY, REVENUECAT_WEBHOOK_AUTH, SENTRY_DSN

**apps/mobile/.env:**
- EAS_PROJECT_ID, EXPO_PUBLIC_LEGAL_URL, EXPO_PUBLIC_MIXPANEL_TOKEN, EXPO_PUBLIC_RC_IOS_KEY, EXPO_PUBLIC_RC_ANDROID_KEY, EXPO_PUBLIC_SENTRY_DSN

---

## 6. Remaining Claude Code Prompt

### PROMPT: BACKEND CRON JOBS & SUBSCRIPTION REMINDERS

**Context:** ARCHITECTURE.md notes "Not built: subscription-expiry reminders (needs a scheduler)." Render supports cron jobs via render.yaml.

**Build:**

1. `apps/api/src/services/subscriptionReminder.ts` — Query users where role is medical_owner or purchaser, subscriptionEndDate between now and now+7d, autoRenews is false OR billingProvider is razorpay. Send push + email at 7 days, 1 day, and on expiry. Track with lastSubscriptionReminder field on User.

2. `apps/api/src/services/cleanupService.ts` — Delete expired refresh tokens, old push tickets (>48h), call rateLimitStore.cleanup().

3. `apps/api/src/scripts/cron.ts` — Standalone entry point: connects to DB, runs named task, exits. Usage: `tsx scripts/cron.ts remind-subscriptions` or `tsx scripts/cron.ts cleanup`.

4. Add to `render.yaml`: two cron services — reminders at 9 AM IST daily, cleanup at 3 AM IST daily.

5. Add `"cron": "tsx scripts/cron.ts"` to apps/api/package.json scripts.

6. Add `lastSubscriptionReminder` field to User model.

7. Tests in `apps/api/src/tests/cron.test.ts`.

**Validate:** `npm run typecheck -w apps/api && npm test -w apps/api`

---

## 7. Recommended Execution Order

```
Phase 1 — Backend cron jobs (run prompt above)
Phase 2 — Web Frontend (run MEDITRAP-WEB-PROMPTS.md prompts 1–5)
Phase 3 — External Services (manual: Sentry, EAS, RevenueCat, Atlas, Cloudinary, SMTP, legal hosting)
Phase 4 — Device Testing (build dev builds, test every flow on real devices)
Phase 5 — Store Submission (follow release-checklist.md)
```

---

## 8. Summary

| Category | Score |
|---|---|
| Backend Code | 9/10 — Clean, tested, documented. Only missing cron jobs. |
| Backend Organization | 10/10 — Standard architecture, no refactoring needed. |
| Data Models | 9/10 — Comprehensive, indexed, TTL on logs. |
| Mobile App | 9/10 — Complete for all 5 roles, needs device testing. |
| Web Frontend | 0/10 — Not started, prompts ready. |
| CI/CD | 9/10 — 4 workflows, hooks, coverage gate. |
| Documentation | 10/10 — ARCHITECTURE.md is thorough. |
| Store Readiness | 7/10 — Assets done, missing service accounts + screenshots. |
| Tests | 9/10 — 209 tests, 91% coverage. |

**Bottom line:** Backend and mobile app are production-quality. Three remaining items: (1) cron jobs (one prompt), (2) web frontend (5 prompts ready), (3) external services + device testing (manual).
