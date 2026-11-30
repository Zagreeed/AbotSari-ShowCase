# AbotSari Backend Feature, Gap, and Logic-Conflict Analysis

## Purpose

This report compares `ABOTSARI_FEATURES_AND_ACTOR_ACTIONS.md` with the backend that currently exists in this repository. It identifies:

- features implemented by the current Laravel backend;
- requirements from the analyzed document that are missing, superseded, client-side, or intentionally out of scope;
- backend capabilities that the analyzed document does not describe; and
- logic or workflow differences between the analyzed document and executable backend behavior.

## Audit Snapshot

- Audit date: 2026-08-12
- Analyzed baseline: `apps/backend/ABOTSARI_FEATURES_AND_ACTOR_ACTIONS.md`
- Executable sources checked: routes, controllers, Form Requests, Resources, policies, actions/services, models, enums, configuration, migrations, and Pest tests
- Contract checked: `contracts/openapi.json`
- Product-resolution reference: `knowledge/01-product/ABOTSARI_APP_SPECIFICATION.md`
- API surface at this snapshot: 119 declared route operations; 119 OpenAPI operations across 107 paths and 69 schemas

## Authority and Interpretation

The analyzed document describes an initial requirements baseline. It explicitly says that several state, payment, capacity, administrator, and dispute decisions still require validation. This report therefore uses these classifications:

| Classification | Meaning |
| --- | --- |
| Implemented | A public route and supporting backend behavior exist, with meaningful Pest evidence. |
| Implemented and extended | The baseline feature exists and the backend adds resolved behavior or security controls. |
| Partial | Some backend behavior exists, but part of the documented capability is absent. |
| Superseded | The backend deliberately uses a different approved product model. |
| Client-side | The requirement belongs to the future mobile or administrator client rather than this REST API. |
| Intentionally absent | The analyzed document itself places the feature out of scope or leaves it undecided. |

Laravel code and Pest tests are authoritative for behavior. Migrations are authoritative for persistence, and the generated OpenAPI document is authoritative for the cross-client contract.

## Executive Summary

- Eleven of the twelve baseline modules have implemented backend coverage.
- The original **Subscription Management** module is not implemented as a time-based subscription. It is **superseded by non-expiring parcel credits**, purchase records, immutable ledger entries, and administrator-managed credit plans.
- The backend goes substantially beyond the baseline in authentication hardening, administrator MFA, account/device controls, store-application workflow, private files, idempotency, exact-once mutations, booking expiration, payment-proof handling, Deferred COD default/recovery, notification outbox processing, operational readiness, and administrator alerts.
- The most important direct logic conflict is the analyzed document's expiring subscription model versus the backend's non-expiring parcel-credit model.
- Several other differences are resolved implementations of matters the baseline marked as open: direct `pending -> active` booking acceptance, a ten-minute On-Demand response window, reservation expiry, a ten-minute QR credential, a two-minute verification completion window, a seven-day Deferred COD deadline, and seven-day rating edits.
- Interactive map rendering, QR scanning UI, response-timer presentation, and an administrator web interface are not backend features and are not present in this repository.

## Baseline Module Comparison

