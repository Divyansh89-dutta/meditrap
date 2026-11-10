# Release checklist

Work top to bottom. Items marked **GATE** block store submission.

## 0. Decisions and legal (GATE)
- [ ] **Billing path decided** (`store/ASO.md` §8): Play Billing + StoreKit (recommended), or sales-led B2B. Razorpay-only is **not** safe to submit.
- [ ] Legal entity, support email, grievance officer, addresses filled in **every** `[[FILL …]]` marker: run `npm run store:check-fill` → must report **0**.
- [ ] Privacy policy, Terms, Refund pages **published on HTTPS** and the URLs entered in both stores and in `EXPO_PUBLIC_LEGAL_URL`.
- [ ] Counsel has reviewed privacy policy and terms (DPDP Act obligations, GST wording, jurisdiction).
- [ ] Web **account-deletion** page live (required in Play's Data safety form).

## 1. Backend (production)
- [ ] MongoDB Atlas production cluster; IP/network access restricted; backups on; `MONGO_URI` set.
- [ ] Render service from `render.yaml`; env vars set: `MONGO_URI`, `RAZORPAY_*`, `CLOUDINARY_*`, `SMTP_*`, `FRONTEND_URL`, `NODE_ENV=production`. JWT secrets generated (≥32 chars; never reuse dev).
- [ ] **Razorpay live keys** + webhook `https://<api>/api/payment/webhook` with events `payment.captured`, `order.paid`, `payment.failed`, `refund.processed`; webhook secret set. Do a ₹1/low-value live test, then refund it.
- [ ] Cloudinary production account; confirm uploads are `authenticated` (not public) in the dashboard.
- [ ] SMTP/email domain with SPF + DKIM; send a real password-reset and confirm inbox delivery.
- [ ] Custom API domain, **SSL active**, `GET /health` returns 200 with `db: up`.
- [ ] First admin: `npm run create-admin -w apps/api -- admin@yourdomain "Name"`; store the password in a password manager.
- [ ] Review accounts: `npm run seed:review -w apps/api` (see script) and paste into `store/app-review-notes.md`.
- [ ] Load test auth + demand creation; confirm rate limits behave (429, not 500) under load.
- [ ] **Crash/error monitoring** (Sentry or similar) on API and app. Update privacy policy + data-safety forms if added.
- [ ] Server-side **push sender** for new demands/urgent requests (payload contract in `routeForNotification.ts`) — or consciously ship v1.0 without server push.

## 2. App build (Expo / EAS)
- [ ] `eas init` → set `EAS_PROJECT_ID`; `eas login`.
- [ ] Env per profile: `eas env:create --environment production --name EXPO_PUBLIC_API_URL --value https://<api>` (+ `EXPO_PUBLIC_LEGAL_URL`). The production build refuses to start without the API URL by design.
- [ ] Bundle id / package `com.meditrap.app` registered (Apple Developer + Play Console) — **cannot be changed after the first upload**.
- [ ] Version `1.0.0` in `app.config.ts`; build numbers auto-increment (`eas.json`, `appVersionSource: remote`).
- [ ] Replace the generated icon/splash (`apps/mobile/assets/`) with designed art; re-export store icons.
- [ ] `npx expo-doctor` clean; `npm run typecheck` + `npm run lint -w apps/mobile` clean; `npm test -w apps/api` green.
- [ ] Development build on a **real Android and a real iPhone**: sign-up with camera, login, payment, chat, swipe/long-press, push token registration, dark mode, large-text setting, TalkBack/VoiceOver pass. (None of this has been run on a device during development.)
- [ ] Production builds: `eas build --platform android --profile production` and `--platform ios --profile production`.

## 3. Google Play Console
- [ ] Create app (name from `store/aso/google-play.md`), default language en-IN, add hi-IN.
- [ ] Store listing: texts, 512 icon, feature graphic, 8 phone screenshots (EN + HI captions).
- [ ] **App content:** privacy policy URL; Data safety (`store/data-safety.md`); content rating (IARC); target audience 18+; ads declaration (**contains ads**: sponsored stockist content); health apps declaration; **app access** → paste credentials from `store/app-review-notes.md`.
- [ ] Billing set up (Play Billing products, or the approved alternative-billing programme).
- [ ] Testing: internal testing track first. **Personal developer accounts created recently need a closed test (about 12 testers for 14 days) before production — verify the current requirement for your account type**; organisation accounts are usually exempt.
- [ ] Upload AAB (`eas submit --platform android --profile production`), fix pre-launch report findings (accessibility, crashes, permissions).
- [ ] Roll out staged (e.g. 20% → 100%).

## 4. App Store Connect
- [ ] Apple Developer Program enrolled; agreements, tax and banking complete (**Paid Apps Agreement** needed for in-app purchases).
- [ ] App record: name, subtitle, keywords, description, promo text, categories, copyright, support/marketing/privacy URLs.
- [ ] 6.9" screenshots (1320×2868), EN + HI captions.
- [ ] **App Privacy** labels (`store/data-safety.md`); age rating questionnaire; export compliance (`ITSAppUsesNonExemptEncryption` already false).
- [ ] In-App Purchase products created and approved (if option A).
- [ ] **App Review Information:** demo accounts + notes from `store/app-review-notes.md`.
- [ ] `eas submit --platform ios --profile production`; TestFlight internal test; then submit for review.

## 5. Product quality gates (from the original brief)
- [ ] All API endpoints exercised (Postman collection in `docs/`).
- [ ] Payment flow tested in Razorpay **test mode**, then live (see §1).
- [ ] Push notifications working end to end.
- [ ] Deep links working (`meditrapapp://reset-password?...`); add universal/app links if a domain is available.
- [ ] Privacy policy URL live · Terms URL live.
- [ ] Screenshots captured for all required sizes · app icon exported in all sizes.
- [ ] Bundle ID / package finalised · EAS profiles configured.
- [ ] Razorpay production keys set · MongoDB production cluster ready · Cloudinary production account set.
- [ ] API domain configured · SSL certificate active.
- [ ] Rate limiting tested under load.
- [ ] Account deletion working (in-app **and** web URL).

## 6. After launch (first 30 days)
- [ ] Reply to every review within 48 h; watch Android vitals (crash/ANR) and ASC crash reports.
- [ ] Day 7: check search-term reports and adjust keywords (`store/ASO.md` §7).
- [ ] Day 14: first screenshot experiment (Play listing experiment / Apple PPO).
- [ ] Day 30: retention review (D1/D7/D30) and decide on push campaigns.
