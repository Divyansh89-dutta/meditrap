# API reference

> Generated from `apps/api/src/docs/catalog.ts` by `npm run docs:generate`. Do not edit by hand.
> Interactive docs: `/api/docs` (Swagger UI) · machine-readable: `/api/openapi.json` · Postman: `docs/meditrap-v2.postman_collection.json`.
> **Gate** = also requires an active trial or paid subscription (`403` with a `code` otherwise). Errors: `{ success:false, message, code?, errors? }`. Lists: `{ success, data, page, limit, total, pages }`.

86 operations.

## App

| Method | Path | Who | Gate | What |
|---|---|---|---|---|
| `GET` | `/api/app-config` | public | no | Minimum and latest app versions and store links (public) |

## Auth

| Method | Path | Who | Gate | What |
|---|---|---|---|---|
| `POST` | `/api/auth/signup` | public | no | Register a pharmacy (starts the 90-day trial) |
| `POST` | `/api/auth/purchaser-signup` | public | no | Register a purchaser (starts the 90-day trial) |
| `POST` | `/api/auth/staff-signup` | public | no | Register staff (needs workplace approval) |
| `POST` | `/api/auth/stockist-signup` | public | no | Register a stockist (needs admin approval) |
| `POST` | `/api/auth/login` | public | no | Sign in |
| `POST` | `/api/auth/refresh` | public | no | Rotate the refresh token |
| `POST` | `/api/auth/logout` | public | no | Revoke a refresh token (or all sessions) |
| `POST` | `/api/auth/forgot-password` | public | no | Email a password-reset link |
| `POST` | `/api/auth/reset-password` | public | no | Reset password with a token |
| `POST` | `/api/auth/reset-password/{token}` | public | no | Reset password (token in URL) |
| `GET` | `/api/auth/workplaces` | public | no | Search stockists / pharmacies (signup picker) |
| `GET` | `/api/auth/medical-owners` | public | no | Search pharmacies (signup picker) |
| `GET` | `/api/auth/me` | any signed-in | no | Current account + trial/subscription state |
| `PUT` | `/api/auth/profile` | medical_owner | no | Update pharmacy profile |

## User

| Method | Path | Who | Gate | What |
|---|---|---|---|---|
| `GET` | `/api/user/profile` | any signed-in | no | Own profile |
| `PUT` | `/api/user/profile` | any signed-in | no | Update own profile (role-specific fields only) |
| `POST` | `/api/user/push-token` | any signed-in | no | Register an Expo push token (moves it off any other account) |
| `DELETE` | `/api/user/push-token` | any signed-in | no | Unregister this device's push token (sign-out) |
| `DELETE` | `/api/user/account` | any signed-in | no | Delete my account and personal data |

## Payment

| Method | Path | Who | Gate | What |
|---|---|---|---|---|
| `GET` | `/api/payment/plans` | any signed-in | no | Subscription plans |
| `GET` | `/api/payment/history` | medical_owner, purchaser | no | My payments |
| `POST` | `/api/payment/create-order` | medical_owner, purchaser | no | Create a Razorpay order (amount is decided server-side) |
| `POST` | `/api/payment/verify` | medical_owner, purchaser | no | Verify a completed checkout |
| `POST` | `/api/payment/webhook` | public | no | Razorpay webhook (HMAC-signed, raw body) |
| `POST` | `/api/billing/sync` | medical_owner, purchaser | no | Verify a store purchase/restore with RevenueCat (server-to-server) and apply it |
| `POST` | `/api/billing/revenuecat/webhook` | public | no | RevenueCat webhook (Authorization header) |

## Demand

| Method | Path | Who | Gate | What |
|---|---|---|---|---|
| `POST` | `/api/demand` | medical_owner | yes | Create a demand and distribute it to stockists |
| `GET` | `/api/demand` | medical_owner, stockist, admin | yes | List demands (owner: own, admin: all, stockist: assigned slices) |
| `GET` | `/api/demand/{id}` | medical_owner, stockist, admin | yes | Demand detail |
| `PATCH` | `/api/demand/supplier/{supplierDemandId}/status` | stockist | yes | Stockist: accept / reject / dispatch / complete |
| `GET` | `/api/demand/{demandId}/messages` | medical_owner, stockist, admin | yes | Chat messages (owner must pass stockistId) |
| `POST` | `/api/demand/{demandId}/messages` | medical_owner, stockist | yes | Send a chat message |

## Urgent Request

| Method | Path | Who | Gate | What |
|---|---|---|---|---|
| `POST` | `/api/urgent-request` | medical_owner | yes | Create an urgent request |
| `GET` | `/api/urgent-request` | medical_owner, purchaser, admin | yes | List (owner: own, purchaser: open feed or ?scope=mine, admin: all) |
| `GET` | `/api/urgent-request/{id}` | medical_owner, purchaser, admin | yes | Urgent request detail |
| `PATCH` | `/api/urgent-request/{id}/accept` | purchaser | yes | Purchaser claims a pending request (first wins, else 409) |
| `PATCH` | `/api/urgent-request/{id}/complete` | medical_owner, purchaser, admin | yes | Mark completed |
| `PATCH` | `/api/urgent-request/{id}/cancel` | medical_owner, admin | yes | Cancel (requester or admin) |
| `GET` | `/api/urgent-request/{id}/messages` | medical_owner, purchaser, admin | yes | Chat messages |
| `POST` | `/api/urgent-request/{id}/messages` | medical_owner, purchaser | yes | Send a chat message (only while accepted) |

