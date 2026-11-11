# Data safety / App privacy answers

Answers reflect what the app and API do **today**. Re-check every row if you add analytics, crash reporting (e.g. Sentry), ad SDKs or new data fields. Both stores hold you responsible for accuracy.

## Google Play — Data safety form

**Global answers**
| Question | Answer |
|---|---|
| Does the app collect or share user data? | Collects: **Yes**. Shares with third parties: **No** (see note 1) |
| Is all data encrypted in transit? | **Yes** (HTTPS only; HTTP is refused) |
| Can users request data deletion? | **Yes**: in-app (Profile → Delete my account) **and** a web URL (https://medi-trap.com/delete-account) |
| Follows Families policy? | No (18+ audience) |

**Data types**
| Play category → type | Collected | Shared | Optional? | Purposes |
|---|---|---|---|---|
| Personal info → Name | Yes | No | Required | App functionality, Account management |
| Personal info → Email address | Yes | No | Required | App functionality, Account management, Fraud prevention/security |
| Personal info → Phone number | Yes | No | Required | App functionality, Account management |
| Personal info → Address | Yes | No | Required | App functionality |
| Personal info → User IDs | Yes (internal account id) | No | Required | App functionality, Account management |
| Personal info → Other info (drug licence number) | Yes | No | Required (pharmacies, stockists) | Account management, Fraud prevention/security/compliance |
| Financial info → Purchase history | Yes (plan, amount, Razorpay references) | No | Required to subscribe | App functionality, Account management |
| Financial info → Payment info | **No** (card/UPI details are entered with Razorpay and never reach Meditrap) | — | — | — |
| Photos and videos → Photos | Yes (licence, ID, profile photo) | No | Required for verification | Account management, Fraud prevention/security/compliance |
| Photos and videos → Videos | Yes (admin-uploaded ad media only) | No | n/a for end users | App functionality |
| Messages → Other in-app messages | Yes (chat) | No | Optional (feature use) | App functionality |
| App activity → Other user-generated content | Yes (demands, urgent requests) | No | Required for core feature | App functionality |
| Device or other IDs | Yes (push-notification token; account id sent to RevenueCat as the purchase user id) | No | Push token optional; purchase id only when subscribing | App functionality |
| Location, Contacts, Calendar, Audio, Health & fitness, Web browsing, App info & performance | **No** | — | — | — |

**Notes**
1. *Sharing:* data processed by service providers on our behalf (RevenueCat, Apple/Google billing, Razorpay, Cloudinary, MongoDB Atlas, hosting, email, push delivery) is **not** "sharing" under Google's definition. Data other users see is the product's purpose (a stockist seeing a pharmacy's demand) and is user-initiated. If Play review disagrees, switch the affected rows to "Shared" with purpose "App functionality".
2. *Security practices:* encrypted in transit; data deletion request mechanism; committed to Play Families policy: no.
3. Access to documents is restricted to admins and logged (mention in the privacy policy, already done).

## Apple — App Privacy ("nutrition label")

Tracking: **No** (no advertising identifiers, no data broker sharing). All data below is **linked to the user's identity** and used for **App Functionality** (and "Other purposes: security and fraud prevention" where noted).

| Apple category → type | Collected | Notes |
|---|---|---|
| Contact Info → Name, Email Address, Phone Number, Physical Address | Yes | Account and business details |
| Identifiers → User ID | Yes | Internal account id |
| Identifiers → Device ID | Yes | Expo push token (declare conservatively) |
| User Content → Photos or Videos | Yes | Licence/ID/profile photos; admin-uploaded ad media |
| User Content → Other User Content | Yes | Demands, urgent requests, chat messages |
| Purchases → Purchase History | Yes | Plan, amount, payment references |
| Financial Info → Payment Info | **No** | Handled by the payment provider/IAP |
| Sensitive Info | **No** (government-ID *photos* are declared as Photos; we do not collect ID numbers) | If Apple asks, describe them as verification documents |
| Location, Contacts, Browsing/Search History, Usage Data, Diagnostics | **No while `EXPO_PUBLIC_MIXPANEL_TOKEN` and `*_SENTRY_DSN` are unset. If you set them: YES** | Mixpanel (when enabled) collects **App interactions** (events such as Login, Create Demand, medicine-search text) and a pseudonymous **User ID** (internal account id; no email/phone/name) → declare Usage Data / App activity + Search History and User IDs, purpose Analytics, linked to the user. Sentry (when enabled) collects **Crash logs / Diagnostics** and the account id, email and role → declare Diagnostics, and Email address |

## RevenueCat
RevenueCat also receives device/IP-level data as a processor. Read its current data-processing documentation and mirror anything it adds (e.g. IP address, device identifiers) in both forms before submitting.

## Before you submit
- [ ] Privacy policy URL is live and matches these answers.
- [ ] Web account-deletion URL is live (Play requires it in the form).
- [ ] If Sentry/analytics added: update **both** forms and the privacy policy table.
