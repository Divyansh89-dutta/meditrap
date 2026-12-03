# Meditrap v2 — Final Backend + App Prompts

These are the last Claude Code prompts needed before moving to the Web Frontend (MEDITRAP-WEB-PROMPTS.md).

---

## PROMPT A: BACKEND — SUBSCRIPTION CRON JOBS & CLEANUP

### Context

You are working on the Meditrap v2 monorepo at the project root. The backend lives in `apps/api/`.

The backend is feature-complete except for **scheduled background tasks**. `docs/ARCHITECTURE.md` explicitly notes: _"Not built: subscription-expiry reminders (needs a scheduler)."_ The API is deployed on Render, which supports cron jobs via `render.yaml`.

**Current state:**
- `server.ts` already runs a `setInterval` every 30 min for `checkPushReceipts()` (push token cleanup)
- Two models pay subscriptions: `User` (medical_owner role) and `Purchaser` — both use the shared `ISubscription` interface from `models/_shared.ts` with fields: `subscriptionEndDate`, `autoRenews`, `billingProvider`, `isTrialActive`, `trialEndDate`, `accountStatus`, `paymentRequired`
- `billingProvider` values: `"razorpay" | "app_store" | "play_store" | null`
- Store subscriptions (app_store/play_store via RevenueCat) auto-renew unless the user cancels in the store. Razorpay subscriptions never auto-renew
- `pushService.ts` exports `sendPushNotifications(tokens, title, body, data)` and helpers like `pushToUser(role, accountId, title, body, data)` / `pushToRole(role, ...)`
- Push data contract: `{ type: "demand" | "urgent" | "announcement" | "payment" | "account", id?: string }`
- `routeForNotification.ts` on the mobile side already handles `type: "payment"` → navigates to `/subscription-plans`
- `mailer.ts` exports `sendMail(to, subject, text, html?)`
- `trialStatus.ts` exports `checkTrialStatus(acct)` and `TRIAL_DURATION_DAYS = 90`
- Rate limit store uses MongoDB with `MongoRateLimitStore` in `utils/rateLimitStore.ts`

### What to build

#### 1. Subscription Reminder Service

Create `apps/api/src/services/subscriptionReminder.ts`:

```typescript
/**
 * Subscription-expiry reminder system.
 * Runs as a Render cron job daily at ~9 AM IST.
 *
 * Rules:
 * - Only medical_owner (User model) and purchaser (Purchaser model) have subscriptions
 * - Skip accounts where autoRenews === true AND billingProvider is "app_store" or "play_store"
 *   (the store handles renewal — don't nag users whose subscription will auto-renew)
 * - Skip accounts in trial (isTrialActive === true) — they haven't paid yet
 * - Skip accounts already in "pending_payment" status (they already know)
 * - Reminder tiers:
 *   - 7 days before expiry: push + email
 *   - 3 days before expiry: push only (if 7-day wasn't sent, send both)
 *   - 1 day before expiry: push + email
 *   - On expiry day (subscriptionEndDate <= now): push + email "Your subscription has expired"
 * - Track reminders with a new `lastSubscriptionReminder` subdocument on the account
 *   to avoid re-sending the same tier within 20 hours
 */
```

Implementation details:

- Query across BOTH models (User with `role: "medical_owner"` and Purchaser) using the same logic
- For each account found:
  1. Calculate `daysUntilExpiry = Math.ceil((subscriptionEndDate - now) / DAY_MS)`
  2. Determine the tier: `7`, `3`, `1`, or `0` (expired)
  3. Check `lastSubscriptionReminder` — skip if same tier was sent within 20 hours
  4. Send push via `sendPushNotifications` using the account's `pushTokens` array, with `data: { type: "payment" }` (this routes to the subscription screen on the mobile app)
  5. Send email via `sendMail` for 7-day, 1-day, and expiry tiers (not 3-day push-only)
  6. Update `lastSubscriptionReminder` on the account: `{ tier, sentAt: new Date() }`
- Use `updateOne` with a filter (not `.save()`) to avoid race conditions with payment webhooks — same pattern as `accountService.ts`
- Export `async function remindExpiringSubscriptions(): Promise<{ reminded: number; skipped: number }>`

