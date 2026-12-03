# Architecture

Meditrap v2: B2B pharma supply marketplace (India). npm-workspaces monorepo: `apps/api` (Express 5 + TypeScript + Mongoose) and `apps/mobile` (Expo SDK 54 + expo-router). Per-endpoint detail: [API.md](API.md) (generated) and `/api/docs` (Swagger). Billing detail: [BILLING.md](BILLING.md). Old-app findings (v1): [ANALYSIS.md](ANALYSIS.md).

## System overview

```mermaid
flowchart LR
  subgraph Phone["Expo app (iOS / Android)"]
    UI[expo-router screens] --> Q[TanStack Query + Zustand]
    Q --> AX[axios + single-flight refresh]
    UI --> RC[RevenueCat SDK]
  end
  AX -- "HTTPS /api" --> API
  subgraph API["Express 5 API (Render)"]
    MW[helmet, hpp, cors, rate limit, noSqlGuard] --> R[routes]
    R --> A[authenticate] --> G[requireActiveAccount] --> C[controllers] --> S[services] --> M[(Mongoose models)]
  end
  M --> DB[(MongoDB Atlas)]
  S --> CL[Cloudinary: private assets, 5-min signed URLs]
  S --> SMTP[SMTP: reset + approval mail]
  RC --> Stores[App Store / Play Billing]
  Stores --> RCB[RevenueCat]
  RCB -- "webhook (bearer secret)" --> API
  API -- "/billing/sync (server-side check)" --> RCB
  RZ[Razorpay] -- "webhook (HMAC, raw body)" --> API
```

Layers (API): `routes` (wiring only) → `controllers` (HTTP in/out) → `services` (rules, transactions) → `models`. `validators` (zod) run in `validate` middleware; OpenAPI/Postman/`API.md` are generated from one catalog (`src/docs/catalog.ts`), and a test fails if a mounted route is missing from it.

## Middleware order (matters)

1. `helmet`, `cors`, `hpp`, request logger.
2. **Razorpay webhook router, before `express.json`**: needs the raw body for HMAC.
3. `express.json` (small limit), `noSqlGuard`.
4. RevenueCat webhook router (JSON; bearer-secret check).
5. `/auth/*` public (stricter limiter). `/user`, `/billing/sync`, `/payment/*`: `authenticate` only, so an expired account can still pay.
6. Everything else: `authenticate` **then** `requireActiveAccount` **then** `tieredLimiter`. (v1 ran them in the opposite order, so the paywall never applied.)

## Real-time chat (WebSocket)

`/ws` on the same server and port (`apps/api/src/services/wsManager.ts`; the app side is `apps/mobile/src/api/ws.ts`). REST stays the source of truth for history and for sending; the socket only **pushes** what REST just stored (demand chat, urgent chat, and stockist status system messages). If the socket is down the app falls back to 5 s polling, and after every reconnect it refetches, so a dropped socket loses nothing.

- **Auth:** first frame `{type:"auth", token}` within 5 s, verified with the same access-token rules as REST. The socket closes `4001` when the token expires or is rejected; the app refreshes the token once and reconnects. `4008` = no auth in time, `4009` = replaced by a newer socket (max 5 per user).
- **Rooms:** `{type:"join", room:"demand:<demandId>", stockistId?}` or `{room:"urgent:<requestId>"}`. Access uses the same functions as the REST chat endpoints (`services/chatAccess.ts`) and the subscription gate is re-checked on every join. A demand chat is one thread per pharmacy-stockist pair, so the server maps the join to a thread key (`demand:<supplierDemandId>`); one stockist never receives another stockist's thread.
- **Server frames:** `authed`, `joined {room,key}`, `left`, `pong`, `chat:message {room:key, message}`, `error {code,message,room?}`.
- **Liveness:** the server pings every 30 s and drops sockets that do not answer within 10 s; the app sends `{type:"ping"}` every 25 s and reconnects if no `pong` arrives. Reconnect backoff 1, 2, 4, 8 ... 30 s. The app disconnects in the background and reconnects on foreground.
- **Limits:** 8 KB frames, 60 frames per 10 s per socket, 20 rooms per socket, 5 sockets per user, and at most 20 not-yet-authenticated sockets per client IP (the Express rate limiters do not see WebSockets). Deleting an account closes its sockets.
- **Scaling:** sockets and rooms are in each instance's memory. With `REDIS_URL` set (`services/wsBus.ts`), `broadcastToRoom`, `sendToUser` and `disconnectUser` are also published on one Redis channel; every instance delivers to its own sockets and ignores its own echo (matched by an instance id). "Is this user looking at this chat?", used to skip a redundant push, is kept as a sorted set per room and user (instance id scored by "alive until now + 90 s", refreshed by the heartbeat), so a crashed instance cannot suppress pushes for long. Redis down or unset = each instance serves its own sockets exactly as before; Redis errors never reach chat.