| # | Baseline module | Current backend | Status | Primary evidence |
| ---: | --- | --- | --- | --- |
| 1 | Account Management | Separate Shopper and Store Owner registration; login; logout; logout-all; password reset; email verification/resend; profile view/update; device registration/removal; obligation-safe self-deactivation; administrator account oversight | Implemented and extended | `routes/api.php`; `AuthController.php`; `AccountController.php`; `AuthenticatedUserTest.php`; `AuthHardeningTest.php`; `ApplicationFlowTest.php` |
| 2 | Store Management | Draft store applications; profile data; four private document types; upload/replace/delete; submit/withdraw/resubmit; status and review feedback; approved-store profile/settings; hours, payment methods, service fee, capacity, and Deferred COD controls; admin review and listing controls | Implemented and extended | `StoreApplicationController.php`; `StoreOwnerStoreController.php`; admin review/management controllers; `StoreApplicationTest.php`; `CommercialAccessAndStoreSettingsTest.php`; `AdministratorApiTest.php` |
| 3 | Map and Store Discovery | Authenticated store search/detail/availability/ratings; distance ordering; location radius; payment, booking-type, Deferred COD, and bookability filters; safe public fields; machine-readable unavailability reasons | Backend implemented; map UI is client-side | `StoreDiscoveryController.php`; `StoreDiscoveryService.php`; `StoreEligibilityService.php`; `StoreDiscoveryTest.php` |
| 4 | Booking Management | Walk-In, Pre-Scheduled, and On-Demand creation; snapshots; list/detail; owner queues; accept/decline; cancellation; timeline; capacity and credit reservations; expiration; notifications; audit; idempotency | Implemented and extended | booking controllers/actions/service; `BookingLifecycleTest.php`; `BookingOperationsTest.php`; `ApplicationFlowTest.php`; `StoreDiscoveryTest.php` |
| 5 | Parcel Management | Booking-owned parcel detail; owner parcel queue; mandatory private receipt photo; atomic receipt; photo replacement; QR issue/verify/complete; atomic claim/release; capacity and credit accounting | Implemented and extended | parcel/claim controllers and actions; `BookingLifecycleTest.php`; `PaymentsCustodyHistoryAndRatingsTest.php`; MySQL concurrency tests |
| 6 | Deferred COD Management | On-Demand COD eligibility; request; owner payment-to-courier recording; reimbursement reference; owner confirmation; seven-day due date; derived overdue state; default with reason; late recovery; claim blocking | Implemented and extended | `DeferredCodController.php`; Deferred COD actions; `DeferredCodCompletionTest.php`; `BookingOperationsTest.php` |
| 7 | Subscription Management | No time-based subscription, renewal, expiry, or grace-period lifecycle. Replaced by parcel-credit plans, manual purchase review, and an immutable non-expiring credit ledger | Superseded | `CreditController.php`; admin credit controllers/services; credit migrations; `CommercialAccessAndStoreSettingsTest.php`; `AdministratorApiTest.php` |
| 8 | Push Notification Management | Device-token management; recipient notification inbox; mark-one/read-all; FCM gateway; transactional notification/outbox writes; retries; invalid-token revocation; dead-letter recovery; admin operational alerts | Implemented and extended | `NotificationController.php`; notification/outbox actions and commands; `NotificationOutboxTest.php`; `OperationalOutboxHardeningTest.php` |
| 9 | Rating and Review Management | Shopper rating and optional review after completion; one per booking; 1–5 score; public/owner/admin views; aggregate values; owner edit within seven days; admin oversight is read-only | Implemented and extended | `RatingController.php`; `SaveRating.php`; `RatingPolicy.php`; `PaymentsCustodyHistoryAndRatingsTest.php`; `AdministratorApiTest.php` |
| 10 | Transaction History Management | Shopper terminal history/detail; Store Owner transaction history, confirmed earnings, Deferred COD exposure, and ratings; admin booking/transaction oversight with bounded filters | Implemented and extended | transaction/history controllers and Resources; `PaymentsCustodyHistoryAndRatingsTest.php`; `DeferredCodCompletionTest.php`; `AdministratorApiTest.php` |
| 11 | Log Management | Append-only audit records; booking event timeline; admin audit-log and sanitized system-activity views; actor/action/subject/result metadata; operational outbox and scheduler visibility | Implemented and extended | `AuditRecorder.php`; `AdminActivityRecorder.php`; `OversightController.php`; audit migration; admin and lifecycle tests |
| 12 | Analytics Management | Admin overview plus booking and store aggregations with date filters, booking-type/state breakdowns, store/application/activity/capacity/rating summaries, and bounded date ranges | Implemented and extended | `AnalyticsController.php`; `AdminAnalyticsRequest.php`; `AdministratorApiTest.php` |

## Current Backend Feature Inventory

### Shared and Account Capabilities