Email templates (plain text + simple HTML):
- **7-day**: Subject: "Your Meditrap subscription expires in 7 days" / Body: "Hi {name}, your {plan} subscription expires on {date}. Renew in the app to keep access to demands, urgent requests and supplier chat."
- **1-day**: Subject: "Your Meditrap subscription expires tomorrow" / Body: "Hi {name}, your subscription expires tomorrow ({date}). Open Meditrap and renew now."
- **Expired**: Subject: "Your Meditrap subscription has expired" / Body: "Hi {name}, your subscription expired on {date}. Renew in the app to restore access."

#### 2. Cleanup Service

Create `apps/api/src/services/cleanupService.ts`:

```typescript
/**
 * Periodic housekeeping. Runs as a Render cron job daily at ~3 AM IST.
 *
 * Tasks:
 * 1. Expired refresh tokens — RefreshToken model has no TTL index; delete where expiresAt < now
 * 2. Old push tickets — PushTicket model; receipts are polled within 30 min,
 *    so anything older than 48 h is a stale row. Delete where createdAt < now - 48h
 * 3. Rate-limit entries — the MongoRateLimitStore rows have a TTL index (expiresAt),
 *    but MongoDB's TTL scanner runs at most once per 60 s and can lag.
 *    Do an explicit deleteMany where expiresAt < now on the rateLimits collection.
 */
export async function runCleanup(): Promise<{ refreshTokens: number; pushTickets: number; rateLimits: number }>;
```

- Import `RefreshToken` from models, `PushTicket` from models
- For rate limits, use `mongoose.connection.collection("rateLimits")` directly (the collection name is `RATE_LIMIT_COLLECTION` in `utils/rateLimitStore.ts`)
- Log each step: `console.log("[cleanup] deleted N expired refresh tokens")`
- Return counts for logging/testing

#### 3. User Model Update

Add a `lastSubscriptionReminder` field to the shared subscription schema in `models/_shared.ts`:

```typescript
// In ISubscription interface:
lastSubscriptionReminder?: {
  tier: number;   // 7, 3, 1, or 0
  sentAt: Date;
};

// In subscriptionFields:
lastSubscriptionReminder: {
  type: { tier: Number, sentAt: Date },
  default: undefined,
  select: false,  // don't send to client
},
```

This automatically applies to both User and Purchaser models since they both spread `subscriptionFields`.

#### 4. Cron Entry Point

Create `apps/api/src/scripts/cron.ts`:

```typescript
#!/usr/bin/env tsx
/**
 * Standalone cron entry point for Render scheduled jobs.
 * Usage: node dist/scripts/cron.js <task>
 * Tasks: remind-subscriptions, cleanup
 *
 * Connects to the database, runs the task, disconnects, exits.
 * Does NOT start the HTTP server or WebSocket.
 */
import { connectDB, disconnectDB } from "../config/db.js";
import { initSentry } from "../config/sentry.js";
import { remindExpiringSubscriptions } from "../services/subscriptionReminder.js";
import { runCleanup } from "../services/cleanupService.js";

const task = process.argv[2];
const started = Date.now();

async function main() {
  initSentry();
  await connectDB();

  switch (task) {
    case "remind-subscriptions": {
      const r = await remindExpiringSubscriptions();
      console.log(`[cron] remind-subscriptions done: ${r.reminded} reminded, ${r.skipped} skipped (${Date.now() - started}ms)`);
      break;
    }
    case "cleanup": {
      const r = await runCleanup();
      console.log(`[cron] cleanup done: ${r.refreshTokens} tokens, ${r.pushTickets} tickets, ${r.rateLimits} rate-limits (${Date.now() - started}ms)`);
      break;
    }
    default:
      console.error(`[cron] unknown task: "${task}". Available: remind-subscriptions, cleanup`);
      process.exit(1);
  }
}

main()
  .catch((e) => { console.error("[cron] failed:", e); process.exit(1); })
  .finally(() => void disconnectDB().then(() => process.exit(0)));
```

#### 5. render.yaml — Add Cron Services

Append after the existing `services` web entry in `render.yaml`:

