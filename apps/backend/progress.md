---
title: AbotSari Backend Development Progress
aliases: [Backend Progress, API Capability Tracker]
tags: [abotsari/backend, abotsari/progress, abotsari/requirements, api, graphify]
status: active
last_audited: 2026-09-03
source_of_truth: knowledge/01-product/ABOTSARI_APP_SPECIFICATION.md
---

# AbotSari Backend Development Progress

> [!summary] Completion rate: **100% — 39 of 39 required functionality modules complete**
> **Authorized implementation scope:** 100% — Administrator Modules A-F and sanitized operational alert viewing are authorized and implemented as REST APIs.

## Progress snapshot

| Metric | Value |
| --- | ---: |
| Required functionality modules | 39 |
| Complete | 39 |
| Partial / needs attention | 0 |
| Not started | 0 |
| Blocked | 0 |
| Generated OpenAPI operations / paths / schemas | 146 / 134 / 90 |

Only modules backed by routes, validation, authorization, domain actions/services, Resources, persistence, meaningful Pest coverage, and generated OpenAPI evidence count as complete.

## Booking/COD redesign progress — 2026-08-24

Phase 0 of the booking-acceptance and COD-payment redesign is complete as documentation-only product approval. The target now requires owner acceptance and payment-gated activation for every booking type, a separate Walk-In booking QR, per-parcel COD funding, conversion/allocation rules, 30-minute payment handling, approved adjustment/refund/dispute rules, and acceptance-time receiving-account privacy. The accepted decision is recorded in `knowledge/06-decisions/ADR-0001-booking-acceptance-and-cod-payment-gating.md`.

Phase 1 persistence is complete. One forward migration adds disabled store capabilities, workflow-v1 booking fields, legacy-safe parcel funding snapshots, separate booking credentials, private receiver snapshots, obligations/immutable allocations, adjustments, outbound refund obligations, and disputes. Existing service-fee and Deferred-COD history is backfilled without rewriting attempts; unknown legacy COD splits remain `legacy_unspecified`.

Phase 2 internal authoritative pricing is complete. `CodPricingService` validates per-parcel non-COD/cash/digital/mixed shapes, provider and store capabilities, exact centavo splits, the booking-wide digital maximum, and enabled 0-5% rates. It calculates half-up conversion fees from digital COD principal only without floating point.

Phase 3 is complete. Store Owners can atomically configure the five COD controls with account/cash dependencies and sanitized audits. Discovery returns safe `cod_options`; quote and creation use `service_fee_payment_method` and the same payment breakdown; creation persists funding snapshots and workflow revision 2 while historical rows remain untouched. Booking/parcel Resources expose monetary snapshots, and receiver instructions are limited to the booking shopper or assigned owner with masked identifiers only.

Phase 3 executable evidence: pricing suite **29 passing**; API feature suite **87 passing**; complete SQLite Pest suite **162 discovered, 156 passed, 6 expected MySQL-only skips, 1,373 assertions**; OpenAPI export assertion **1 passing / 161 assertions**; Pint passed; `contracts/openapi.json` regenerated (**71 schemas**).

Phase 4 is complete. Workflow-v2 bookings use payment-gated activation, exact acceptance-time obligations, immutable allocations, real deadlines/correction handling, Walk-In booking credentials, and pre-activation refund liabilities.

Phase 5 is complete. Existing payment attempts now support explicit partial, under-, exact-, and overpayment plans without a new attempt status. Confirmation records immutable allocations and variance consequences; confirmed digital references are protected per receiving store/provider; owners can settle outbound refund obligations; participants can propose/approve actual-COD deltas and open transition-scoped disputes with private evidence; administrators record bounded resolutions.

Phase 6 is complete. Deferred-COD reimbursement snapshots immutable conversion terms and enabled digital receivers at acceptance, locks the first full reimbursement method, prices digital principal plus conversion fee on the server, confirms cash/digital paths through parcel-scoped immutable allocations, and blocks claim until exact satisfaction. Conservative legacy records remain cash-capable without live-setting synthesis.