- Shopper and Store Owner registration with server-controlled roles.
- Sanctum bearer-token authentication.
- Login throttling and enumeration-resistant authentication/reset behavior.
- Current-session logout and logout-all.
- Forgot-password and reset-password flows.
- Email/contact verification and resend throttling.
- Current profile read/update through API Resources.
- Account self-deactivation guarded against active obligations.
- Device and FCM push-token registration/removal with ownership checks.
- Notification inbox, individual read, and read-all actions.
- Active-account and verified-email middleware gates.
- Private file storage and authorized streaming without exposing filesystem paths.

### Online Shopper Capabilities

- Nearby-store discovery with distance, radius, bookability, payment-method, booking-type, and Deferred COD filters.
- Store detail, operating hours, payment methods, capacity/credit availability, rating aggregate, and paginated visible reviews.
- Walk-In, Pre-Scheduled, and On-Demand booking creation.
- Server-side service-fee, store terms, and commercial-setting snapshots.
- Booking list/detail, cancellation, event timeline, and parcel detail.
- External GCash/Maya payment-reference and private-proof submission, status, rejection, resubmission, and history.
- Cash-due payment records for cash bookings.
- Deferred COD request, status, and reimbursement-reference submission.
- Claim QR retrieval and rate-limited regeneration.
- Terminal transaction history and detail.
- Rating/review creation and seven-day editing.

### Store Owner Capabilities

- Store-application draft creation and update.
- Private upload, replacement, deletion, and retrieval of application documents.
- Application submit, withdraw, changes-requested correction, and resubmission workflow.
- Approved store profile, settings, hours, accepted payment methods, service fee, capacity, and Deferred COD configuration.
- Store availability and parcel-credit access status.
- Dashboard summary and scoped pending/active/history booking lists.
- Idempotent booking acceptance and decline with eligibility recheck and reasons.
- Payment-reference queue/detail/private proof plus exact-once confirm or reject.
- Expected/held parcel queue, mandatory receipt photo, and authorized receipt-photo replacement/viewing.
- QR scan verification followed by a separate short-lived completion step that releases the parcel atomically.
- Deferred COD list/detail, mark-paid, confirm-reimbursement, mark-defaulted, and late-recovery behavior.
- Credit-plan browsing, credit-purchase submission/history/proof, and immutable ledger history.
- Transaction history, earnings summaries, and ratings/reviews received.

### Administrator Capabilities

- Password plus email-OTP MFA with a ten-minute, single-use challenge and capped attempts.
- Eight-hour administrator Sanctum tokens carrying the `admin` ability.
- Active, verified administrator-profile enforcement and generic-login bypass prevention.
- Store-application queue/detail/private document review.
- Approve, reject, or request selected document changes with history, audit, and owner notification.
- Store listing inspection, deactivation, and reactivation.
- Parcel-credit purchase confirmation/rejection with exact-once ledger credit creation.
- Credit-plan list/create/update/activate/deactivate while preserving historical purchase snapshots.
- Account list/detail/deactivate/reactivate with self-deactivation, last-active-admin, and obligation guards.
- Token/device revocation on account deactivation.
- Read-only platform booking, transaction, and rating oversight.
- Audit-log and sanitized system-activity views.
- Overview, booking, and store analytics.
- Sanitized failed-job, dead-letter, stale-outbox, scheduler, and queue alerts.

### Platform and Operational Capabilities

- Versioned `/api/v1` JSON API and generated OpenAPI contract.
- Form Request validation, API Resources, policies, pagination caps, and stable error envelopes.
- Idempotency keys with request-payload fingerprinting and replay protection.
- Database transactions, row locks, unique source keys, and exact-once behavior for critical money/custody mutations.
- Scheduled expiration of overdue booking requests and unreceived reservations.
- Reservation-aware capacity and parcel-credit calculations shared by discovery, booking creation, and acceptance.
- Notification outbox with retry, processing leases, stale recovery, dead-lettering, and manual retry command.
- Public liveness and sanitized readiness probes plus operational heartbeats.
- Private-file cleanup recovery through the outbox.
- MySQL-specific concurrency coverage for parcel receipt, payment confirmation, claim release, credit-purchase confirmation, and last-active-admin protection.

## Backend Features Not Described in the Analyzed Document

