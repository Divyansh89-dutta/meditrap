# Meditrap v2

B2B pharma supply marketplace for India. Pharmacies send demand lists that auto-distribute to matching stockists; urgent requests and chat; 90-day free trial then subscription. Roles: pharmacy (`medical_owner`), stockist, purchaser, staff, admin.

Complete rebuild of the v1 apps (`monster` backend, `Nebula` Expo app).

| | |
|---|---|
| `apps/api` | Node 20, Express 5, TypeScript, Mongoose 8, zod, JWT + rotating refresh |
| `apps/mobile` | Expo SDK 54, expo-router, TanStack Query, Zustand, Reanimated, Skia, Lottie |
| `docs/` | [ARCHITECTURE](docs/ARCHITECTURE.md), [API](docs/API.md), [BILLING](docs/BILLING.md), OpenAPI, Postman, [ANALYSIS](docs/ANALYSIS.md) (v1 audit) |
| `store/` | ASO copy (EN + HI), legal drafts, data-safety answers, review notes, release checklist |

## Getting started

Needs Node 20+ and (for a real DB) a MongoDB Atlas URI.

```bash
npm install
```

**API** — zero setup, in-memory Mongo with demo accounts (password `Passw0rd!x`):

```bash
npm run dev:mem -w apps/api      # http://localhost:5077  ·  docs at /api/docs
```

With a real database: copy `apps/api/.env.example` to `apps/api/.env`, fill it (variables are listed in [ARCHITECTURE](docs/ARCHITECTURE.md#environment)), then:

```bash
npm run api
npm run create-admin -w apps/api
```

**Mobile**: copy `apps/mobile/.env.example` to `apps/mobile/.env` (`EXPO_PUBLIC_API_URL` etc.).

```bash
npm run mobile                   # Expo dev server; press w for web preview
```

Expo Go is enough for most screens; RevenueCat, Skia and Razorpay need a dev build (`eas build --profile development`).

## Scripts (repo root)

| Script | What |
|---|---|
| `npm run typecheck` | `tsc` for API and mobile |
| `npm run lint` | ESLint (mobile) |
| `npm test` | API tests (Jest + mongodb-memory-server, 229 tests) |
| `npm run build` | compile the API to `apps/api/dist` |
| `npm run check` | typecheck + lint + test + build |
| `npm run docs:generate` | regenerate OpenAPI, Postman and `docs/API.md` from the route catalog |
| `npm run store:check` | store listing length limits |
| `npm run store:check-fill` | count of `[[FILL: …]]` markers still to fill before shipping |
| `npm run seed:review` | create store-reviewer demo accounts (`REVIEW_PASSWORD=… npm run seed:review -- <domain>`) |

## Deploy

API on Render via `render.yaml`; mobile via EAS. Steps in [ARCHITECTURE](docs/ARCHITECTURE.md#deployment) and `store/release-checklist.md`.

## What changed from v1

Full audit in [docs/ANALYSIS.md](docs/ANALYSIS.md). Headlines:

- **Security bugs fixed, each with a regression test**: subscription gate ran before auth (never applied); paid renewals silently skipped; payment verify accepted another user's order; many routes had no authorization (incl. unauthenticated demand create); Aadhaar/licence files were public (now private, signed 5-minute URLs); refresh tokens could not be revoked (now rotated, hashed, replay revokes all); passwords logged on signup.
- **Payments**: dedicated `Payment` state machine, server-decided amounts, raw-body HMAC webhook, idempotent grants. Subscriptions are sold through Apple IAP / Google Play Billing via RevenueCat (store rules for digital subscriptions); Razorpay kept for direct sales and testing.
- **Backend**: JavaScript → TypeScript; ~25 ad-hoc route files → layered routes/controllers/services; zod validation everywhere; pagination, indexes, env validation, OpenAPI + Postman generated from one catalog; legacy Redis/debug/migration code dropped.
- **Mobile**: 1–2k-line screens → feature modules and a design system (light/dark tokens, ~30 components); expo-router guards; secure token storage with auto-refresh; motion (Reanimated, Moti, Skia, Lottie); account deletion, review prompt, accessibility pass.
- **New**: store listing pack and legal drafts, release checklist, account deletion flow.

## Status and honest limits

Verified: API build + 181 tests, mobile typecheck/lint/`expo-doctor`, iOS/Android/web bundles, a clean-clone production build and boot, and live web flows against the seeded API.

**Not verified**: anything on a physical device or simulator (motion, gestures, haptics, camera, push, native Skia/Lottie); real Razorpay, Cloudinary, SMTP, Atlas or RevenueCat accounts; actual store purchases; file uploads in the browser preview. Store policy notes come from public search results, not the stores' current policy pages. Legal pages are drafts, not legal advice.

**Before shipping**: fill every `[[FILL: …]]` (`npm run store:check-fill` → 0), set up App Store Connect / Play Console products (`meditrap_monthly|quarterly|yearly`) and RevenueCat, rotate any v1 secrets, test on devices.

## Contributing

Branch off `main` as `<type>/<short-description>` (`feat/websocket-chat`, `fix/rate-limiter-bypass`; types: feat, fix, docs, refactor, test, chore, release). Commit subjects are conventional: `feat(chat): add real-time messaging` (types: feat fix docs style refactor test chore perf ci build revert, max 72 chars). Git hooks (installed by `npm install`) enforce this and type-check/lint the staged files; CI re-checks the branch name on PRs and fails if API test coverage drops below the floor in `apps/api/jest.config.js`. Keep changes small, run `npm run check` before pushing, add a test for any bug fix, and never commit secrets (`.env` is git-ignored). If you add a route, add it to `apps/api/src/docs/catalog.ts` and run `npm run docs:generate`; a test fails when they drift.