## Medicine

| Method | Path | Who | Gate | What |
|---|---|---|---|---|
| `GET` | `/api/medicine` | any signed-in | yes | Search medicines |
| `POST` | `/api/medicine` | admin | yes | Create a medicine |
| `PUT` | `/api/medicine/{id}` | admin | yes | Update a medicine |
| `DELETE` | `/api/medicine/{id}` | admin | yes | Deactivate a medicine (soft delete) |

## Company

| Method | Path | Who | Gate | What |
|---|---|---|---|---|
| `GET` | `/api/company` | any signed-in | yes | List companies |
| `POST` | `/api/company` | admin | yes | Create a company |
| `PUT` | `/api/company/{id}` | admin | yes | Update a company |
| `DELETE` | `/api/company/{id}` | admin | yes | Deactivate a company |

## Stockist

| Method | Path | Who | Gate | What |
|---|---|---|---|---|
| `GET` | `/api/stockist` | any signed-in | yes | List/search stockists (?medicine= finds who carries it) |
| `POST` | `/api/stockist` | admin | yes | Create a pre-approved stockist |
| `GET` | `/api/stockist/{id}` | any signed-in | yes | Stockist detail |
| `PUT` | `/api/stockist/{id}` | admin, stockist | yes | Update (admin: all fields; stockist: own contact/medicines) |
| `PATCH` | `/api/stockist/{id}/approve` | admin | yes | Approve |
| `PATCH` | `/api/stockist/{id}/decline` | admin | yes | Decline |
| `DELETE` | `/api/stockist/{id}` | admin | yes | Delete |

## Staff

| Method | Path | Who | Gate | What |
|---|---|---|---|---|
| `GET` | `/api/staff` | admin, stockist, medical_owner | yes | List staff (scoped to the caller's workplace) |
| `PATCH` | `/api/staff/{id}/approve` | admin, stockist, medical_owner | yes | Approve (admin or the staff member's workplace) |
| `PATCH` | `/api/staff/{id}/decline` | admin, stockist, medical_owner | yes | Decline (admin or the staff member's workplace) |
| `DELETE` | `/api/staff/{id}` | admin | yes | Delete |

## Purchaser

| Method | Path | Who | Gate | What |
|---|---|---|---|---|
| `GET` | `/api/purchaser` | admin, medical_owner | yes | List purchasers (admin: all, pharmacy: own) |
| `PATCH` | `/api/purchaser/{id}/approve` | admin | yes | Approve / activate after payment |
| `PATCH` | `/api/purchaser/{id}/decline` | admin | yes | Decline |
| `DELETE` | `/api/purchaser/{id}` | admin | yes | Delete |

## Purchasing Card

| Method | Path | Who | Gate | What |
|---|---|---|---|---|
| `POST` | `/api/purchasing-card/request` | medical_owner | yes | Request a purchasing card |
| `GET` | `/api/purchasing-card` | admin | yes | List card requests |
| `POST` | `/api/purchasing-card/{userId}/approve` | admin | yes | Approve a request |
| `POST` | `/api/purchasing-card/{userId}/revoke` | admin | yes | Revoke a card |

## Ads

| Method | Path | Who | Gate | What |
|---|---|---|---|---|
| `POST` | `/api/ads` | admin, stockist | yes | Create an ad (image or video) |
| `GET` | `/api/ads` | any signed-in | yes | List ads (active only, except admin) |
| `PATCH` | `/api/ads/{id}` | admin, stockist | yes | Update an ad (admin or owning stockist) |
| `DELETE` | `/api/ads/{id}` | admin, stockist | yes | Delete an ad |
| `POST` | `/api/ads/{id}/click` | any signed-in | yes | Count a click |
| `POST` | `/api/ads/{id}/impression` | any signed-in | yes | Count an impression |

## Announcements

| Method | Path | Who | Gate | What |
|---|---|---|---|---|
| `POST` | `/api/announcements` | admin | yes | Publish an announcement |
| `GET` | `/api/announcements` | any signed-in | yes | My announcements (by role) |
| `PATCH` | `/api/announcements/{id}/read` | any signed-in | yes | Mark as read |
| `DELETE` | `/api/announcements/{id}` | admin | yes | Delete |

## Admin

| Method | Path | Who | Gate | What |
|---|---|---|---|---|
| `GET` | `/api/admin/dashboard` | admin | yes | Headline counts and revenue |
| `GET` | `/api/admin/users` | admin | yes | List pharmacies/admins |
| `GET` | `/api/admin/pending-verifications` | admin | yes | Paid accounts awaiting activation |
| `PATCH` | `/api/admin/users/{id}/approve` | admin | yes | Approve / activate |
| `PATCH` | `/api/admin/users/{id}/decline` | admin | yes | Decline |
| `GET` | `/api/admin/documents/{model}/{id}` | admin | yes | Signed links to private identity documents (audited) |
| `GET` | `/api/admin/event-log` | admin | yes | Account event log |
| `GET` | `/api/admin/cumulative-report` | admin | yes | Monthly signups / demands / revenue |