The following are genuine backend additions, not merely internal class names:

1. Email verification gates and resend controls.
2. Forgot-password and reset-password APIs.
3. Logout-all and systematic token revocation.
4. Device ownership, push-token lifecycle, and invalid-token revocation.
5. Obligation-safe self-deactivation and administrator account reactivation/deactivation.
6. Append-only account status history.
7. Administrator email-OTP MFA, challenge expiry, attempt caps, replay prevention, and eight-hour tokens.
8. Store-application draft, withdrawal, `changes_requested`, selected-document correction, and resubmission states.
9. Mandatory business-permit evidence in addition to the three document examples in the baseline.
10. Purpose-specific private streams for store documents, parcel receipts, payment proofs, and credit-purchase proofs.
11. File metadata stripping and failed-cleanup recovery.
12. Non-expiring parcel-credit plans, purchase review, available-credit reservations, and immutable ledger accounting.
13. Idempotency-key enforcement and protection against replaying a key with a different normalized payload.
14. Booking response deadlines and scheduled reservation expiration.
15. The explicit terminal `expired` booking state.
16. Immutable digital payment attempts with rejection, resubmission, confirmation, and scoped proof access.
17. Two-stage claim handling: safe QR verification first, atomic parcel release second.
18. Exact QR rules: opaque 256-bit value, hashed persistence, ten-minute credential life, five regenerations per rolling hour, and two-minute verification completion life.
19. Deferred COD seven-day deadline, derived overdue status, explicit defaulting, and late recovery.
20. Seven-day rating/review edit window.
21. Notification read state, after-commit outbox dispatch, retry leases, dead-lettering, and operator retry.
22. Public liveness/readiness endpoints and internal storage cleanup verification.
23. Scheduler/queue heartbeat recording and sanitized administrator operational alerts.
24. Generated OpenAPI export and contract verification.
25. Critical-mutation MySQL concurrency tests.

## Features in the Analyzed Document Not Implemented as Written

### 1. Time-Based Subscription Lifecycle — Superseded

The analyzed document requires Store Owners to subscribe, view an expiration date, renew, pass through grace/lapse states, and lose discovery visibility after expiry. The backend has no such time-based lifecycle. It uses non-expiring parcel credits whose available balance accounts for accepted reservations and is debited exactly once on parcel receipt.

This is an intentional product-model replacement, not an unfinished implementation. Reintroducing subscription expiry alongside parcel credits would create conflicting eligibility rules.

### 2. Administrator Web Interface — Client Not Present

The analyzed document describes a protected administrator web interface and authenticated administrative session. The repository implements the complete administrator capability set as REST endpoints with email-OTP MFA and Sanctum tokens. No administrator web UI exists.

### 3. Interactive Map, QR Scanner, and Response Timer — Client-Side

The backend returns store coordinates/distance, availability reasons, claim credentials, and booking deadlines. Rendering an interactive map, opening a camera QR scanner, and displaying a countdown timer belong to the later client application and are not implemented in `apps/backend`.

### 4. Rating Moderation Mutations — Intentionally Undecided/Absent

Administrators can view ratings, and ratings have an `is_visible` data boundary, but there is no public administrator API to edit, hide, moderate, or resolve a rating dispute. The analyzed document explicitly leaves those decisions open.

### 5. Generic Parcel Status Editing — Intentionally Narrowed

The analyzed document broadly says a Store Owner can update parcel status. The backend does not expose an unrestricted status-update endpoint. It permits only controlled domain transitions: receipt changes `pending -> received`, and successful claim completion changes `received -> claimed`. This narrower behavior protects custody integrity.

### 6. Administrator Ordinary Notification Inbox — Replaced by Alerts

The baseline mentions administrator system notifications but leaves their event catalog undefined. The backend does not grant administrators access to ordinary users' notification inboxes. It exposes a separate sanitized operational-alert feed and creates administrator-specific notifications for applicable administrative events.

### 7. Dispute, Damage, Missing-Parcel, and Liability Workflows — Not Implemented