```yaml
  # --- Cron jobs ---
  - type: cron
    name: meditrap-subscription-reminders
    runtime: node
    schedule: "30 3 * * *"  # 03:30 UTC = 09:00 IST daily
    buildCommand: npm ci -w apps/api --include=dev && npm run build -w apps/api
    startCommand: node dist/scripts/cron.js remind-subscriptions
    envVars:
      - { key: NODE_ENV, value: production }
      - { key: MONGO_URI, sync: false }
      - { key: SMTP_HOST, sync: false }
      - { key: SMTP_PORT, value: "587" }
      - { key: SMTP_USER, sync: false }
      - { key: SMTP_PASS, sync: false }
      - { key: EXPO_ACCESS_TOKEN, sync: false }
      - { key: SENTRY_DSN, sync: false }

  - type: cron
    name: meditrap-cleanup
    runtime: node
    schedule: "30 21 * * *"  # 21:30 UTC = 03:00 IST daily
    buildCommand: npm ci -w apps/api --include=dev && npm run build -w apps/api
    startCommand: node dist/scripts/cron.js cleanup
    envVars:
      - { key: NODE_ENV, value: production }
      - { key: MONGO_URI, sync: false }
      - { key: SENTRY_DSN, sync: false }
```

#### 6. npm Scripts

In `apps/api/package.json`, add:
```json
"cron": "tsx scripts/cron.ts"
```

In root `package.json`, add:
```json
"cron": "npm run cron -w apps/api --"
```

#### 7. Tests

Create `apps/api/src/tests/cron.test.ts`:

```
Test suite: "Subscription reminder cron"

Setup:
- Create a mock push transport (like existing push tests do with __setPushTransportForTests)
- Create test accounts in both User and Purchaser models

Tests:
1. "sends 7-day reminder to medical_owner expiring in 6 days"
   - Create User with subscriptionEndDate = now + 6 days, autoRenews: false, pushTokens: ["ExponentPushToken[test]"]
   - Run remindExpiringSubscriptions()
   - Assert push was sent with type: "payment"
   - Assert lastSubscriptionReminder.tier === 7
   
2. "sends 1-day reminder to purchaser expiring tomorrow"
   - Create Purchaser with subscriptionEndDate = now + 20 hours
   - Run → assert tier === 1

3. "sends expired reminder when subscriptionEndDate is in the past"
   - Create User with subscriptionEndDate = now - 2 hours
   - Run → assert tier === 0

4. "skips store subscription with autoRenews: true"
   - Create User with autoRenews: true, billingProvider: "app_store", subscriptionEndDate = now + 3 days
   - Run → assert push NOT sent

5. "skips if same tier already sent within 20 hours"
   - Create User with subscriptionEndDate = now + 6 days, lastSubscriptionReminder: { tier: 7, sentAt: now - 10h }
   - Run → assert push NOT sent

6. "re-sends if tier was sent more than 20 hours ago"
   - Same but sentAt = now - 25h → assert push sent

7. "sends to both User and Purchaser in one run"
   - Create one of each, both expiring in 6 days
   - Run → assert reminded === 2

Test suite: "Cleanup cron"

8. "deletes expired refresh tokens"
   - Create RefreshToken with expiresAt = now - 1 hour
   - Create RefreshToken with expiresAt = now + 1 hour
   - Run runCleanup()
   - Assert first deleted, second kept

9. "deletes push tickets older than 48 hours"
   - Create PushTicket with createdAt = now - 49 hours
   - Run → assert deleted

10. "deletes expired rate-limit entries"
    - Insert into rateLimits collection: { _id: "test:key", hits: 5, expiresAt: now - 1h }
    - Run → assert deleted
```

#### 8. Update ARCHITECTURE.md

Find the line `- **Not built:** subscription-expiry reminders (needs a scheduler).` and replace with:
```
- **Subscription reminders:** `services/subscriptionReminder.ts` sends push + email at 7d, 3d, 1d before and on expiry day, skipping store auto-renewing plans. Runs as a Render cron job daily at 09:00 IST (`scripts/cron.ts remind-subscriptions`).
- **Cleanup:** `services/cleanupService.ts` sweeps expired refresh tokens, old push tickets and stale rate-limit rows. Runs daily at 03:00 IST (`scripts/cron.ts cleanup`).
```

### Validation

```bash
npm run typecheck -w apps/api
npm test -w apps/api
# Expect all existing 209 tests + ~10 new tests to pass
```

---

## PROMPT B: MOBILE APP — SUBSCRIPTION REMINDER HANDLING & TRIAL COUNTDOWN