Phase 7 runtime and migration work is implemented and verified for development. Each COD parcel now has a server-derived courier-settlement lifecycle with append-only evidence; refusal/reversal/recovery produces deterministic parcel-scoped consequences; Deferred paid-by-store moves before receipt; and one eligibility component gates receipt, scan output, and atomic claim completion. The contract exposes participant detail/evidence routes, allowed actions, settlement links, and structured release eligibility without private paths or client-owned totals. **Phases 1-8 are complete for development under the requesting user's explicit 2026-08-29 TiDB Phase 2 acceptance waiver.**

Phase 8 local consolidation verification was added on 2026-08-25. All three booking types now have one focused HTTP journey through acceptance, payment, activation, receipt, claim verification, release, and terminal completion; a separate proof-upload case asserts that submission alone creates no confirmation, allocation, activation, delivery clock, or receipt eligibility; and the MySQL/TiDB suite adds a same-verification/same-parcel claim race with distinct idempotency keys. TiDB Phase 2 added guarded preflight/migrations, schema and query-plan inspection, failure drills, controlled retries, staged media, and three passing 18-scenario concurrency runs. The complete TiDB suite was interrupted after about 42 minutes by the requesting user; the user accepted that verification gap, which remains a possible cause of future defects and a mandatory production follow-up.

The 2026-08-30 upload-idempotency review now checks completed records before provider staging in all 14 idempotent private-upload actions while retaining `RunIdempotently::model()` as the locked authoritative second check. Regression coverage proves a completed replay makes no second provider `store()` call, a new operation stages once outside retried transactions, and a completion racing after preflight compensates its unused staged object. The mapped store, Administrator, parcel, credit, Phase 4-7 payment/evidence, Phase 8, upload-retry, and OpenAPI set passes **104 tests / 1,508 assertions**; the complete SQLite suite passes **284 discovered / 266 passed / 18 expected MySQL-only skips / 2,335 assertions**; and Pint passes. The OpenAPI export test passes **1 test / 313 assertions** at **146 operations / 134 paths / 90 testing-environment schemas**. The regenerated checked-in contract retains its pre-change **146 operations / 134 paths / 91 schemas** totals and changes only the missing Store Owner document `404` plus the Administrator document stream's binary media type/format.

Provider Integration Phase 4 is `complete_for_development; production_gate_pending` for the image-only product scope. Historical 2026-09-02 staging evidence records authenticated image smoke, exact-count two-file migration/cutover/rollback with retained originals, and zero remaining objects in the disposable prefix. Live verification is now an explicitly attested Artisan operational command with a guarded PowerShell wrapper; all Pest coverage is fake-driven. The opt-in adapter retains backend-only streams, local rollback sources, staged-upload compensation, deduplicated cleanup, and ledger-backed plan/stage/cutover/rollback. Store-document uploads accept JPG/JPEG, PNG, and WebP up to 5 MiB; PDF/raw upload is deferred. Remaining production gates are dashboard/public-preset posture, quota/billing, least-privilege credentials, retention/backup, hosting secrets, canary monitoring, and explicit approval.

Provider Integration Phase 5 is `completed_for_development 2026-09-03; production_gate_pending`. The FCM HTTP v1 adapter now uses a messaging-only ADC token boundary with bounded token/request timeouts and in-process token caching; sends validated event copy or an event-aware safe fallback with only string `notification_id` and `type` routing data; classifies invalid devices separately from payload, auth, permission, throttle, server, network, and malformed failures; and emits only sanitized structured evidence. The durable outbox owns bounded jittered retries and `Retry-After`, respects delivery schedules and deduplication, defers without consuming attempts at the shared 100-request/minute limit, records null-driver suppression, and rechecks device ownership immediately before send. Known physical tokens transfer atomically between accounts with old-session revocation and detached delivery history. Focused coverage passes **102 tests / 555 assertions**; the complete SQLite suite passes **374 discovered / 356 passed / 18 expected MySQL-only skips / 2,885 assertions**; OpenAPI regression passes **1 test / 375 assertions** with no generated contract diff; Pint, PHP syntax, configuration cache/clear, strict Composer validation, clean Composer audit, and `git diff --check` pass. No live ADC token mint or device delivery is claimed; those remain Phase 7A and 7B gates.