No damaged-parcel, missing-parcel, force-majeure, negligence, or dispute-resolution workflow exists. The analyzed document marks these as requiring explicit policy decisions, and the current product specification keeps platform liability and debt enforcement outside the initial scope.

## Logic and Workflow Conflict Analysis

| Severity | Area | Analyzed document | Current backend | Assessment |
| --- | --- | --- | --- | --- |
| High | Commercial access | An active, expiring subscription is required; owners renew and admins manage lapse/grace states | Non-expiring parcel credits determine commercial eligibility; reservations reduce available credits and receipt consumes one credit | Direct conflict, intentionally superseded. Do not combine the two models without a new product decision and migration plan. |
| Medium | Walk-In payment timing | The shopper pays cash service fee/COD and then confirms the Walk-In booking | Shopper creation immediately makes the booking `active`; cash service fee is recorded as `cash_due`; parcel release remains blocked until payment is confirmed | Workflow divergence. Current behavior favors immediate capacity reservation while deferring payment confirmation. Client wording must not imply that `active` means paid. |
| Medium | Administrator client/auth | Protected administrator web interface with an administrative session | REST-only admin module using password + email OTP and a time-limited Sanctum token | Architecture divergence, not an authorization weakness. A future admin client must consume the REST contract rather than assume cookie/web-session routes. |
| Medium | Store document checklist | Names government ID, store photo, and barangay clearance | Requires those three plus a business permit before submission | Requirement expansion. The client must collect four required documents. |
| Low | Booking acceptance state | Lists `accepted/confirmed` and `active` as concepts; exact transition is left open | No persisted `accepted` status; owner acceptance changes `pending -> active` and records `accepted_at` | Resolved implementation difference. Do not build clients that wait for a separate `accepted -> active` transition. |
| Low | Booking expiry | Response timeout and timeout result are left open | Adds terminal `expired`; On-Demand response window is ten minutes; active reservations expire if the parcel is not received | Resolved extension. Clients should handle `expired` even though it is missing from the baseline state list. |
| Low | QR release flow | Describes scan, verification, and release without fixing whether they are one API step | Scan creates a safe verification; a separate completion call must occur within two minutes and performs the atomic release | Security-focused refinement, not a domain contradiction. |
| Low | Deferred COD delinquency | Repayment deadline and unpaid-balance handling are open | Payment-to-courier starts a seven-day deadline; owner may default overdue records with a reason; late reimbursement is allowed | Resolved extension. No automated collection is introduced. |
| Low | Rating changes | Baseline specifies submitting a post-transaction rating/review but no edit policy | Shopper may edit the rating for seven days | Additive policy. Clients must enforce or communicate the seven-day limit. |
| Low | Store visibility | Unavailable approved stores may remain visible with availability information; unapproved/inactive listings must be hidden | Approved, active listings with active owners are visible; full-capacity or contextually unsupported stores can be returned as `is_bookable: false`; unapproved/inactive listings are hidden | Aligned. The backend distinguishes listing visibility from contextual bookability. |

## Important State Machines in the Current Backend

These are the executable states clients should use instead of inferring states from prose.

### Booking

```text
pending -> active -> completed
        -> declined
        -> cancelled
        -> expired

walk_in creation -> active
active but unreceived reservation -> expired
```

There is no stored `accepted` booking state.

### Parcel

```text
pending -> received -> claimed
```

There is no general-purpose parcel-status mutation.

### Service-Fee Payment

```text
pending -> submitted -> confirmed
                    -> rejected -> submitted
cash_due -> confirmed
```

External wallet confirmation remains manual.

### Deferred COD

```text
pending -> paid_by_store -> reimbursed
                         -> defaulted -> reimbursed
```

An overdue value is derived from the seven-day reimbursement deadline; it is not a separate persisted enum state.

### Store Application

```text
draft -> pending_review -> approved
                        -> rejected
                        -> changes_requested -> pending_review
pending_review -> draft (withdrawal)
approved <-> inactive (through authorized listing/application controls)
```

Approval and listing activation are separate concepts.

## Intentionally Out-of-Scope Features Confirmed Absent