### Context

You are working on the Meditrap v2 monorepo at the project root. The mobile app lives in `apps/mobile/`.

The backend cron job (Prompt A) sends push notifications with `{ type: "payment" }` for subscription-expiry reminders. The mobile app already handles this in `routeForNotification.ts` → navigates to `/subscription-plans`. However, there are several **mobile-side improvements** needed to make the subscription lifecycle feel polished.

**Current state:**
- `subscription-plans.tsx` exists with full plan selection, payment flow (RevenueCat store / Razorpay debug), restore purchases
- `payment-pending.tsx` exists as a gate overlay when `gate === "payment"`
- `useAuthStore` has a `gate` field set to `"payment"` when the account is in `pending_payment` status
- `usePlanPicker` hook handles RevenueCat + Razorpay flows
- `trialStatus.ts` on the backend sends trial info in the account response
- The mobile app receives `subscriptionEndDate`, `isTrialActive`, `trialEndDate`, `autoRenews`, `billingProvider` from the `/user/me` response (via `refreshMe()`)
- Push notifications are already configured and working
- `SubscriptionDisclosure` component exists for legal text below plan cards
- Theme: Primary `#0D9488` (teal), glass morphism, dark mode, Reanimated animations

### What to build

#### 1. Subscription Status Banner

Create `apps/mobile/src/features/billing/SubscriptionBanner.tsx`:

A dismissable banner that shows on the home/dashboard screen when the subscription is nearing expiry. This provides an in-app reminder on top of the push notifications from the cron job.

```typescript
/**
 * Shows a contextual banner on the home screen for medical_owner and purchaser roles:
 *
 * States:
 * 1. Trial active, > 14 days remaining: no banner
 * 2. Trial active, ≤ 14 days remaining:
 *    "Your free trial ends in {days} days. Subscribe to keep access."
 *    [Subscribe] button → /subscription-plans
 *    Color: warning (amber)
 *
 * 3. Paid subscription, > 7 days remaining: no banner
 * 4. Paid subscription, ≤ 7 days, autoRenews=true (store billing):
 *    "Your plan renews on {date}."
 *    No action button (auto-renewing is handled by the store)
 *    Color: info (blue)
 *
 * 5. Paid subscription, ≤ 7 days, autoRenews=false (razorpay / cancelled store):
 *    "Your subscription expires in {days} days. Renew now."
 *    [Renew] button → /subscription-plans
 *    Color: warning (amber), then error (red) if ≤ 1 day
 *
 * 6. Subscription expired (should not normally show — the payment gate overlay catches this):
 *    "Your subscription has expired."
 *    [Renew] button → /subscription-plans
 *    Color: error (red)
 *
 * Props: none — reads from useAuthStore (account data from refreshMe)
 * Dismiss: per-session (useState flag). Reappears on next app launch.
 * Animation: Reanimated entering FadeIn.duration(300) / exiting FadeOut.duration(200)
 */
```

Design:
- Use the app's existing `Card` component with `variant="filled"`
- Left edge: colored stripe (4px) based on severity (amber/red/blue)
- Icon: `time-outline` (warning), `checkmark-circle-outline` (info/renewing), `alert-circle-outline` (error/expired)
- Dismiss "×" button in top-right corner
- Respect dark mode (use theme tokens, no hardcoded colors)

#### 2. Trial Countdown on Profile

Update the profile screen for `medical_owner` and `purchaser` to show trial/subscription status:

In `apps/mobile/src/features/profile/` (or wherever the profile section renders subscription info), add a section:

```typescript
/**
 * "Subscription" section on the profile screen showing:
 *
 * If trial active:
 *   Plan: Free trial
 *   Ends: {trialEndDate formatted}
 *   Days remaining: {N} days
 *   [Choose a plan] → /subscription-plans
 *
 * If paid, active:
 *   Plan: {Monthly / Quarterly / Yearly}
 *   Expires: {subscriptionEndDate formatted}
 *   Auto-renews: Yes (via App Store / Google Play) | No
 *   [Manage subscription] → /subscription-plans  (or Platform.select to open store settings)
 *
 * If expired:
 *   Plan: Expired
 *   Expired on: {subscriptionEndDate}
 *   [Renew now] → /subscription-plans
 */
```