Push activation 2026-10-13: FCM is switched on for development (`PUSH_DRIVER=fcm`, ADC via `GOOGLE_APPLICATION_CREDENTIALS`; `fcm:auth-check` passes). The routing data now also carries an optional string `booking_id` (an opaque id; the tapped screen re-fetches through policy) plus an `android` block (`priority HIGH`, `channel_id default`). Logout revokes the session device and logout-all revokes every device. The outbox dispatches every 10 seconds; `notifications:send-reminders` (every minute) sends keyed, once-only deadline, pickup, rating, credit and capacity reminders. `GET /notifications?unread=1` and `GET /notifications/unread-count` back the mobile Notification Center. Live device receipt remains the Phase 7B gate.

> [!important] Administrator authorization decision
> Administrator Modules A-F and sanitized operational alert viewing are authorized. Delivery is REST-only under `/api/v1/admin`, all administrators have equal permissions, authentication requires email-OTP MFA, and protected operations require an active verified Administrator with an `AdministratorProfile` and an `admin` Sanctum token ability. No administrator UI, RBAC package, or fixed/seeded credentials are included.

## Shared platform — all authenticated actors

| Requirement | Status and executable evidence | Remaining attention |
| --- | --- | --- |
| `REQ-SHARED-AUTH` Authentication and sessions | Complete — actor-specific registration, generic login exclusion for administrators, password recovery, verified-email controls, administrator OTP challenges, and token revocation are covered by feature tests. | Mobile OTP remains outside this backend scope. |
| `REQ-SHARED-ACCOUNT` Account/profile management | Complete — canonical profile/deactivation APIs, obligation guards, append-only status history, and administrator oversight exist. | Removed aliases require client migration. |
| `REQ-SHARED-DEVICES` Device/push-token management | Complete — canonical registration/deletion enforce ownership and revocation; known physical tokens transfer atomically with old-session revocation, detached delivery history, restoration, and pre-send ownership rechecks; successful administrator deactivation revokes devices and tokens. | Run the focused transfer concurrency gate in a disposable MySQL/TiDB environment before production. |
| `REQ-SHARED-NOTIFICATIONS` Notification inbox/read state | Complete — recipient-scoped inbox/read APIs and atomic notification/outbox writes exist; fake-verified FCM is best effort with minimal safe payloads, bounded retries/throughput, precise invalid-device handling, sanitized alerts, and truthful null-driver suppression; administrators do not gain access to ordinary users' inboxes. | Phase 7A staging ADC/IAM and Phase 7B live-device receipt remain pending. |
| `REQ-SHARED-PRIVATE-FILES` Private file upload/retrieval | Complete — purpose-specific authorized streams cover store evidence, parcel receipts, and payment proofs without exposing paths. | None. |
| `REQ-SHARED-AUDIT` Audit logging | Complete — sanitized append-only events cover account, application, listing, credit, payment, booking, custody, and administrator decisions. | Retention policy remains an operational decision. |
| `REQ-SHARED-API` API consistency and operations | Complete — `/api/v1`, Form Requests, Resources, pagination caps with filter-preserving links, idempotency, public status-only throttled readiness with internal cleanup verification, lease-conditional outbox recovery/finalization, heartbeats, and OpenAPI export exist. | Run the complete uninterrupted TiDB suite and MySQL 8.4 comparator before production; deploy monitoring/backup procedures. |

## Online Shopper

