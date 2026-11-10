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

## 8. Compliance: in-app purchase (decision needed before release)
**What we sell:** a subscription that unlocks features *inside the app* (demands, urgent requests, chat). That is a **digital service**, not a physical good or real-world service. Razorpay is fine for physical goods and real-world services; it is **not** automatically fine for this.

### Apple (iOS)
- **Guideline 3.1.1:** apps that unlock features or functionality (including subscriptions) must use **In-App Purchase**.
- **Guideline 3.1.3(c) Enterprise Services** allows other payment methods only for apps **sold directly to organisations or groups** for their employees/students. Apple's own App Review replies say individuals/consumers should use IAP. Our plans are self-serve and priced for single shop owners (₹300/month), so this exemption will very likely **not** apply, and review outcomes here are inconsistent (public developer-forum threads show ongoing disputes).
- I could not find any India-specific exemption.

### Google Play (Android)
- Play's payments policy generally requires **Google Play Billing** for digital goods in apps.
- In India, Google opened **user-choice / alternative billing** in 2023 (a third-party option shown next to Play Billing, with a reduced service fee; conditions reported: registered business, PCI-DSS compliance, grievance process). Whether it applies to your account and the current terms must be checked in Play Console; search results about 2026 changes were not consistent. **Do not assume** Razorpay-only passes review.

### Options
| | A. Store billing in both apps (recommended) | B. Sales-led B2B accounts | C. Razorpay only |
|---|---|---|---|
| How | StoreKit + Play Billing via RevenueCat; keep Razorpay for web / direct invoices | Organisations buy via sales; app has **no** purchase UI or external pricing | Ship as built |
| Store risk | Lowest | Medium (3.1.3(c) must apply: sold to organisations) | **High on iOS; uncertain on Android** |
| Cost | Store fee (15% under the small-business programmes, up to 30%) | None | ~2% gateway fee |
| Work | RevenueCat integration + server entitlement sync (the API already has a `Payment`/subscription model to extend) | Remove in-app plans/pay screens on iOS | None |

**Recommendation:** A. Ship Android first with Play Billing, iOS with StoreKit, and keep Razorpay for web/direct customers (price is the same, so no "steering" copy is needed). Until then, do not submit to review with the current Razorpay-only purchase screen. Listing copy avoids naming any payment provider on iOS for this reason.

### Other compliance points
- **Account deletion:** in-app flow exists (required by both stores) — also needs a public **web** deletion-request URL for Google Play's Data safety form. Host a simple page at [[FILL: deletion URL]].
- **Pharmacy-related policy:** state "B2B, no consumer sales, no medical advice" in metadata (done). Don't enable any feature that sells prescription drugs to the public.
- **Ads:** sponsored content is labelled "Sponsored"; no personalised/third-party ad SDKs, so no ad-ID declarations beyond what Data safety asks.
- **Children:** 18+ audience; no child-directed features.