## Push notifications

Expo's push service (it delivers through FCM and APNs), via `expo-server-sdk` in `apps/api/src/services/pushService.ts`. Best effort: sending never throws and never delays a request, and a failed chunk does not drop the others. Tokens Expo reports as `DeviceNotRegistered` are deleted from the database.

- **Tokens:** the app registers with `POST /user/push-token` after sign-in and removes the device with `DELETE /user/push-token` on sign-out. A token belongs to one account at a time: registering it moves it off any other account (shared or resold phones). Max 5 devices per account.
- **Events:** new demand (matched stockists), demand status change (pharmacy), new urgent request (active purchasers), urgent accepted / completed / cancelled (the other party), chat messages (the other side; skipped while they have that chat open over the WebSocket), account approved or declined (pharmacy, purchaser, stockist, staff), announcements (target roles).
- **Payload:** `data` is `{type: "demand"|"urgent"|"announcement"|"payment"|"account", id?}`; the app maps it to a screen in `routeForNotification.ts`. Chat pushes show the first 90 characters of the message on the lock screen.
- **Dead tokens:** accepted tickets are remembered (`PushTicket`, 2-day TTL); every 30 minutes the server asks Expo for the receipts and deletes the tokens of uninstalled apps (`DeviceNotRegistered` is reported mostly in receipts, not tickets).
- **In the app:** the pharmacy and purchaser home screens show a dismissable `ExpiryBanner` (trial in its last 14 days; plan in its last 7 days, informational only if the store auto-renews it; or expired), and the Profile tab gets a red dot while something needs action. A push received while the app is open shows a toast that opens the right screen when tapped, never an automatic jump; a tapped background push opens it directly (`type: "payment"` opens the plans screen).
- **Subscription reminders:** `services/subscriptionReminder.ts` sends push + email when a paid subscription has 7, 3 or 1 days left and when it has ended (the 3-day nudge is push only, unless the 7-day one never went out). Trials, accounts not in `active` status and auto-renewing store plans are skipped. Each tier goes out once per subscription period (a renewal changes the end date and starts over), and the marker is claimed with one conditional update before sending, so overlapping runs cannot double-notify.

## Compression and HTTP caching

Responses over 1 KB are gzipped. Read-only catalogue GETs send `Cache-Control: private, max-age=N` with `Vary: Authorization` (medicines 60 s, companies 120 s, stockists 60 s, ads 60 s, admin dashboard 15 s), so a phone's HTTP cache never serves one account's response to the next. Admins get `no-store` on the editable lists (they would not see their own edits), and there is no stale-while-revalidate because ad media URLs are signed for 5 minutes. Not cached: auth, payments, billing, demands, urgent requests, announcements (per-user read state). Express already adds a weak ETag to every JSON response (computed on the body before gzip), so a matching `If-None-Match` gets a bodyless `304`; a response that differs per account has a different body and therefore never matches another account's ETag. (iOS applies this transparently through its URL cache; Android's default stack keeps no HTTP cache, so there it only saves nothing, it does not hurt.)