For the "Manage subscription" button when `autoRenews === true`:
- On iOS: deep-link to `Linking.openURL("https://apps.apple.com/account/subscriptions")`
- On Android: deep-link to `Linking.openURL("https://play.google.com/store/account/subscriptions")`
- On Web: show "Manage in the App Store or Google Play" text instead of a button

#### 3. Notification Handling Improvements

Update `apps/mobile/src/features/notifications/` to handle the subscription reminder push better:

```typescript
/**
 * When a push with type: "payment" is received while the app is in the foreground:
 * - Don't navigate automatically (disruptive)
 * - Show an in-app toast/alert: "Your subscription expires soon. Tap to renew."
 * - Tapping the toast navigates to /subscription-plans
 *
 * When received while app is in the background and tapped:
 * - Navigate to /subscription-plans (this already works via routeForNotification)
 */
```

If the app doesn't have an in-app toast system yet, create a minimal one:
- Create `apps/mobile/src/ui/Toast.tsx` — an animated Reanimated overlay at the top of the screen
- Auto-dismiss after 5 seconds
- Tappable to navigate
- Use `SlideInUp` / `SlideOutUp` animations
- Show icon, title, body
- Create a simple `useToast()` hook with a Zustand store or React context

If a toast/snackbar already exists, use that.

#### 4. Badge Count for Subscription

If the app has a tab badge system, add a badge dot to the Profile tab when:
- Trial is ≤ 14 days from expiring
- Subscription is ≤ 7 days from expiring and not auto-renewing

This nudges the user to check their profile → subscription section. Use a simple red dot badge, no number.

### Implementation notes