| Requirement | Status and executable evidence | Remaining attention |
| --- | --- | --- |
| `REQ-SHOPPER-ACCOUNT` Account management | Complete — shopper registration, verification, recovery, sessions, profile, devices, and obligation-safe deactivation. | None. |
| `REQ-SHOPPER-DISCOVERY` Store discovery | Complete — verified/listed store discovery, detail, availability, rating aggregate, and bounded location filters. | Monitor query performance with production-sized data. |
| `REQ-SHOPPER-BOOKING` Booking management | Complete — all three booking types support 1–5 immutable parcels, authoritative tiered pricing, advisory quotes, all-or-nothing capacity/credit reservation, decisions, expiration, cancellation, timeline, audit, notification, and idempotency. | MySQL concurrency tests are CI-only. |
| `REQ-SHOPPER-PARCEL` Parcel/custody tracking | Complete — position-stable booking parcels independently own schedules, reservations, receipt evidence, expiry, Deferred COD, QR claims, and credit attribution. | Courier integrations remain out of scope. |
| `REQ-SHOPPER-PAYMENTS` Manual payment settlement | Complete — allocation-aware cash/digital submission, immutable confirmation, variance consequences, refunds, actual-COD adjustment approval, participant disputes/evidence, and release guards. | No wallet or payout credentials are accepted. |
| `REQ-SHOPPER-DEFERRED-COD` Deferred COD | Complete — independent per-parcel request, booking-wide cap, acceptance-time terms/receivers, server-priced cash/digital reimbursement, immutable allocations, courier-payment deadline start, cancellation after recovered refusal, default/late recovery, and parcel-only release blocking. | Development gate closed by waiver; complete TiDB/MySQL verification remains a production follow-up. |
| `REQ-SHOPPER-CLAIM-QR` Claim credentials | Complete — parcel-scoped opaque hashed, expiring, rate-limited, single-use credentials with atomic release and mixed claimed/expired completion. | MySQL concurrency tests are CI-only. |
| `REQ-SHOPPER-NOTIFICATIONS` Workflow notifications | Complete — booking, payment, parcel, claim, Deferred COD, and decision events enqueue notifications after commit. | None. |
| `REQ-SHOPPER-HISTORY` Transaction history | Complete — shopper-owned terminal transactions expose stable payment/custody summaries with filters and pagination. | None. |
| `REQ-SHOPPER-RATINGS` Ratings/reviews | Complete — completed-booking ownership, one-per-booking, bounded content, seven-day edits, audit, and aggregate updates. | Administrator oversight remains read-only by decision. |

## Sari-Sari Store Owner

