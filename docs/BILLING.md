# Billing

**Decision:** subscriptions are bought through **Apple In-App Purchase and Google Play Billing**, managed by **RevenueCat**. Razorpay remains in the API for direct/invoiced customers and for debug testing, but release builds on iOS and Android never use it. Reasons and policy background: `store/ASO.md` §8.

## How it works

```
 app (iOS/Android)                RevenueCat                       Meditrap API
 ───────────────                  ──────────                       ────────────
 Purchases.logIn("user:<id>") ──▶ links purchases to the account
 purchasePackage() ─▶ store sheet ─▶ store receipt ─▶ RevenueCat validates with Apple/Google
                                      │                               │
                                      ├── webhook (Authorization) ───▶ POST /api/billing/revenuecat/webhook
 POST /api/billing/sync ──────────────┼──────────────────────────────▶ server calls RevenueCat REST (secret key)
                                      ◀── subscriber + expiry ────────  and applies what the USER REALLY OWNS
 refreshMe() ◀── account now has subscriptionEndDate, billingProvider, autoRenews
```

- **The device is never trusted.** The app cannot grant itself access. Entitlements change only from a RevenueCat webhook (shared-secret `Authorization` header) or from `/billing/sync`, where the **server** asks RevenueCat.
- **appUserID** = `user:<accountId>` (pharmacy) or `purchaser:<accountId>`. Anonymous RevenueCat ids are ignored.
- **Access end** = the store's `expiration_at_ms`, never shortened below time the user already has (e.g. from Razorpay).
- **First purchase** still waits for admin verification (drug-licence check); renewals of an already-verified account stay active.
- **Events handled:** `INITIAL_PURCHASE`, `RENEWAL`, `PRODUCT_CHANGE`, `UNCANCELLATION`, `NON_RENEWING_PURCHASE` grant; `CANCELLATION` turns auto-renew off (access continues to the paid-through date) unless `cancel_reason = CUSTOMER_SUPPORT` (a refund: access ends now, `Payment` marked `refunded`); `EXPIRATION` only flips the flag (the stored end date already ends access); `TEST` is acknowledged; everything else is acknowledged and ignored.
- **Idempotent and order-safe:** each event id is stored once (`BillingEvent`, 90-day TTL); stale cancel/expire events can't override a newer renewal.
- **Records:** every store purchase creates a `Payment` (`provider: app_store | play_store`, `orderId: rc_<transaction id>`).

## One-time setup

### 1. Store products (identical ids in both stores)
| Plan | Product id | Period |
|---|---|---|
| 1 month | `meditrap_monthly` | 1 month, auto-renewing |
| 3 months | `meditrap_quarterly` | 3 months, auto-renewing |
| 12 months | `meditrap_yearly` | 1 year, auto-renewing |

- **App Store Connect:** a Subscription Group ("Meditrap Access") with those three products; localised names/descriptions; a screenshot of the plans screen for review; agree the **Paid Apps Agreement** and complete tax/banking. Products are reviewed together with the first app version.
- **Play Console:** Monetize → Subscriptions → create the three subscriptions, each with one base plan of the matching period, then activate them. Publish at least to internal testing.
- **Prices:** pick the nearest store price point to ₹300 / ₹600 / ₹1,200 (India tiers may not match exactly; e.g. ₹299/₹599/₹1,199). The app always displays the **store's own localised price**; nothing in the app or listings should hard-code it.

### 2. RevenueCat
1. Create a project; add an **iOS** app (bundle id `com.meditrap.app`) and an **Android** app (package `com.meditrap.app`); connect App Store Connect (in-app purchase key) and Play (service-account JSON).
2. Import the three products; create one **entitlement** (e.g. `access`) attaching all three; create an **Offering** `default` as *current* with the three products as packages.
3. **Webhook:** Integrations → Webhooks → URL `https://<api-domain>/api/billing/revenuecat/webhook`; set an **Authorization header** value, e.g. `Bearer <random 32+ chars>`; send events for production **and** sandbox.
4. Keys: **public SDK keys** (iOS, Android) → app; **secret API key** (v1) → server.

### 3. Environment
| Where | Variable | Value |
|---|---|---|
| API (Render) | `REVENUECAT_WEBHOOK_AUTH` | the **exact** Authorization header value from step 2.3 |
| API (Render) | `REVENUECAT_SECRET_KEY` | RevenueCat secret API key |
| App (EAS env) | `EXPO_PUBLIC_RC_IOS_KEY`, `EXPO_PUBLIC_RC_ANDROID_KEY` | public SDK keys |
| App (debug only) | `EXPO_PUBLIC_BILLING=razorpay` | use the legacy Razorpay WebView flow in a debug build (ignored in release) |

The API requires the two RevenueCat variables in production (like Razorpay's).

## Test plan (needs real devices; none of this runs in the simulator-less dev environment)
1. **Webhook wiring:** RevenueCat dashboard → send a **TEST** event → API replies `200 {result:"test"}`; a wrong header returns 401.
2. **iOS sandbox:** create a Sandbox Apple ID; install a TestFlight/dev build; buy each plan; confirm `/billing/sync` activates it and the account shows *Awaiting verification* (first purchase) then *Active* after admin approval. Sandbox renewals run on an accelerated clock: confirm `RENEWAL` extends access.
3. **Android:** add yourself as a licence tester; install from the internal test track (Play Billing needs a Play-installed build); repeat.
4. **Restore:** reinstall, sign in, **Restore purchases** → access returns.
5. **Cancel:** cancel in the store → `autoRenews:false`, access continues to the end date, banner reads "Ends …".
6. **Refund:** refund a sandbox/test purchase (Apple: Report a Problem in sandbox is limited; Play: refund from Console) → `CANCELLATION` with `CUSTOMER_SUPPORT` ends access.
7. **Wrong account:** sign in as user B on a device that bought as user A → no access (purchases belong to the signed-in appUserID; RevenueCat transfers only if configured to).

## Known limits
- **Free trial vs store trials:** the 90-day trial is Meditrap's own (no payment details). No store introductory offer is configured.
- **Sync vs webhook transaction ids:** `/billing/sync` may record a transaction under a fallback id when RevenueCat's REST response omits `store_transaction_id`, so one purchase can appear as two `Payment` rows. Access is unaffected (end date = max). Reconcile in reporting if needed.
- **Price in `Payment.amount`** is what the store charged in the buyer's currency (minor units), so revenue reports must group by `currency`.
- **Receipts of record** live with Apple/Google/RevenueCat; use their dashboards for tax and payout reconciliation. Razorpay settlements remain separate.
