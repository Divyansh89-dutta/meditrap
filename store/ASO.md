# Meditrap — App Store Optimisation plan

> Ranking #1 is never guaranteed and nobody can promise it. This plan maximises the things you control: keyword relevance, conversion (icon, screenshots, copy), ratings, performance and retention.
> **Limits of this research:** I could not access paid keyword-volume tools (Apple Search Ads Advertising keyword popularity, AppTweak, Sensor Tower, Play Console search terms). Keywords below come from competitor listings and how Indian pharmacists describe the job. Treat them as a **starting hypothesis** and validate with the measurement plan in §7 within the first 4 weeks.

## 1. Positioning
Meditrap is a **B2B** tool: licensed pharmacies ↔ stockists/distributors, plus purchasers and staff. It is **not** a consumer medicine-delivery app, and the listing must never read like one (policy risk and wrong audience). One-line positioning: *"One list. Every stockist."*

## 2. Competitive set (from public listings)
| App | Angle | What to learn |
|---|---|---|
| Pharmarack (Retailer) | Largest B2B network: easy ordering, AI search, scheme pricing | They own "pharma B2B"; compete on **simplicity and urgent requests**, not catalogue size |
| Retailio | Retailer ordering + credit | Credit is their wedge; we have none, so don't use "credit" |
| ValueMedi | Search engine across stockists/pharmacies | "Search medicines across stockists" resonates |
| Anil Pharma | Retailers ordering from mapped distributors | Distributor-mapped ordering is the norm |
| Meddelivery (Jaipur) | Retailer-stockist network, delivery | Local networks win by relationships |

**Our differentiators (true today):** one demand list reaches every matching stockist at once; urgent requests fulfilled by purchasers; per-order chat; free for stockists; 90-day trial with no card.

## 3. Keyword research
Language: English and Hindi (Hinglish queries are common; the Hindi keyword fields include transliterated Devanagari terms).

| Keyword / phrase | Intent | Relevance | Competition (qualitative) | Where used |
|---|---|---|---|---|
| pharmacy / chemist | pharmacist looking for tools | High | High | Play title, iOS subtitle, desc |
| stockist | stockist/pharmacist | High | Medium (niche term in India) | iOS subtitle, Play desc |
| distributor / wholesaler | pharmacist sourcing | High | High | Keywords field, desc |
| pharma B2B | trade buyer | High | High (Pharmarack owns) | Keywords field, desc |
| medicine order app | pharmacist | High | High | Desc, short description |
| urgent medicine request | pharmacist with shortage | High | **Low** (our wedge) | Short desc, desc, screenshots |
| demand list | pharmacist | Medium | **Low** | Desc |
| medical store app | shop owner | High | Medium | Desc |
| medicine supplier | pharmacist | Medium | Medium | Keywords field |
| stockist connect | stockist | Medium | Low | Desc |
| purchaser | niche role | Medium | **Low** | Desc |
| drug licence | verification context | Low (not searched) | n/a | Trust copy only |
| फार्मेसी / केमिस्ट | Hindi chemist | High | Low | hi-IN title/keywords |
| दवा सप्लायर / होलसेल | Hindi sourcing | Medium | Low | hi-IN keywords |

**Placement rules**
- **Apple:** name + subtitle + keyword field are indexed; don't repeat a word across them (the subtitle already carries *pharmacy, stockist, orders*, so the keyword field omits them). Description is **not** indexed on Apple; write it for conversion.
- **Google Play:** title, short description and full description are all indexed. Use the main phrases 3–5 times naturally in the long description (already done), no stuffing.
- Don't use competitor names as keywords (policy violation and rejection risk).

## 4. Metadata
Final strings, character-checked: `store/aso/google-play.md`, `store/aso/apple-app-store.md`. Run `npm run store:check` after any edit. Both English (India) and Hindi are provided. Plan a **third pass in week 4** using Play Console search-term data and Apple Search Ads keyword popularity.

## 5. Screenshot plan (conversion is half of ranking)
Order matters: the first 2–3 are seen in search results. Use real UI, one idea per screenshot, caption in the top third, 4–6 words.

| # | Screen | Caption (EN) | Why |
|---|---|---|---|
| 1 | Welcome with role cards | One list. Every stockist. | States the value |
| 2 | Pharmacy home (trial banner, stats) | Your day at a glance | Shows polish, trial = no risk |
| 3 | Create demand + autocomplete | Add medicines in seconds | The core action |
| 4 | Demand detail, matched stockists | See who can supply | The payoff |
| 5 | Urgent request + chat | Need it today? Post it urgent | Our wedge |
| 6 | Stockist inbox | Stockists: accept with a swipe | Second audience |
| 7 | Plans (90-day trial) | Simple, honest pricing | Removes doubt |
| 8 | Dark mode | Easy on the eyes, day or night | Delight |