| Requirement | Status and executable evidence | Remaining attention |
| --- | --- | --- |
| `REQ-OWNER-ACCOUNT` Account management | Complete — shared canonical authentication, profile, device, and safe-deactivation workflows support owners. | None. |
| `REQ-OWNER-APPLICATION` Store applications/documents | Complete — draft, private evidence, submit/withdraw, `changes_requested`, document replacement, resubmission, histories, audit, and cleanup. | None. |
| `REQ-OWNER-STORE-SETTINGS` Store settings | Complete — owner-scoped profile, seven-day schedule, constrained base/small/medium parcel fees, capacity, encrypted payment methods, Deferred COD controls, and availability. | None. |
| `REQ-OWNER-BOOKING-DASHBOARD` Dashboard/decisions | Complete — scoped queues/detail, idempotent decisions, deadlines, counts, credits, and capacity checks. | None. |
| `REQ-OWNER-PAYMENT-CONFIRMATION` External payment review | Complete — scoped review/detail/private proof, partial/variance allocation review, duplicate-reference protection, locked confirm/reject actions, and idempotent refund settlement. | MySQL concurrency tests are CI-only. |
| `REQ-OWNER-PARCEL-CUSTODY` Parcel receipt/custody | Complete — expected/held lists, immutable parcel-scoped courier settlement/evidence, refusal/reversal/recovery consequences, shared receipt eligibility, independent atomic receipt, exact-once parcel-attributed credit debit, replaceable private receipt photo, audit, and notification. | Development gate closed by waiver; complete TiDB/MySQL verification remains a production follow-up. |
| `REQ-OWNER-QR-RELEASE` Claim verification/release | Complete — scan validity remains distinct from structured release eligibility; completion rechecks settlement, disputes, refunds, all non-voided obligations, Deferred allocation satisfaction, and then releases atomically. | Development gate closed by waiver; complete TiDB/MySQL verification remains a production follow-up. |
| `REQ-OWNER-DEFERRED-COD` Deferred COD controls | Complete — SO-28–SO-32 list/detail, courier-payment-started deadline, method-locked allocation-backed reimbursement, cancellation after recovery, overdue default with reason, exact-once decisions, notifications, and late recovery. | Development gate closed by waiver; complete TiDB/MySQL verification remains a production follow-up. |
| `REQ-OWNER-ACCESS-CREDITS` Parcel credits | Complete — reservation-aware balance, active plans, purchase submission/history/proof, immutable ledger, and administrator exact-once confirmation. | MySQL concurrency tests are CI-only. |
| `REQ-OWNER-EARNINGS` Earnings/history | Complete — scoped transaction history and confirmed-payment completed-booking PHP earnings. | None. |
| `REQ-OWNER-RATINGS` Ratings | Complete — persisted aggregate and owner-scoped paginated reviews. | None. |
| `REQ-OWNER-NOTIFICATIONS` Operational alerts | Complete — owner workflows and administrator decisions publish relevant outbox notifications. | None. |

## Administrator — authorized REST API

| Requirement | Status and executable evidence | Remaining attention |
| --- | --- | --- |
| `REQ-ADMIN-AUTH` Authentication/access | Complete — AD-A01–A04 implement password-to-email-OTP challenge, expiry, five-attempt cap, replay prevention, scalar-safe rate-limit keys, eight-hour `admin` tokens, logout, current profile, and generic-auth bypass prevention. | Provision/reset only through interactive commands. |
| `REQ-ADMIN-STORE-REVIEW` Store review | Complete — AD-B01–B06 queue/detail/private document stream with missing-file 404 handling and locked idempotent approve/reject/request-changes decisions with mandatory-document checks, history, audit, and owner notifications. | Approval deliberately does not activate listings. |
| `REQ-ADMIN-LISTINGS` Listing/access management | Complete — AD-C01–C07 store oversight, reasoned listing transitions, and canonical credit-purchase review. | Existing obligations survive listing deactivation. |
| `REQ-ADMIN-PLANS` Credit plans | Complete — AD-D01–D05 list/create/update/activate/deactivate with immutable codes, transactions, idempotent activation state, deleted-plan activation rejection, and preserved purchase snapshots. | None. |
| `REQ-ADMIN-ACCOUNTS` Account oversight | Complete — AD-E01–E04 minimized lists/detail, append-only status history, obligation/self/last-admin protections, transactionally atomic token/device revocation, and non-restoring reactivation. | None. |
| `REQ-ADMIN-NOTIFICATIONS` Platform alerts | Complete — sanitized failed-job, dead-letter, stale-outbox, scheduler, and queue alerts with normalized ISO 8601 timestamps; no access to user inboxes. | Connect alert polling to deployment monitoring. |
| `REQ-ADMIN-RATINGS` Rating oversight | Complete — paginated, filterable read-only platform rating view; no moderation mutation exists. | None. |
| `REQ-ADMIN-TRANSACTIONS` Booking/transaction oversight | Complete — minimized paginated booking and payment-reference views with allowlisted filters and non-disclosing reference hints. | None. |
| `REQ-ADMIN-AUDIT` Audit/system activity | Complete — paginated audit and sanitized system-activity endpoints, including null-safe subject types. | Define production retention/export policy. |
| `REQ-ADMIN-ANALYTICS` Analytics | Complete — overview plus SQL-backed booking/store aggregations with portable day grouping, nullable unrated averages, defaulted null date inputs, and date ranges capped at 366 days. | None. |