The backend correctly does not implement:

- courier accounts, courier dispatch, delivery redirection, or courier API integration;
- marketplace order imports from Shopee, Lazada, TikTok Shop, or similar services;
- an in-app GCash, Maya, card, or bank payment gateway;
- automatic wallet-payment verification;
- automatic subscription billing;
- in-app Shopper/Store Owner chat;
- automatic legal or technical collection of unpaid Deferred COD;
- geographic activity heat maps;
- large/bulky-parcel support beyond configured capacity; or
- platform liability adjudication for theft, negligence, disaster, or force majeure.

## Evidence Index

### API and Contract

- `apps/backend/routes/api.php`
- `apps/backend/bootstrap/app.php`
- `contracts/openapi.json`
- `apps/backend/tests/Feature/Console/ExportOpenApiContractTest.php`

### Core Behavior

- `apps/backend/app/Services/Booking/BookingCreationService.php`
- `apps/backend/app/Services/StoreDiscoveryService.php`
- `apps/backend/app/Services/StoreEligibilityService.php`
- `apps/backend/app/Actions/Booking/AcceptBooking.php`
- `apps/backend/app/Actions/Booking/CancelBooking.php`
- `apps/backend/app/Actions/Booking/ExpireBookings.php`
- `apps/backend/app/Actions/Parcel/ReceiveParcel.php`
- `apps/backend/app/Actions/Claim/VerifyClaimCredential.php`
- `apps/backend/app/Actions/Claim/CompleteClaimVerification.php`
- `apps/backend/app/Actions/Payment/*`
- `apps/backend/app/Actions/DeferredCod/*`
- `apps/backend/app/Actions/Notification/DispatchNotificationOutbox.php`

### Main Feature Tests

- `apps/backend/tests/Feature/Api/ApplicationFlowTest.php`
- `apps/backend/tests/Feature/Api/AuthHardeningTest.php`
- `apps/backend/tests/Feature/Api/StoreApplicationTest.php`
- `apps/backend/tests/Feature/Api/StoreDiscoveryTest.php`
- `apps/backend/tests/Feature/Api/BookingLifecycleTest.php`
- `apps/backend/tests/Feature/Api/BookingOperationsTest.php`
- `apps/backend/tests/Feature/Api/CommercialAccessAndStoreSettingsTest.php`
- `apps/backend/tests/Feature/Api/PaymentsCustodyHistoryAndRatingsTest.php`
- `apps/backend/tests/Feature/Api/DeferredCodCompletionTest.php`
- `apps/backend/tests/Feature/Api/AdministratorApiTest.php`
- `apps/backend/tests/Feature/NotificationOutboxTest.php`
- `apps/backend/tests/Feature/OperationalOutboxHardeningTest.php`
- `apps/backend/tests/Feature/Concurrency/MySqlCriticalMutationTest.php`

## Verification Result

The complete local Pest suite was run file-by-file to avoid the workstation's 128 MiB PHP memory ceiling:

- 20 test files completed successfully.
- 96 tests were discovered.
- 91 tests passed.
- 5 MySQL-only concurrency tests were skipped under the local SQLite test configuration.
- 958 assertions passed.
- The OpenAPI contract test passed.

An initial single-process `php artisan test --compact` attempt exhausted the PHP memory limit in the PHPDoc parser. Re-running every Feature and Unit test file in a fresh process completed successfully. The five skipped cases require the repository's MySQL concurrency environment before production release.

## Recommended Follow-Up Decisions

1. Treat parcel credits as the sole current commercial-access model and remove subscription/expiry language from client requirements, or formally approve a migration back to time-based subscriptions.
2. Update client copy so Walk-In `active` is not interpreted as service-fee payment confirmation.
3. Ensure the future Store Owner client collects all four required application documents.
4. Build clients against the actual booking states, including `expired`, and do not wait for a persisted `accepted` state.
5. Implement the administrator interface as a client of the existing OTP-protected REST API if an admin UI is still required.
6. Keep rating moderation and parcel-dispute workflows out of implementation until their policies, authorization, audit, and state transitions are explicitly approved.
