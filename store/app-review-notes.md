# Notes for App Review (Apple) and Google Play review

Paste the section for each store into the "App Review Information / Notes" (ASC) or "App access" (Play Console). Credentials must be real accounts on the **production** API.

## What the app is
Meditrap is a **business-to-business** workflow tool for licensed pharmacies and their suppliers (stockists/wholesalers), purchasers and staff. A pharmacy sends a list of medicines it needs ("demand"); the app matches each medicine to stockists that carry it and notifies them; they accept, dispatch and chat. Urgent requests are posted by pharmacies and accepted by purchasers.
**It does not sell or deliver medicines to consumers, does not give medical advice and does not process prescriptions.** Orders, prices and delivery are arranged between businesses.

## Demo accounts (all passwords identical, set when you run the seed script)
Create them with `npm run seed:review -w apps/api` (see script header). Then paste:

| Role | Email | Password | What to try |
|---|---|---|---|
| Pharmacy (medical owner) | review.pharmacy@meditrap.test | MediReview2026! | Home → New demand → add "Dolo 650" (suggestion appears) → Send. Demand detail shows matched stockists and chat. Urgent tab → New urgent request |
| Stockist | review.stockist@meditrap.test | MediReview2026! | Demand inbox → Accept / Dispatch (or swipe a card). Chat from a card |
| Purchaser | review.purchaser@meditrap.test | MediReview2026! | Urgent requests → Accept request → chat |
| Staff | review.staff@meditrap.test | MediReview2026! | Dashboard shows the workplace |

The pharmacy and purchaser accounts have an **active subscription** so every feature is reachable; the 90-day free trial is also active for newly created accounts. Reviewers cannot be asked to pay.
The **administrator** role is internal (approving accounts, managing the catalogue). It is not part of the public experience; admin credentials are available on request: contact luvoxpvtltd@gmail.com. Please do not mark the app incomplete for lacking public admin access.

## Subscription and payment
- New pharmacies and purchasers get a 90-day free trial with no payment details. After that they buy a prepaid plan (1/3/12 months).
- Subscriptions are purchased with **In-App Purchase on iOS** and **Google Play Billing on Android** (auto-renewing: 1, 3 or 12 months). The paywall shows the store price, renewal terms, Restore purchases and Terms/Privacy links.
- The demo pharmacy/purchaser accounts already have an active subscription. To exercise the purchase flow, sign in with a **new** pharmacy account whose trial has ended, or use the sandbox Apple ID / licence-tester account: Will be configured after App Store Connect / Play Console setup; use the demo accounts above for now.
- After a first purchase an admin verifies the business (demo accounts are pre-verified).

## Permissions (why each is requested)
| Permission | Why | When asked |
|---|---|---|
| Camera / Photos | Upload a photo of the drug licence, ID document or profile picture so Meditrap can verify the business | Only on the sign-up verification step, when the user taps "Take photo" / "Choose file" |
| Notifications | Alert about new demands, urgent requests and chat replies | After sign-in; optional |
No location, contacts, microphone or tracking permissions are requested.

## Other things reviewers ask
- **Account deletion:** Profile → Delete my account (asks for the password, then deletes). Web URL: https://medi-trap.com/delete-account.
- **Privacy policy / terms:** https://medi-trap.com/privacy-policy.html and https://medi-trap.com/terms-of-service.html.
- **User-generated content:** limited to private business chat and demand text between verified businesses; no public feed. Reporting/blocking: contact luvoxpvtltd@gmail.com; admins can suspend accounts.
- **Sponsored items:** stockist promotions are labelled "Sponsored"; no third-party ad networks.
- **Regulatory:** Meditrap is a communication/ordering tool between licensed entities and is not itself a pharmacy. Users must hold a valid drug licence.
- **Sign-up verification:** new pharmacies/stockists need admin approval of uploaded documents; the demo accounts above are pre-approved.
- **Contact for questions:** Divyansh Dutta Roy, luvoxpvtltd@gmail.com (available Mon–Sat, 10 AM – 7 PM IST).