Capture on a clean seeded account (`npm run dev:mem -w apps/api` gives realistic data, but replace placeholder names with believable pharmacy names). Sizes: Apple **1320×2868** (6.9"); Play phone **1080×1920 min** (9:16). Localise captions for hi-IN (see Play file).
**Note:** `usePreventScreenCapture` is only on the admin review screen; no screen you screenshot is blocked.

## 6. Icon and feature-graphic brief
**Icon** (current: generated placeholder, `apps/mobile/assets/icon.png`)
- Concept: rounded medical cross + a cyan "supply node" dot (the network). Teal→navy gradient.
- Palette: teal `#0D9488`, navy `#1E3A5F`, cyan `#06B6D4`, white.
- Rules: no text, no store badges, one focal shape, must read at 48 px and in monochrome (Android themed icons use `adaptive-icon-monochrome.png`). A designer should refine proportions; keep the cross + dot idea.
- Deliverables: 1024×1024 opaque (iOS), 512×512 (Play), adaptive foreground/background/monochrome (Android).

**Feature graphic (Play, 1024×500)**
- Left 55%: headline *"One list. Every stockist."* in the app's Inter Bold, white on the teal→navy gradient; subhead *"Order from distributors. Post urgent requests."*
- Right 45%: phone mock showing the demand-detail screen, slightly tilted, soft teal glow.
- Safe zone: keep text inside the central 924×400; Play crops edges on some surfaces. No price, no "free", no ratings, no "#1".

## 7. Ratings, performance and retention (the levers that move rank)
- **Ratings prompt** (implemented): `apps/mobile/src/utils/reviewPrompt.ts` asks for a store review only after **3 positive moments** (completed urgent request, completed order, successful demand) and at most once per **90 days**, using the OS's native `expo-store-review` sheet. Never ask after errors, on launch, or on the payment screen. Reply to reviews within 48 h (Play Console / ASC).
- **Performance** (store ranking signals): keep cold start <3 s on a mid-range Android; Android vitals target <0.47% crash rate and <0.47% ANR rate ("bad behaviour" thresholds). Add crash reporting (Sentry) before launch — listed in the release checklist.
- **Retention loops to build next:** push notifications for new demands/urgent requests (the app already registers tokens; the server doesn't send yet), a weekly "stock you ordered" nudge, announcement pushes.
- **Measure from day 1:** Play Console *Store listing experiments* (icon, short description, screenshots); Apple *Product Page Optimization*; track impressions → page views → installs → registrations → first demand.

**Measurement plan**
| When | Do |
|---|---|
| Launch week | Verify indexing: search each target phrase in both stores |
| Week 2 | Read Play "Search terms" + ASC "Search term" report; add the top 5 unexpected terms |
| Week 4 | Run a screenshot-order experiment (urgent request first vs welcome first) |
| Monthly | Re-localise copy with real review language |

## 8. Compliance: in-app purchase — DECIDED: store billing (option A)

**Decision (made):** subscriptions are sold through **Apple In-App Purchase and Google Play Billing**, managed with **RevenueCat**; Razorpay stays for direct/invoiced customers and debug testing only. Implementation and setup: `docs/BILLING.md`.

**Why:** the plans unlock features inside the app, which both stores treat as a digital subscription.
- *Apple* guideline 3.1.1 requires In-App Purchase for that. Exemption 3.1.3(c) covers apps sold directly to organisations; Apple's own reviewers say individual buyers should use IAP, and our self-serve plans for single shop owners look like individual buyers.
- *Google Play* generally requires Play Billing for digital goods. India has had an alternative / user-choice billing programme since 2023 with conditions, but its current terms could not be confirmed from official pages. Razorpay-only was not safe to assume.
- Checked only through public search results, not the stores' current policy pages. Re-read both before submission.

**Consequences of the decision**
- **Auto-renewing subscriptions** (the store norm): renew until cancelled in the store. Terms, refund policy and listings are updated accordingly. Razorpay purchases (direct) remain prepaid and non-renewing.
- **Store fee:** 15% under the small-business programmes (Apple Small Business Program; Google's reduced rate on the first $1M/yr), otherwise up to 30%.
- **Prices:** set per store with the nearest price points to ₹300 / ₹600 / ₹1,200; the app shows the store's own price; copy never hard-codes it.
- **Refunds and cancellation of store purchases** are handled by Apple/Google (the app links to the store's subscription settings).
- **Listing/paywall rules:** Apple wants renewal terms, price, Restore purchases and Terms/Privacy links on the paywall and in the description (done). Do not mention Razorpay or external payment in the iOS app or listing.

### Other compliance points
- **Account deletion:** in-app flow exists (required by both stores). Cancelling a store subscription is separate: tell users in the deletion dialog to cancel in the store (open item below). Google Play also needs a public **web** deletion URL: https://medi-trap.com/delete-account.
- **Pharmacy-related policy:** state "B2B, no consumer sales, no medical advice" in metadata (done). Don't enable any feature that sells prescription drugs to the public.
- **Ads:** sponsored content is labelled "Sponsored"; no third-party ad SDKs.
- **Children:** 18+ audience; no child-directed features.
