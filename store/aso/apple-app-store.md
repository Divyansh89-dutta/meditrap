# App Store listing — Meditrap

Fields marked `(≤N)` are length-checked by `npm run store:check` (counts characters).
Primary locale: **English (India)**. Add **Hindi** as a second localization.

> **Billing:** iOS uses In-App Purchase (auto-renewing subscriptions) via RevenueCat. Decision and setup: `store/ASO.md` §8 and `docs/BILLING.md`. Apple requires the subscription terms and Terms/Privacy links in the description (below) and in the app's paywall (already there).

## English (India)

- **Name (≤30):** `Meditrap`
- **Subtitle (≤30):** `Pharmacy & Stockist Orders`
- **Keywords (≤100):** `chemist,distributor,wholesale,retailer,medicine,B2B,pharma,demand,urgent,supplier,drug,healthcare`
- **Promotional text (≤170):** `Send one list and reach every stockist that carries your medicines. Start your 90-day free trial today. No card needed.`
- **Category:** Primary **Medical**, Secondary **Business**
- **Age rating:** answer the questionnaire honestly; no medical advice, no user-generated public content, no unrestricted web access. Expect 4+ (set 17+ only if you decide to treat pharma content as "Medical/Treatment Information" in the questionnaire; Apple decides).
- **Support URL:** https://medi-trap.com/support  ·  **Marketing URL:** https://medi-trap.com  ·  **Privacy Policy URL:** https://medi-trap.com/privacy-policy.html
- **Copyright:** © 2026 Luvox Pvt Ltd

**Description (≤4000)**

---
Meditrap connects licensed pharmacies and chemists with stockists and wholesale distributors. Order stock, find a supplier fast, and keep every conversation in one place.

FOR PHARMACIES
• Send one demand list. Meditrap matches each medicine to the stockists that carry it and notifies them together.
• See how every stockist responded: accepted, declined, dispatched or completed.
• Need something today? Post an urgent request and chat with the purchaser who accepts it.
• Track your free trial or subscription at a glance.

FOR STOCKISTS
• A clean inbox of demands for the medicines you carry.
• Accept, decline, dispatch and complete with a swipe.
• Keep your medicine list and business details up to date.
• Free for stockists.

FOR PURCHASERS AND STAFF
• Purchasers see open urgent requests and accept them with one tap.
• Staff join their stockist or pharmacy and work from the same workspace.

TRUST AND PRIVACY
• Every pharmacy, stockist and purchaser is reviewed by the Meditrap team.
• Identity documents are stored privately and seen only by authorised administrators.
• Data travels over HTTPS. Delete your account and personal data from inside the app at any time.
• Works in light and dark mode, with large-text and VoiceOver support.

PRICING
Pharmacies and purchasers start with a 90-day free trial. No card is needed. Afterwards, choose a 1-month, 3-month or 12-month auto-renewing subscription; the price is shown before you buy. Payment is charged to your Apple ID at confirmation. Subscriptions renew automatically unless cancelled at least 24 hours before the end of the current period. Manage or cancel in your Apple ID account settings. Stockists and staff use Meditrap free of charge.

Terms of Use: https://medi-trap.com/terms-of-service.html  ·  Privacy Policy: https://medi-trap.com/privacy-policy.html

IMPORTANT
Meditrap is a business-to-business tool for licensed pharmacies and their suppliers. It does not sell or deliver medicines to consumers, does not provide medical advice, and does not process prescriptions.
---

- **What's New (v1.0):** `First release. Send demand lists to stockists, post urgent requests, chat in the app, and manage orders. 90-day free trial for pharmacies.`

### Screenshots (App Store Connect, current requirements — re-check in ASC)
iPhone is the only family (`supportsTablet: false`, so no iPad screenshots). Provide the **6.9"** set (1320×2868); ASC scales it down for smaller iPhones. Use the same 8 shots/captions as `store/aso/google-play.md`.

## Hindi (India)

- **Name (≤30):** `Meditrap`
- **Subtitle (≤30):** `फार्मेसी और स्टॉकिस्ट ऑर्डर`
- **Keywords (≤100):** `केमिस्ट,डिस्ट्रीब्यूटर,होलसेल,रिटेलर,दवा,फार्मा,डिमांड,अर्जेंट,सप्लायर,हेल्थकेयर,चैट,मेडिकल,B2B`
- **Promotional text (≤170):** `एक लिस्ट भेजें और उन सभी स्टॉकिस्ट तक पहुँचें जिनके पास आपकी दवाएँ हैं। आज ही 90 दिन का मुफ़्त ट्रायल शुरू करें। कार्ड की ज़रूरत नहीं।`
- **What's New (v1.0):** `पहला रिलीज़। स्टॉकिस्ट को डिमांड लिस्ट भेजें, अर्जेंट रिक्वेस्ट डालें, ऐप में चैट करें और ऑर्डर संभालें। फार्मेसी के लिए 90 दिन का मुफ़्त ट्रायल।`

Hindi description: reuse the Google Play hi-IN full description, and for the pricing paragraph add the Apple wording: भुगतान पुष्टि होने पर आपके Apple ID से लिया जाता है; सब्सक्रिप्शन मौजूदा अवधि खत्म होने से कम से कम 24 घंटे पहले रद्द न करने पर अपने आप रिन्यू होती है; Apple ID खाते की सेटिंग में प्रबंधित या रद्द करें।

## Guideline checklist specific to this app
- **1.4 / Pharmacy:** state clearly that Meditrap is B2B and does not sell or deliver medicines to consumers (done above).
- **4.2 minimum functionality:** the app is a full marketplace workflow, not a website wrapper.
- **5.1.1(v) account deletion:** in-app deletion exists (Profile → Delete my account).
- **5.1.1 data minimisation:** identity documents are requested only for verification of businesses and purchasers.
- **2.1 demo account:** see `store/app-review-notes.md`. The reviewer cannot pay, so provide accounts with an active subscription.
- **3.1.1 payments:** In-App Purchase is used. Do not mention or link to external payment (Razorpay) anywhere in the iOS app or listing.
- **3.1.2 subscriptions:** paywall shows the store price, the renewal terms, Restore purchases, and Terms/Privacy links.