The app prefetches what the user is likely to open next: the Urgent tab's first page from the pharmacy home, and a demand or urgent request's detail on touch-down of its row. Both use the same query definition as the screen that reads them (`listOptions` / the detail hook's key), so a prefetch always lands in the cache the screen uses.

## Server-side cache (Redis, optional)

`REDIS_URL` turns on a shared JSON cache (`services/cache.ts`, ioredis); without it the same calls use a bounded in-memory map (500 entries, per process). MongoDB is always the source of truth, and Redis being down, slow or unconfigured is only a cache miss: commands fail at once (no offline queue, 500 ms timeout) and never fail a request. Cached: medicine list (60 s), company list (120 s), the public stockist list (60 s; admin views are never cached), the admin dashboard (15 s) and the demand-distribution catalogue (60 s). Keys contain every input that changes the answer, including whether the caller is an admin. Writes bust the matching prefix (SCAN, never KEYS). Not cached: ads (their media URLs are signed for 5 minutes) and announcements (per-user read state). Tests run with the cache off unless `CACHE_IN_TEST` is set.

## Operations

- **`GET /health`:** `{ success, status: "ok" | "degraded", db, redis: "up" | "down" | "not_configured", rateLimitStore, uptime, timestamp }`. Only the database decides the HTTP status (503 when it is down, which makes Render restart the service); Redis down is `degraded` but still 200, because the cache falls back to memory. No latency probes: it stays instant.
- **Request ids:** every response has `X-Request-Id` (the caller's if it is 1 to 64 characters of `A-Za-z0-9._-`, otherwise a UUID), every access-log line carries it, and every error body repeats it as `requestId`, so a user's "it failed" maps to one log line.
- **Shutdown:** on SIGTERM the server stops accepting, marks in-flight responses `Connection: close`, closes WebSockets and idle keep-alive sockets at once, cuts anything still running after 8 s, then closes Redis and MongoDB (hard stop at 10 s). With an idle keep-alive client open it exits in milliseconds instead of hanging until the 10 s force-kill.
- **Force update:** `GET /api/app-config` (public, cacheable 5 min) returns `minVersion`, `latestVersion` and store links, set with `APP_MIN_VERSION`, `APP_LATEST_VERSION`, `APP_STORE_URL_IOS` / `_ANDROID` (versions default to 1.0.0; the iOS link has no default because it needs your App Store id). At launch the app compares its version: below the minimum it shows a blocking "Update required" screen, below the latest only a dismissable banner. Web, network errors and a missing endpoint never block the app.
- **Headers:** `helmet` (nosniff, HSTS, no `X-Powered-By`, `X-Frame-Options: DENY`). MongoDB pool: 20 connections, 10 s heartbeat, `w: majority`.

## Scheduled jobs

Two Render cron services (`render.yaml`) run `node apps/api/dist/scripts/cron.js <task>`, which connects to MongoDB, runs the task and exits (locally: `npm run cron -- <task>`):

| Task | When | What |
|---|---|---|
| `remind-subscriptions` | 09:00 IST daily | expiry reminders (see Push notifications) |
| `cleanup` | 03:00 IST daily | deletes expired refresh tokens, push tickets older than 48 h and expired rate-limit rows (MongoDB's TTL indexes already do this, a little later; the job makes it explicit) |

Jobs set `MEDITRAP_JOB=1`, which skips the web service's production checklist (Cloudinary, RevenueCat, ... are not needed); they still need `MONGO_URI`, and the reminder job needs the SMTP and Expo variables.

## Uploads

multer (memory, magic-byte sniffing) → `optimizeUpload` → Cloudinary (private/authenticated). `optimizeUpload` re-encodes every image with `sharp`: auto-rotate, fit inside a preset, strip all metadata (GPS, camera), then WebP (profile 512 px, ads 1080 px) or high-quality JPEG (licence/ID scans, 2048 px, so they stay zoomable for verification). Videos pass through (max 20 MB, at most 3 uploads in flight at once; a 4th gets `503 busy`, because uploads are held in memory). Response headers `X-Original-Size` / `X-Optimized-Size` show the saving. Undecodable images get a 400.

## Rate limits

Pre-auth endpoints: login 5 **failed** attempts per 15 min per IP; signup 20 per hour per IP (every request counts, successful or not); forgot-password 3 per hour per email and 20 per hour per IP (every request counts, because it always answers 200 and sends mail); reset-password 10 per 15 min; refresh 10 per 15 min per **refresh-token id** (phones on one carrier IP must not block each other); plus a 1000/15 min IP backstop. After `authenticate`, `tieredLimiter` charges each request to exactly one per-user bucket: chat send 30/min, other writes 50/15 min, directory reads (medicine, company, stockist, purchaser, staff) 60/min, admin routes 500/15 min, everything else 200/15 min. Uploads (20/15 min) and payments (10/15 min) add their own route-level limit. Production uses a MongoDB-backed store on the app's connection (TTL-indexed `rateLimits` collection); dev and tests use memory. Responses are `429 {code:"rate_limited", retryAfter}` with `RateLimit-*` and `Retry-After` headers. `/health` reports `rateLimitStore`.

## Roles and access

Four collections back five roles: `User` (medical_owner, admin), `Stockist`, `Purchaser`, `Staff`. Access is enforced per route by `authorize(...)`; the summary below is by area (exact per-route roles are in [API.md](API.md)).

| Area | medical_owner | stockist | purchaser | staff | admin |
|---|---|---|---|---|---|
| Sign up / log in / refresh | ✔ | ✔ | ✔ | ✔ | login |
| Demands (create, list own, chat) | create + own | inbox, accept, dispatch, chat | – | – | read all |
| Urgent requests | create + chat | – | accept + chat | – | read |
| Medicines / companies (read) | ✔ | ✔ | ✔ | ✔ | ✔ + write |
| Stockist directory | ✔ | self | ✔ | – | approve / decline |
| Staff management | approve own | approve own | – | – | all |
| Purchasing card | approve requests | – | request | – | – |
| Ads / announcements | read | read (+ stats) | read | read | manage |
| Payments / billing | ✔ | – (free) | ✔ | – | verify |
| Admin console | – | – | – | – | ✔ |

Stockist-created ads are saved paused and go live only when an admin switches them on; only admins can change `isActive`. Urgent requests are capped at 5 per hour per pharmacy (each one pushes to every active purchaser). Medicine search uses an indexed prefix match on lower-cased copies of the names and falls back to a contains-search only when nothing starts with the text. Announcement read state lives in its own collection (`AnnouncementRead`).

Subscription gate (`requireActiveAccount`): applies to medical_owner and purchaser (90-day trial, then paid); stockists and staff need approval, not payment. Admin-pending accounts get `403` with a `code` the app turns into a status screen. Every state change the gate makes is a conditional database update (never a save of the copy it loaded), so a payment landing mid-request cannot be overwritten; an account stuck at `pending_payment` with a future end date is repaired on the next request. Logs (`EventLog`, `AdminAudit`) expire after 12 months via TTL indexes, matching the privacy policy.

## Auth

Access JWT (15 min) + opaque-ish refresh JWT (7 d), single-use rotation; only SHA-256 hashes are stored in `RefreshToken`. Replaying an already-used refresh token revokes every session of that account, except within 10 seconds of the rotation: a lost response on a bad network makes the app legitimately retry the spent token, and that continues the session instead of ending it. Logout revokes. Tokens live in SecureStore on device. The mobile client refreshes once on `401` (single flight) and signs out if that fails.

## Payment state machine

One `Payment` document per order. Transitions are enforced by `canTransition` and applied as **conditional updates** (`findOneAndUpdate` with `status: {$in: allowed-from}`), so double delivery (client verify + webhook, or webhook retries) grants access exactly once.

```mermaid
stateDiagram-v2
  [*] --> created: create-order (server picks amount)
  created --> authorized
  created --> captured: verify / webhook
  created --> failed
  authorized --> captured
  authorized --> failed
  failed --> captured: retry on same order
  captured --> refunded: full refund ends access
  refunded --> [*]
```

- Amount and plan come from the server plan table (`subscriptionPlans.ts`), never from the client. `verify` checks the HMAC **and** that the order belongs to the caller.
- On `captured`: renewal stacks on remaining time; an account never admin-verified goes to `pending_admin_verification`, a verified one stays active.
- Store purchases (Apple/Google via RevenueCat) land as `Payment` rows with `provider: app_store|play_store` through the same grant path (`billingService.applyStoreGrant`), de-duplicated by `BillingEvent.eventId`. See [BILLING.md](BILLING.md).

## Demand distribution

```mermaid
sequenceDiagram
  participant P as Pharmacy
  participant API
  participant S as Stockists
  P->>API: POST /demand (lines: medicine, qty)
  API->>API: match medicines → stockists that carry them
  API->>API: create SupplierDemand per stockist (unique demand+stockist)
  S->>API: GET /demand (assigned slices)
  S->>API: accept → dispatch → complete (pending→sent→accepted→dispatched→completed / rejected)
  P-->>S: chat on the demand
```

Urgent requests: a pharmacy posts one; purchasers see pending ones, the first to accept owns it (conditional update), then both chat.

## Endpoint summary

84 operations across Auth, User, Payment, Billing, Demand, Urgent Request, Medicine, Company, Stockist, Staff, Purchaser, Purchasing Card, Ads, Announcements, Admin. Full table: [API.md](API.md).

## Environment

Copy `apps/api/.env.example` to `apps/api/.env`.

| Variable | Needed | Notes |
|---|---|---|
| `MONGO_URI` | always | Atlas connection string |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | always | ≥32 random chars, different |
| `FRONTEND_URL` | prod | CORS allow-list (comma-separated origins) |
| `PUBLIC_URL` | prod | this API's own public URL; the password-reset email links to `<PUBLIC_URL>/reset-password`, a small page that opens the app |
| `RAZORPAY_KEY_ID/_SECRET/_WEBHOOK_SECRET` | optional | direct sales + debug testing. Unset = direct payments answer `503 payments_disabled` and the webhook `404`; store billing is unaffected |
| `REVENUECAT_SECRET_KEY`, `REVENUECAT_WEBHOOK_AUTH` | prod | store billing |
| `CLOUDINARY_*` | prod | document uploads |
| `SMTP_*` | prod | reset mail; in dev the mail text is logged instead |
| `SENTRY_DSN` | optional | crash reporting; unset = off |
| `REDIS_URL` | optional | shared cache (Upstash, Render Redis, or local `redis://localhost:6379`); unset = in-memory |
| `EXPO_ACCESS_TOKEN` | optional | only if Enhanced Push Security is on in your Expo account |

Blank values (`KEY=`, as copied from `.env.example`) count as not set. The API validates env at boot (zod) and refuses to start in production if a required value is missing. Mobile: `apps/mobile/.env.example` (`EXPO_PUBLIC_API_URL`, RevenueCat public keys, optional `EXPO_PUBLIC_SENTRY_DSN` and `EXPO_PUBLIC_MIXPANEL_TOKEN`; analytics events are listed in `apps/mobile/src/utils/analytics.ts`).

## Deployment

**API → Render** (`render.yaml`): installs only the API workspace (`npm ci -w apps/api --include=dev`), builds with `tsc`, starts `node dist/server.js`; health check `/health`. Set the secrets above in the Render dashboard (they are `sync: false`). Create the first admin with `npm run create-admin -w apps/api`.

**Mobile → EAS** (`apps/mobile/eas.json`): `eas build -p android|ios --profile production`, then `eas submit`. Needs a dev build (not Expo Go) for RevenueCat, Skia and Razorpay. Store listing, legal pages and review notes: [`store/`](../store); step list in `store/release-checklist.md`.

## CI/CD (GitHub Actions)

| Workflow | Trigger | What |
|---|---|---|
| `ci.yml` | push/PR to `main`, `develop`; reusable | typecheck + lint, then API tests (in-memory MongoDB), then API build |
| `deploy-api.yml` | push to `main` touching the API; manual | runs CI, then calls the Render deploy hook. Render auto-deploy is off (`render.yaml`), so only code that passed CI ships |
| `eas-build.yml` | manual | `eas build` for a chosen platform and profile |
| `eas-update.yml` | manual | OTA update. **Not usable until `expo-updates` is added and configured** (see the file header) |

Quality gates: Husky hooks run `lint-staged` before each commit (type-check of any workspace with staged TypeScript, ESLint `--fix` on staged mobile files) and validate the commit subject; PR branch names are checked in CI. `npm test -- --coverage` enforces a coverage floor (60% branches, 70% functions/lines/statements; actual is about 74% / 92% / 94% / 90%).

Repository secrets: `RENDER_DEPLOY_HOOK` (Render service > Settings > Deploy Hook), `EXPO_TOKEN` (expo.dev > Access tokens). Dependabot opens at most 5 weekly PRs per ecosystem (npm, GitHub Actions); Expo, React and React Native bumps are held back because they must move together (`npx expo install --fix`).

## Not built (by design, for later)

subscription-expiry push reminders (needs a scheduler), commit hooks and coverage gates, an automated device test pass.