## Executable API map — snapshot verified 2026-08-24

The regenerated contract contains **146 operations across 134 paths**, **90 schemas**, and one Sanctum bearer scheme. Phase 7 adds shopper/owner settlement detail, owner payment/refusal/reversal/recovery, participant/administrator private evidence streams, nested settlement/link fields, and structured claim release eligibility. Funding source, calculated amounts, allocation source keys, wallet secrets, and private storage paths remain server-only. Public administrator login and OTP verification explicitly opt out of global bearer security; every other administrator operation inherits or declares Sanctum security.

The v1 booking contract accepts `parcels` only, exposes parcel collections and fee breakdowns, includes advisory store booking quotes, and uses parcel-specific custody, receipt, claim, and Deferred COD routes. Singular parcel fields and routes are absent.

The deprecated `POST /auth/register`, `GET /user`, `DELETE /me`, and `POST /me/devices` aliases are absent. See [[Canonical API Route Migration]]. Binary private-file responses continue to advertise `application/octet-stream`.

## Verification — 2026-08-25

- Pint passed with no remaining changes.
- Focused Phase 8 coverage passed: **4 tests / 154 assertions**; the mapped pricing and Phase 4-8 set passed **119 discovered, 101 passed, 18 expected MySQL-only skips / 739 assertions**.
- Full SQLite Pest suite passed: **247 tests discovered, 229 passed, 18 skipped, 2,211 assertions** using direct Pest with a 512 MB PHP memory limit.
- The **18 skipped tests** are explicitly MySQL-only concurrency specifications, including Phase 7 payment-versus-refusal and duplicate-recovery races, the same-parcel distinct-key claim race, and the earlier allocation, receipt, separate-parcel claim, and Deferred races.
- Legacy populated migration rollback/reapply, cent-safe fee defaults, quote/create parity, nested validation/authorization, independent parcel lifecycle, and mixed completion tests passed.
- OpenAPI export and its contract assertions passed with **1 test / 311 assertions** and exact counts of **146 operations / 134 paths / 90 schemas**; regeneration produced no contract diff.
- Administrator route audit found **35 operations**, all under `/api/v1/admin`.
- PHP syntax validation passed for all application, migration, route, and test PHP files.
- TiDB Phase 2 closed for development on 2026-08-29 by explicit requesting-user waiver after clean migrations, compatibility/failure drills, and three passing 18-scenario concurrency runs. The complete TiDB suite was interrupted after about 42 minutes and has no final result; the MySQL 8.4 PHP 8.3/8.4 comparator was not run here. Both remain production follow-ups and possible diagnostic causes for future defects.

## Highest-priority remaining gaps

1. **Backup and recovery:** define encrypted backup retention, off-host storage, restore procedures, and a measured restore drill. This remains explicitly deferred and is the highest data-integrity gap.
2. **Production database verification:** complete one uninterrupted full TiDB suite, run the MySQL 8.4 PHP 8.3/8.4 comparator, and make the comparator a required CI check. The interrupted 2026-08-29 run is an accepted development waiver, not production evidence.
3. **Operational alert delivery:** connect the sanitized alert/readiness endpoints and scheduler/queue heartbeats to production monitoring with ownership and escalation rules.
4. **Client compatibility cleanup:** regenerate client types and migrate every caller using the removed aliases; no compatibility handlers remain.

## Audit basis

Audited against the specification, migrations, routes, middleware, Form Requests, policies, domain actions/services, Resources, models, Pest tests, CI workflow, and regenerated OpenAPI contract. Behavior remains authoritative in Laravel code and Pest; database structure remains authoritative in migrations; the generated contract remains authoritative for clients.