- All date calculations should use the same `DAY_MS = 86_400_000` constant
- Format dates using `Intl.DateTimeFormat` or the app's existing date formatter
- The `refreshMe()` response already includes all subscription fields — no new API calls needed
- Don't add a `type: "subscription_reminder"` push type — reuse `type: "payment"` to keep the contract simple
- Test on web too — `SubscriptionBanner` should render (minus animations if Reanimated doesn't work on web)
- Use `Platform.select` for the manage-subscription deep links

### Validation

```bash
npm run typecheck -w apps/mobile
npm run lint -w apps/mobile
# Manual: check the banner renders on a home screen in the Expo dev client
```

---

## PROMPT C: BACKEND — API POLISH & PRODUCTION READINESS

### Context

You are working on the Meditrap v2 monorepo at the project root. The backend lives in `apps/api/`.

The API is functionally complete. This prompt covers small production-readiness improvements that make the API more robust for real-world usage. None of these change the API contract — they're internal improvements.

### What to build

#### 1. Graceful Shutdown Improvement

In `apps/api/src/server.ts`, the shutdown already closes WebSocket and DB. Improve it:

```typescript
// In the shutdown function, add:
// - Stop accepting new connections: server.close() already does this
// - Drain existing HTTP connections: set a Connection: close header on inflight responses
// - Log how many connections were active at shutdown time

// After server.close():
server.closeAllConnections?.(); // Node 18.2+: kills keep-alive connections after close()
```

This ensures Render's deploy-and-drain cycle doesn't hang on keep-alive connections.

#### 2. Health Check Enhancement

The existing `/health` endpoint likely returns `{ status: "ok" }`. Enhance it to also check dependencies:

In the route that serves `/health` (likely in `apps/api/src/app.ts` or routes):

```typescript
/**
 * GET /health — enhanced health check
 *
 * Returns:
 * {
 *   status: "ok" | "degraded",
 *   uptime: number (seconds),
 *   db: "up" | "down",
 *   redis: "up" | "down" | "not_configured",
 *   timestamp: ISO string
 * }
 *
 * Returns 200 even when degraded (Redis down is acceptable — the in-memory fallback works).
 * Returns 503 only when the database is down (Render's health check will restart the service).
 */
```

Do NOT add latency checks (they'd slow the health endpoint itself). Just check `mongoose.connection.readyState` and whether the Redis client is connected.

#### 3. Request ID Middleware

Create `apps/api/src/middlewares/requestId.ts`:

```typescript
/**
 * Assigns a unique request ID to every request.
 * - Uses the incoming X-Request-Id header if present (Render sets one)
 * - Otherwise generates a nanoid
 * - Sets it on res.setHeader("X-Request-Id", id) and req.requestId
 * - The error handler and request logger can then include it
 *
 * This helps trace a user's bug report ("it failed") to a specific request in the logs.
 */
```

- Use `crypto.randomUUID()` (built into Node, no dependency needed) as the fallback
- Add `requestId?: string` to Express Request interface augmentation (wherever the app does `declare module "express"`)
- Mount it as the very first middleware in `app.ts`, before even the JSON parser
- Update `requestLogger.ts` to include the request ID in log output
- Update `errorHandler.ts` to include the request ID in error responses:
  ```json
  { "success": false, "message": "...", "requestId": "abc-123" }
  ```

#### 4. Security Headers

In `apps/api/src/app.ts`, add basic security headers (without installing helmet — keep dependencies minimal):

```typescript
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  res.setHeader("X-XSS-Protection", "0"); // modern browsers don't need this; "0" disables buggy legacy filters
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});
```

Mount this early, before routes but after CORS.

#### 5. MongoDB Connection Options

In `apps/api/src/config/db.ts`, ensure the connection options include:

```typescript
await mongoose.connect(env.MONGO_URI, {
  // These may already be set — add only what's missing:
  maxPoolSize: 10,          // default is 100, but Render starter has limited connections
  serverSelectionTimeoutMS: 5000,  // fail fast if Atlas is unreachable
  heartbeatFrequencyMS: 10000,     // detect failover faster
  retryWrites: true,
  w: "majority",
});
```

Don't change existing options — only add missing ones.

#### 6. Tests

Add to an existing or new test file:

```
Tests:
1. "health endpoint returns db status" — GET /health → 200 with db: "up"
2. "request ID is set on responses" — any request → response has X-Request-Id header
3. "security headers are present" — any request → X-Content-Type-Options, X-Frame-Options present
4. "error responses include requestId" — trigger a 404 → body has requestId field
```

### Validation

```bash
npm run typecheck -w apps/api
npm test -w apps/api
```

---

## PROMPT D: MOBILE APP — FINAL POLISH & PRODUCTION READINESS

### Context

You are working on the Meditrap v2 monorepo at the project root. The mobile app lives in `apps/mobile/`.

The mobile app is feature-complete. This prompt covers the last polish items before device testing and store submission.

### What to build

#### 1. App Version Display

Add the app version to the profile/settings screen for all roles:

```typescript
/**
 * At the bottom of every role's profile tab, show:
 * "Meditrap v{version} ({buildNumber})"
 * in small, muted text.
 *
 * Use expo-constants:
 * import Constants from "expo-constants";
 * const version = Constants.expoConfig?.version ?? "?";
 * const buildNum = Constants.expoConfig?.ios?.buildNumber
 *   ?? Constants.expoConfig?.android?.versionCode?.toString()
 *   ?? "";
 *
 * On web: show just the version, no build number.
 * This helps support conversations: "What version are you on?"
 */
```

#### 2. Force Update Check

Create `apps/mobile/src/features/common/useForceUpdate.ts`:

```typescript
/**
 * Checks the API for a minimum supported version on app launch.
 *
 * Backend side: add a simple GET /api/app-config (public, no auth) that returns:
 * { minVersion: "1.0.0", latestVersion: "1.0.0", storeUrl: { ios: "...", android: "..." } }
 *
 * Mobile side:
 * - On app launch (in root _layout.tsx or a provider), call /api/app-config
 * - Compare Constants.expoConfig.version against minVersion using semver comparison
 * - If current < minVersion: show a full-screen non-dismissable modal:
 *   "Update Required"
 *   "A new version of Meditrap is available. Please update to continue."
 *   [Update Now] → Linking.openURL(storeUrl[platform])
 * - If current < latestVersion but >= minVersion: show a dismissable banner:
 *   "A new version is available. Update for the latest features."
 *   [Update] / [Later]
 *
 * On web: skip entirely.
 * On network error: skip silently (don't block the app if the config endpoint is down).
 *
 * Simple semver comparison (a.b.c > x.y.z): split by ".", compare numerically left to right.
 * No need for the full semver npm package.
 */
```

Backend side — add to `apps/api/src/routes/index.ts` (outside the authenticated routes):

```typescript
// Public app config (no auth, no rate limit beyond the backstop)
apiRouter.get("/app-config", (_req, res) => {
  res.json({
    minVersion: env.APP_MIN_VERSION || "1.0.0",
    latestVersion: env.APP_LATEST_VERSION || "1.0.0",
    storeUrl: {
      ios: "https://apps.apple.com/app/meditrap/id__APP_ID__",
      android: "https://play.google.com/store/apps/details?id=com.meditrap.app",
    },
  });
});
```

Add `APP_MIN_VERSION` and `APP_LATEST_VERSION` as optional env vars (default "1.0.0").

#### 3. Network Status Indicator

Create `apps/mobile/src/features/network/OfflineBanner.tsx`:

```typescript
/**
 * A thin banner at the top of the screen (below status bar) that shows when the device is offline.
 *
 * Uses @react-native-community/netinfo (already in Expo):
 * import NetInfo from "@react-native-community/netinfo";
 *
 * Shows: "No internet connection" with a red/orange background
 * When reconnected: briefly shows "Back online" in green, then slides out
 * Animation: Reanimated SlideInUp/SlideOutUp
 *
 * Mount in the root (app) _layout.tsx so it appears on every screen.
 * On web: use navigator.onLine / window.addEventListener("online"/"offline")
 */
```

#### 4. Deep Link Configuration

Create `apps/mobile/app.config.ts` additions for deep linking:

```typescript
/**
 * Add to the existing app.config.ts:
 *
 * scheme: "meditrapapp",   // may already exist
 *
 * ios: {
 *   ...existing,
 *   associatedDomains: ["applinks:medi-trap.com"],  // for universal links later
 * },
 *
 * android: {
 *   ...existing,
 *   intentFilters: [
 *     {
 *       action: "VIEW",
 *       autoVerify: true,
 *       data: [{ scheme: "https", host: "medi-trap.com", pathPrefix: "/reset-password" }],
 *       category: ["BROWSABLE", "DEFAULT"],
 *     },
 *   ],
 * },
 *
 * Currently the app uses `meditrapapp://reset-password?token=...` for password reset deep links.
 * This adds support for `https://medi-trap.com/reset-password?token=...` as well (universal/app links).
 * The Expo Router file-based routing will automatically handle both.
 *
 * ONLY add the scheme and intent filters. The actual `apple-app-site-association` and
 * `.well-known/assetlinks.json` files need to be hosted on medi-trap.com (a later manual step).
 */
```

#### 5. Haptic Feedback on Key Actions

Add light haptic feedback using `expo-haptics` on key user actions:

```typescript
/**
 * Add Haptics.impactAsync(ImpactFeedbackStyle.Light) to:
 * - Tab bar: on tab press (in TabBar.tsx onPress handler)
 * - Pull-to-refresh: when refresh starts
 * - Send message: when a chat message is sent successfully
 * - Payment: when a payment succeeds
 * - Toggle switches: when any switch/checkbox is toggled
 *
 * Guard with Platform.OS !== "web" (haptics don't exist on web).
 * import * as Haptics from "expo-haptics" is already available in Expo SDK 54.
 *
 * Keep it subtle — only Light impact, never Heavy or Notification.
 */
```

#### 6. Keyboard Avoiding Improvements

Check and fix keyboard avoidance on form screens:

```typescript
/**
 * Audit all form screens (signup forms, create-demand, chat input, profile edit)
 * and ensure they use KeyboardAvoidingView or the equivalent:
 *
 * - Expo's <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"}>
 * - Or react-native-keyboard-aware-scroll-view if already installed
 * - Chat screens: ensure the input bar stays above the keyboard
 * - Signup screens: ensure the bottom "Submit" button scrolls into view
 *
 * On web: KeyboardAvoidingView does nothing (the browser handles it).
 * This is a critical UX issue — if a user can't see the submit button, they'll think the app is broken.
 */
```

### Validation

```bash
npm run typecheck -w apps/mobile
npm run lint -w apps/mobile
```

---

## Execution Order

```
1. Run PROMPT A (backend cron jobs) → commit
2. Run PROMPT B (mobile subscription UI) → commit
3. Run PROMPT C (backend production polish) → commit
4. Run PROMPT D (mobile final polish) → commit
5. Then move to MEDITRAP-WEB-PROMPTS.md (5 prompts for web frontend)
```

After all prompts: external service setup → device testing → store submission.
