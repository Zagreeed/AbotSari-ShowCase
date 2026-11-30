# AbotSari Current State of Booking and COD Payment Logic

> **2026-09-11 shopper delivery update:** Live Expo discovery and the five-step booking journey now connect to the existing acceptance/payment-gated API. Booking options, immutable submitted estimates (including later Deferred reimbursement estimates), unresolved-default Deferred restrictions, account-scoped operation lookup/atomic closure, private accepted-payment QR streaming, and bounded store-name search are implemented. Acceptance captures final prices separately from the submitted estimate. The implementation and verification record is [Shopper booking journey](../../knowledge/07-development/Shopper%20booking%20journey.md). Historical phase/gate notes below are not new production or TiDB verification claims.


## 1. Purpose and Scope

This document compares the approved target booking and COD behavior in `apps/backend/ABOTSARI_BOOKING_AND_COD_PAYMENT_FLOW.md` with the backend that exists as of **2026-08-23**.

It records:

1. Target-compatible logic that is already implemented.
2. Logic that is partially implemented or follows a different flow.
3. Logic that is missing from the current backend.
4. Current backend behavior that the manuscript flow does not describe.
5. The approved policy baseline, completed Phase 1 persistence foundation, and ordered roadmap for bringing the remaining behavior into alignment.

This is a current-state and planning document. Phases 1-6 are complete; Phase 7's settlement/receipt/release implementation is present and locally verified but remains open for the TiDB Cloud compatibility and concurrency gate that supersedes the former MySQL 8.4 gate; Phase 8 remains. The backend provides persistence foundations, authoritative pricing, public COD-funding APIs, payment-gated activation, allocation-aware manual settlement, refunds, actual-COD adjustments, transition-scoped disputes, allocation-backed Deferred reimbursement, and parcel-scoped courier settlement.

## 2. Sources and Authority

The comparison used the following evidence:

- Target flow: `apps/backend/ABOTSARI_BOOKING_AND_COD_PAYMENT_FLOW.md`
- Working product specification: `knowledge/01-product/ABOTSARI_APP_SPECIFICATION.md`
- Public routes: `apps/backend/routes/api.php`
- Generated contract: `contracts/openapi.json`
- Migrations, enums, models, Form Requests, Resources, services, actions, policies, and controllers under `apps/backend`
- Pest feature tests under `apps/backend/tests/Feature/Api`

For the description of the **current** system, executable Laravel code, migrations, Pest tests, and the generated OpenAPI contract are authoritative. The target flow and accepted ADR are authoritative for desired future booking/COD behavior. Phases 1-6 are complete; Phase 7 awaits only its required MySQL gate; Phase 8 remains.

## 3. Executive Assessment

### 3.1 Overall result

**Phases 1-6 are complete; Phase 7 is implemented and locally verified but formally open for TiDB Cloud compatibility/concurrency; Phase 8 remains.** Every workflow-v2 booking follows `pending -> payment_required -> active`. Acceptance reserves capacity/credit availability, freezes encrypted terms and receivers, creates exact obligations, and starts the 30-minute payment clock. Explicit allocation plans support partial, under-, exact-, and overpayment while confirmed immutable allocations remain authoritative. Deferred-COD reimbursement is server-priced, locked to one full method, and claim-gated by exact parcel-scoped allocations. COD receipt and release also require an eligible parcel courier settlement.

The backend already implements the three booking types and most of the non-prefunding lifecycle around them:

- Store discovery and eligibility checks
- Manual parcel and COD data entry
- Walk-In, Pre-Scheduled, and On-Demand bookings
- Store acceptance and decline for pending bookings
- Service-fee quoting and immutable service-fee snapshots
- Manual cash/GCash/Maya service-fee confirmation
- Parcel receipt with private photo proof
- Secure, time-limited, single-use parcel claim QR credentials
- Deferred COD eligibility, store-paid, reimbursement, default, and late-recovery states
- Claim blocking for unpaid service fees and unreimbursed Deferred COD
- Notifications, timelines, audit records, idempotency, capacity reservations, and parcel-credit accounting

The backend accepts, snapshots, renders, and exactly settles activation-stage cash/digital COD prefunding and Deferred-COD cash or digital reimbursement. Digital Deferred reimbursement includes the acceptance-time **COD Cash-Conversion Fee**; cash remains principal-only. Phase 7's parcel-scoped courier-settlement lifecycle and receipt/release gates are implemented and SQLite-verified; formal completion remains blocked on the required TiDB Cloud compatibility and concurrency gate.

### 3.1.1 Private-file provider boundary — offline verified 2026-08-31

Local private storage remains the default and rollback source. An opt-in Cloudinary adapter now stores authenticated `image` or `raw` objects under server-owned UUID public IDs, retains only allowlisted provider facts, and reads or destroys by immutable asset ID where available. Every download remains Laravel-authorized and streamed with the existing filename, MIME, disposition, and private/no-store cache behavior; provider locators and URLs remain hidden from API resources.

Uploads are capped at 5 MiB before and after image sanitation and share a named limiter of 10 per authenticated user and 30 per IP each minute. That cap applies to uploads, not authorized reads; downloads continue streaming through a temporary stream that spills to disk. Ambiguous committed uploads are reconciled through a random, non-persisted Cloudinary context token and fixed public ID without enabling overwrite or exposing the token.

Provider staging remains outside database transactions, with atomic per-item claims, ownership-guarded result persistence, immediate compensation, and deduplicated outbox cleanup for failure and replay races. Verification mismatches clear discarded target locators. Cutover isolates item failures and reports `cutover_failed` totals instead of aborting later verified items. Rollback atomically cancels queued retained-source deletion and refuses rollback after deletion becomes processing or processed; stale retained-source events revalidate the ledger and current file locator before storage deletion and otherwise become auditable `cancelled` events. Retention cleanup uses database counts and fixed-size chunks, distinguishes created/revived/already-queued/skipped work, and can revive only exhausted retryable dead letters under the existing closed-window/named-approver gate.

The SDK adapter and migration workflow have passed offline fake-driven, SQLite, and guarded Cloudinary staging verification. Historical 2026-09-02 staging evidence records authenticated image upload/streaming, owner isolation, replacement, cleanup, migration, cutover, rollback, retained local originals, and exact zero-prefix reconciliation; migration copied, verified, cut over, and rolled back 2/2 records with zero failures or checksum mismatches. Current Pest coverage is fake-driven, while live verification is retained as an explicitly attested operational command. Phase 4 is `complete_for_development; production_gate_pending`; PDF/raw upload is deferred and does not gate Phase 5. See the [integration plan and consolidated evidence](../../knowledge/07-development/Managed%20Backend%20Provider%20Integration%20Plan.md). Successful response schemas remain private and provider identifiers remain hidden.

### 3.2 Most important differences

1. **Deferred COD is allocation-backed at claim stage.** The first reimbursement action locks one full cash, GCash, or Maya method; digital settlement includes the snapshotted conversion fee and cash remains fee-free.
2. **Courier settlement is now explicit for workflow-v2 COD parcels.** Payment, refusal, reversal, recovery, and conservative legacy-grandfather events are immutable; optional image evidence remains private, while actor/time/state evidence is mandatory.
3. **Payout coordination remains external.** Phase 5 records authorized refund settlement but deliberately stores no shopper payout account.
4. **Legacy workflow-v1 records retain their historical lifecycle.** Phases 4-5 change only workflow-v2 creation, activation, and settlement behavior.

## 4. Current Domain Model

### 4.1 Current enums

| Domain | Current values | Comparison with target flow |
| --- | --- | --- |
| Booking type | `walk_in`, `pre_scheduled`, `on_demand` | Matches all three target types. |
| Booking status | `pending`, `payment_required`, `active`, `completed`, `declined`, `cancelled`, `expired` | Workflow-v2 uses `payment_required` after acceptance. `accepted` remains an event/timestamp; payment expiry is `cancelled` plus `payment_expired` evidence. |
| Parcel status | `pending`, `received`, `claimed`, `expired` | Includes the target states and adds `expired`. |
| Payment method | `cash`, `gcash`, `maya` | Matches the named methods, but currently describes the service-fee method rather than a COD funding split. |
| Payment purpose | `service_fee`, `booking_payment`, `cod_prefunding`, `deferred_cod_reimbursement`, `refund`, `adjustment`, `credit_purchase` | Workflow-v2 activation attempts use combined `booking_payment`; workflow-v1 retains `service_fee`. Other purposes support later settlement phases. |
| Payment status | `pending`, `submitted`, `cash_due`, `confirmed`, `rejected` | `partially_paid` is deliberately absent; satisfaction is currently derived from immutable confirmed allocations. Refund/expiry belong to obligations/events rather than attempt statuses. |
| Deferred COD status | `pending`, `paid_by_store`, `reimbursed`, `defaulted`, `cancelled` | `cancelled` prevents reimbursement/default after courier refusal and recovered reversal; other states retain the allocation-backed reimbursement lifecycle. |
| Courier settlement status | `paid`, `refused`, `reversed`, `recovered`, `legacy_grandfathered` | One aggregate per COD parcel records current settlement state while append-only events preserve custody evidence. |

Evidence: `app/Enums/BookingType.php`, `BookingStatus.php`, `ParcelStatus.php`, `PaymentMethod.php`, `PaymentPurpose.php`, `PaymentStatus.php`, and `DeferredCodStatus.php`.

### 4.2 Current monetary records

The current backend stores:

- The combined service fee on `bookings.service_fee`.
- Per-parcel service-fee allocations on `parcels.allocated_fee`.
- The declared COD principal on `parcels.cod_amount`.
- A single booking-level service-fee payment method and status.
- Immutable payment attempts in `payment_references`, with an amount, method, purpose, external reference, optional private proof, verification state, verifier, timestamps, and rejection reason.
- Deferred COD principal, maximum coverage, acceptance-time currency/conversion terms, digital fee/total, and immutable selected-method snapshots in `deferred_cod_records`.
- Workflow-version, payment/correction deadline, review-pause, and encrypted store-terms fields on bookings.
- Per-parcel funding mode/provider, cash/digital portions, conversion terms, and expected-total snapshot columns.
- Booking credentials separate from parcel claim credentials.
- Encrypted/masked receiving-account snapshots with optional private QR-file references.
- Parcel-aware payment obligations, immutable confirmed allocations, adjustments, outbound refund obligations, and disputes.
- Parcel-scoped courier settlements and append-only payment/refusal/reversal/recovery/grandfather evidence, with exact obligation/dispute linkage.

Legacy bookings are explicitly workflow version 1. Non-COD parcels carry zero/`none` snapshots, while legacy COD parcels use `legacy_unspecified` and retain unknown portions as `null`; history is never inferred. Existing authoritative service-fee and Deferred-COD amounts are represented as tagged obligations, and only confirmed legacy attempts receive immutable allocations. No receiver snapshot is synthesized from live wallet settings.

Evidence: `2026_08_17_130942_add_phase_one_payment_foundations.php`, the new payment-foundation models/enums/factories, and `PhaseOnePaymentFoundationTest` plus `PhaseOnePaymentMigrationTest`.

## 5. Target-Compatible Logic That Already Exists

### 5.1 Common booking start

| Target behavior | Current implementation | Evidence |
| --- | --- | --- |
| Shopper authenticates before booking | Implemented with Sanctum-protected `/api/v1` routes and shopper-profile checks. | `routes/api.php`; `CreateBookingRequest::authorize()` |
| Discover verified and active stores | Implemented with list, detail, availability, rating, and quote endpoints plus bookability reasons. | `StoreDiscoveryController`; `StoreDiscoveryService`; `StoreEligibilityService` |
| Display service fees, methods, hours, and rating | Implemented in public store resources. | `PublicStoreResource` |
| Support all three booking types | Implemented. | `BookingType`; `POST /api/v1/bookings` |
| Enter parcel information manually | Implemented for 1-5 parcels with courier, tracking number, description, size, COD flag, COD amount, and notes. No courier/e-commerce integration exists. | `CreateBookingRequest`; `BookingCreationService` |
| Require positive COD amount for COD and zero/null for non-COD | Implemented in quote and creation validation. | `BookingQuoteRequest`; `CreateBookingRequest`; feature tests |
| Backend-authoritative pricing | Implemented for service fees and COD funding/conversion across quote, creation, acceptance snapshots, obligations, and Resources. | `BookingPricingService`; `CodPricingService`; `CreateActivationObligations`; pricing and Phase 4 tests |

### 5.2 Booking type foundations

#### Walk-In

Already implemented:

- The authenticated shopper creates the booking.
- Every Walk-In booking starts `pending` and receives a separate encrypted/hashed 24-hour booking credential.
- The assigned owner may preview the QR without consuming it and must supply it to accept or decline.
- Acceptance consumes the credential, reserves capacity/credit availability, and moves the booking to `payment_required`.
- Full satisfaction, potentially across multiple partial payments, activates the booking and only then starts its configured delivery reservation.
- Later parcel receipt, claim QR, release, completion, and rating flows exist.

This behavior is tested in `ApplicationFlowTest` and `PhaseFourPaymentGatingTest`; booking credentials remain separate from post-receipt claim credentials.

#### Pre-Scheduled

Already implemented:

- Creation starts at `pending`.
- Each parcel requires an expected arrival window, `expected_from` and `expected_until`, as Philippine calendar dates: from today, within the 30-day horizon, at most 14 days long.
- Every parcel (all booking types) requires a `content_category`.
- Paid online only: the service fee must be GCash or Maya and COD funding must be `digital` (reasons `pre_scheduled_service_fee_cash_unsupported` / `pre_scheduled_cash_cod_funding_unsupported`, error `PRE_SCHEDULED_CASH_UNSUPPORTED`).
- The Store Owner may accept or decline.
- Acceptance rechecks eligibility/capacity, reserves all parcel slots, and moves the booking to `payment_required` without starting parcel deadlines.
- Fully satisfied activation sets each parcel's reservation to expire at the end of its `expected_until` day (Manila) plus 24 hours.
- Decline records a reason and notifies the shopper.

#### On-Demand

Already implemented:

- Creation starts at `pending`.
- The response deadline is ten minutes.
- The selected Store Owner may accept or decline.
- Expired unanswered requests are transitioned by `bookings:expire`.
- Acceptance reserves capacity/credit availability without starting the two-hour delivery clock.
- Fully satisfied activation starts the two-hour delivery clock.
- Deferred COD may be requested only for eligible On-Demand COD parcels.

The ten-minute response window, 30-minute payment clock, and two-hour active reservation are independent scheduler clocks.

### 5.3 Allocation-aware activation-stage payment verification

The current workflow-v2 payment flow implements Phase 4 activation and Phase 5 allocation-aware verification:

- Cash, GCash, and Maya are supported external methods.
- Acceptance creates one aggregate `cash_due` attempt for all cash activation obligations.
- A digital shopper may submit an external transaction reference, a private image proof, or both.
- Receipt upload alone does not confirm payment.
- The Store Owner must explicitly confirm or reject a submitted payment.
- A rejection requires a reason; the first opens one 15-minute correction window and a second rejection cancels the booking.
- The backend owns amount/currency and permits provider selection only when multiple outstanding digital providers prevent inference.
- Omitted amount/allocation fields retain exact-payment compatibility; non-exact submissions require explicit allocation lines validated against booking, direction, stage, provider, receiver, currency, and current outstanding balances.
- Confirmation creates immutable allocations only after review. Underpayment leaves a linked shortfall adjustment, while overpayment creates an approved adjustment and outbound refund obligation that blocks the affected transition until settled.
- Active-booking adjustment attempts can be rejected and replaced without entering the pre-activation correction/cancellation policy. Administrator dispute resolution can retain payment-variance consequences, void the obligations of a cancelled adjustment, and immediately retries activation after clearing an activation dispute.
- Confirmed inbound digital references are fingerprinted and uniquely claimed per receiving store/provider; raw reference and fingerprint material are excluded from duplicate-rejection audits.
- Digital review extends the active payment/correction deadline by review duration; cash confirmation does not pause it.
- Owners can idempotently settle outbound obligations in partial or full refund records. Actual-COD proposals preserve parcel snapshots and create delta-only obligations after shopper approval.
- Proof files are privately stored, metadata-stripped, MIME/size validated, and authorization-scoped.
- Payment submission, confirmation, and rejection create booking events, audit logs, notifications, and outbox events.
- Critical mutations are idempotent and use database locking.

Evidence: `PaymentAllocationPlanner`, `SubmitServiceFeePayment`, `ConfirmServiceFeePayment`, `ConfirmCashBookingPayment`, `AllocatePaymentAttempt`, `ClaimConfirmedPaymentReference`, `RecordBookingRefund`, `ProposeActualCodAdjustment`, dispute actions, payment controllers/resources, `PhaseFourPaymentGatingTest`, and `PhaseFiveManualPaymentTest`.

### 5.4 Parcel receipt and claim

The core target custody and release flow is implemented:

1. Only an active booking with a pending, unexpired parcel may be received.
2. Receipt requires a private photo.
3. Receipt atomically converts reserved capacity into held capacity and debits one parcel credit.
4. A claim credential is generated after receipt.
5. The credential is opaque, hashed, time-limited, scoped, regenerable, and single-use.
6. A scan creates a short-lived verification but does not release the parcel by itself.
7. Completion rechecks booking, parcel, account, credential, service-fee, Deferred-COD, and capacity state under locks.
8. Successful completion marks the parcel claimed, consumes the credential, releases held capacity, and completes the booking once all parcels are terminal.
9. The completed shopper may rate the store.

The claim flow therefore satisfies the target requirements that QR validation be server-side, that no valid claim QR be available before receipt, and that unpaid required obligations block release.

Evidence: `ReceiveParcel`, claim actions/controllers, `CompleteClaimVerification`, `BookingLifecycleTest`, and `BookingOperationsTest`.

### 5.5 Deferred COD core

The following target Deferred-COD logic exists:

- It is limited to On-Demand COD parcels.
- The Store Owner must have enabled Deferred COD.
- The combined requested amount across all parcels must fit the configured maximum.
- The maximum coverage and COD principal are snapshotted in a parcel-scoped record.
- The request may be included at creation or added while the booking is still pending.
- Owner acceptance records `accepted_at` on the Deferred-COD record.
- After the parcel is received, the owner may record that the store paid the courier.
- The reimbursement deadline is seven days after `paid_by_store`.
- Cash reimbursement can be confirmed directly.
- GCash/Maya reimbursement requires a matching submitted reference and explicit owner confirmation.
- The parcel cannot be released until the Deferred-COD record is `reimbursed`.
- Overdue records can be marked `defaulted`, and a late reimbursement can recover a defaulted record.
- All transitions are idempotent, locked, audited, and notified.

Evidence: Deferred-COD actions, controller, resource, migrations, `BookingOperationsTest`, and `DeferredCodCompletionTest`.

## 6. Remaining Partial or Different Logic

### 6.1 Cross-cutting comparison matrix

| Approved target rule | Current state | Exact difference |
| --- | --- | --- |
| Store profile shows fee, methods, hours, rating, capacity, conversion rate, digital-COD maximum, and Deferred-COD availability | Implemented with privacy split | Discovery exposes safe capabilities; full encrypted receiver identifiers/instructions appear only on participant booking representations after acceptance. |
| Shopper chooses how the COD amount is funded | Implemented | Each non-deferred parcel supports cash, digital, or enabled mixed funding; Deferred reimbursement supports one immutable full cash or acceptance-snapshotted digital method. |
| Snapshot payment terms at owner acceptance | Implemented | Creation pricing snapshots are preserved; acceptance freezes encrypted store terms, receiver identifier/instructions, conversion settings, and receiver links. |
| Receipt upload becomes `submitted` (UI: “For verification”), not confirmed/paid | Implemented | Current machine names already match the approved target: `submitted` then owner-confirmed `confirmed`. |
| Complete payment is required before booking activation | Implemented | `ActivateBookingIfReady` requires exact satisfaction of every inbound activation obligation and no unresolved adjustment/dispute gate. |
| Owner verifies cash and digital components independently | Implemented | Cash and each digital provider/receiver/currency may be settled exactly or through explicit partial/variance allocation plans. |
| Owner verifies parcel and COD amount at receipt | Partial | The backend verifies booking/parcel state and retains the declared COD amount, but the receive endpoint does not accept or reconcile an actually observed COD amount. |
| Booking completes after the parcel is claimed | Implemented with multi-parcel extension | A booking completes when all parcels are terminal and at least one has been claimed. This extends the target for 1-5 parcels. |
| Store payment account/QR is displayed for digital payment | Implemented where configured | Acceptance-time receiver snapshots are encrypted; only the booking shopper/assigned owner receives full identifiers/instructions with `Cache-Control: no-store`. |
| Transaction reference cannot be reused for confirmed payments to the same provider/store | Implemented | A hashed canonical claim has a database unique key scoped to receiving store/provider; rejected or unconfirmed references remain reusable. |
| Payment, receipt, refund, dispute, and release transitions are audit logged | Implemented through Phase 6 | Booking/payment/reimbursement/refund/adjustment/dispute evidence omits raw secrets, private paths, wallet identifiers, and fingerprint material. |

### 6.2 Walk-In flow

The implemented workflow-v2 flow is:

```text
create pending booking -> generate booking QR -> owner scans/reviews -> owner accepts
-> verify required cash/digital payment -> activate
```

The booking credential uses a distinct `abotsari_booking:v1:` namespace, a 256-bit payload, server-side hash comparison, encrypted recovery storage, a 24-hour deadline, generic invalid scans, owner/IP throttling, and atomic decision consumption. Claim QR behavior is unchanged and separate.

### 6.3 Pre-Scheduled flow

The approved target says:

```text
pending -> owner accepts -> payment_required
-> shopper submits full required payment -> owner verifies -> active
```

Payment submission before acceptance is rejected. Acceptance creates exact service-fee/COD/conversion obligations, starts the payment deadline, and leaves delivery reservations unset. Confirmation activates once all obligations and refund/adjustment/dispute gates are satisfied, then initializes the scheduled-delivery expiry rule; receipt remains blocked before that transition.

### 6.4 On-Demand flow

The current backend implements the urgent response window and Phase 4 activation policy:

- The request has no explicit current-delivery-status or expected-arrival-time field. The booking type and response deadline carry urgency, and general notes may contain extra context.
- There is no backend field representing the warning that the shopper must contact the courier independently.
- Acceptance moves to `payment_required`, reserves availability, and starts a separate 30-minute clock.
- Cash, digital, and mixed immediate COD prefunding use the same exact obligation/allocation gate.
- Deferred-COD principal remains claim-stage while the service fee must be satisfied before activation.
- Activation starts the independent two-hour delivery reservation.

### 6.5 Deferred COD reimbursement

Digital reimbursement is server-priced from immutable acceptance-time terms:

```text
digital reimbursement due = digitally reimbursed COD principal + cash-conversion fee
```

The Deferred record snapshots currency, conversion enablement/rate, digital fee/total, and eligible GCash/Maya receivers. The first action locks the method. Cash creates a confirmed principal allocation; digital submission requires the exact principal-plus-fee total and creates explicit allocation intents that become immutable allocations on confirmation. Claim completion requires both `reimbursed` status and exact satisfaction of that parcel's non-voided claim obligations. Mixed, partial, client-priced, and method-switching requests are rejected. Legacy records without trustworthy acceptance snapshots remain cash-capable only.

### 6.6 Status model

The current status model already uses the approved machine terms `submitted` and `confirmed`. The UI may display “For verification” and “Paid.” The following target business state and supporting records cannot currently be expressed:

- Booking accepted but payment still required (`payment_required`).
- Booking cancellation caused by payment expiry and its correction-window evidence.
- Obligation satisfaction derived from immutable allocations.
- Pre-activation refund liabilities and adjustment/dispute activation freezes.

Phases 4-5 enforce and expose these states, including partial settlement, refund payout, actual-COD adjustment, and transition-scoped dispute resolution.

## 7. Target Logic That Remains

### 7.1 COD Cash-Conversion Fee

Settings, quote/create funding, acceptance snapshots, activation-stage conversion obligations, and exact settlement are implemented. Deferred-COD digital reimbursement now uses the same integer-centavo half-up calculation on principal only, while cash reimbursement is fee-free. The public Deferred resource exposes a privacy-safe reimbursement breakdown and parcel-scoped satisfaction state.

### 7.2 COD prefunding and settlement accounting

The backend now persists prefunding plans, creates activation obligations/attempts, confirms immutable exact or partial allocations, protects confirmed references, settles refunds, and blocks affected transitions until linked obligations and disputes are resolved. Remaining settlement capabilities include:

- Recording that prefunded funds were used to pay the courier
- Separating service-fee revenue from COD money held for settlement
- Requiring actual-COD and courier payment/refusal/reversal/recovery evidence during receipt and claim

### 7.3 Complete payment breakdown

`BookingPricingService::calculatePaymentBreakdown(...)` composes and exposes service-fee/COD totals. Booking obligation responses now expose:

- Service fee
- Full COD amount
- Digital COD portion
- Cash COD portion
- Conversion rate
- Conversion fee
- Digital amount due
- Cash amount due
- Total currently due
- Payment type, due stage, method, exact amount, allocated amount, outstanding amount, and satisfaction

### 7.4 Payment-gated activation

`ActivateBookingIfReady` is the single locked transition from `payment_required` to `active`:

- It requires acceptance, a valid reservation, exact activation-obligation satisfaction, and no unresolved adjustment/dispute gate.
- It starts Walk-In, On-Demand, and Pre-Scheduled delivery deadlines only after activation.
- Confirmation actions call it after immutable allocations commit; receipt repeats the same gates as defense in depth.

### 7.5 Payment expiry, refund, adjustment, and dispute handling

Payment expiry/correction cancellation, exact reservation release, credential invalidation, immutable pre-activation refund obligations, owner-recorded refund settlement, actual-COD delta adjustments, transition-scoped disputes, and receipt-time courier settlement gates are implemented.

### 7.6 Pre-delivery booking QR for Walk-In

The Walk-In booking QR and owner preview/decision flow are implemented and use a separate namespace/model from parcel-claim credentials.

## 8. Current Backend Guarantees the Target Preserves

The approved target explicitly preserves these current guarantees during implementation:

1. **Bulk multi-parcel bookings:** one booking owns 1-5 immutable parcels, each with its own schedule, fee allocation, COD amount, Deferred-COD record, receipt, expiry, and claim QR.
2. **Service-fee allocation:** one base service fee covers the parcel with the highest add-on rate; remaining parcels use small/medium add-ons. All allocations are snapshotted at creation.
3. **Capacity reservations:** accepted payment-required/active bookings reserve parcel slots; receipt converts a reservation to held capacity; claim releases held capacity.
4. **Parcel credits:** every received parcel consumes one non-expiring store credit through an immutable ledger.
5. **Independent parcel expiry:** unreceived parcels expire separately. A booking completes if at least one parcel was claimed and all others are terminal; otherwise it expires.
6. **Specific timing policy:** On-Demand response is 10 minutes, payment is 30 minutes, first-rejection correction is 15 minutes, the two-hour On-Demand reservation starts at activation, claim QR is 10 minutes, scan verification is 2 minutes, and Deferred-COD reimbursement is due after 7 days.
7. **Late Deferred-COD recovery:** a defaulted record may later become reimbursed.
8. **Strong claim security:** claim tokens are server-issued, scoped, hashed, expiring, regenerable, and single-use, with completion separated from scanning.
9. **Idempotent mutations and concurrency controls:** booking creation and major transitions use idempotency keys, transactions, and row locks.

The new monetary design must work per parcel while retaining the current booking-level combined service fee and multi-parcel lifecycle.

## 9. Current Relevant API Surface

All routes are under `/api/v1` and require Sanctum authentication unless stated otherwise by the route group.

### 9.1 Shopper and store discovery

| Method | Endpoint | Current role in the flow |
| --- | --- | --- |
| GET | `/stores` | Discover visible stores. |
| GET | `/stores/{store}` | View public store details. |
| GET | `/stores/{store}/availability` | View current bookability/capacity/credit result. |
| GET | `/stores/{store}/ratings` | View store ratings. |
| POST | `/stores/{store}/booking-quote` | Quote authoritative service-fee, COD funding, conversion, capacity, credit, and Deferred-COD results. |

### 9.2 Shopper booking and payment

| Method | Endpoint | Current role in the flow |
| --- | --- | --- |
| GET/POST | `/bookings` | List or create 1-5 parcel bookings. |
| GET | `/bookings/{booking}` | View booking, parcels, payment breakdown/obligations, deadlines, review state, receiver instructions, and allowed actions. |
| GET | `/bookings/{booking}/booking-qr` | Retrieve the shopper's live Walk-In booking credential with `no-store`. |
| POST | `/bookings/{booking}/cancel` | Cancel a pending or payment-required booking; release accepted reservations and create refund liabilities where needed. |
| GET | `/bookings/{booking}/timeline` | View safe booking events. |
| GET | `/bookings/{booking}/parcels` | View parcel states. |
| GET | `/bookings/{booking}/payment-obligations` | List participant-scoped exact obligation satisfaction without internal source keys. |
| POST/GET | `/bookings/{booking}/payment-references` | Submit/list exact digital booking-payment attempts by inferred or selected provider. |
| GET | `/bookings/{booking}/payment-references/{paymentReference}/proof` | Stream an authorized private service-fee proof. |

### 9.3 Store Owner booking and payment verification

| Method | Endpoint | Current role in the flow |
| --- | --- | --- |
| GET | `/store-owner/bookings` | List the owner's store bookings. |
| GET | `/store-owner/bookings/{booking}` | View a store booking. |
| POST | `/store-owner/booking-acceptances` | Rate-limited, non-consuming Walk-In booking-QR preview. |
| POST | `/store-owner/bookings/{booking}/accept` | Accept an eligible pending booking, reserve availability, snapshot terms, create obligations, and move to `payment_required`; Walk-In requires its booking QR. |
| POST | `/store-owner/bookings/{booking}/decline` | Decline a pending booking with a reason; Walk-In requires and consumes its booking QR. |
| POST | `/store-owner/bookings/{booking}/cash-confirmations` | Confirm the exact aggregate cash activation attempt. |
| GET | `/store-owner/payment-references` | List combined booking-payment references requiring review. |
| GET | `/store-owner/payment-references/{paymentReference}` | View one combined booking-payment reference. |
| POST | `/store-owner/payment-references/{paymentReference}/confirm` | Confirm and exactly allocate a submitted digital booking payment, activating if ready. |
| POST | `/store-owner/payment-references/{paymentReference}/reject` | Reject a submitted digital booking payment and manage the single correction window. |

### 9.4 Parcel custody and claim

| Method | Endpoint | Current role in the flow |
| --- | --- | --- |
| POST | `/store-owner/bookings/{booking}/parcels/{parcel}/receive` | Receive one active, reserved parcel with mandatory photo. |
| POST/GET | `/store-owner/bookings/{booking}/parcels/{parcel}/receipt-photo` | Replace or retrieve private receipt proof. |
| GET | `/bookings/{booking}/parcels/{parcel}/courier-settlement` | Shopper views privacy-safe parcel settlement detail and event history. |
| GET | `/store-owner/bookings/{booking}/parcels/{parcel}/courier-settlement` | Assigned owner views settlement detail and allowed actions. |
| POST | `/store-owner/bookings/{booking}/parcels/{parcel}/courier-settlement/payment` | Confirm courier payment and actual COD with optional private image evidence. |
| POST | `/store-owner/bookings/{booking}/parcels/{parcel}/courier-settlement/refusal` | Record parcel-scoped courier refusal and its deterministic consequences. |
| POST | `/store-owner/bookings/{booking}/parcels/{parcel}/courier-settlement/reversal` | Record reversal after a paid refusal. |
| POST | `/store-owner/bookings/{booking}/parcels/{parcel}/courier-settlement/recovery` | Confirm recovery, create the eligible principal refund, and cancel Deferred reimbursement where applicable. |
| GET | `/courier-settlements/{settlement}/events/{event}/evidence` | Authorized shopper/owner streams private settlement evidence; Administrator review uses the corresponding `/admin` route. |
| GET | `/bookings/{booking}/parcels/{parcel}/claim-qr` | Retrieve the active claim credential after receipt. |
| POST | `/bookings/{booking}/parcels/{parcel}/claim-qr/regenerate` | Replace the active claim credential. |
| POST | `/store-owner/claim-verifications` | Validate a scanned claim credential without releasing the parcel. |
| POST | `/store-owner/claim-verifications/{verification}/complete` | Recheck obligations and atomically release the parcel. |

### 9.5 Deferred COD

| Method | Endpoint | Current role in the flow |
| --- | --- | --- |
| GET | `/bookings/{booking}/parcels/{parcel}/deferred-cod` | Shopper views Deferred-COD terms/state. |
| POST | `/bookings/{booking}/parcels/{parcel}/deferred-cod/request` | Request Deferred COD while an eligible booking is pending. |
| POST | `/bookings/{booking}/parcels/{parcel}/deferred-cod/reimbursement-reference` | Submit an exact server-priced GCash/Maya principal-plus-conversion reimbursement with allocation intents. |
| GET | `/store-owner/deferred-cod` | List/filter active and overdue exposure. |
| GET | `/store-owner/bookings/{booking}/parcels/{parcel}/deferred-cod` | Owner views one record. |
| POST | `/store-owner/bookings/{booking}/parcels/{parcel}/deferred-cod/mark-paid` | Compatibility façade over courier payment; records paid-by-store and starts the seven-day deadline before receipt. |
| POST | `/store-owner/bookings/{booking}/parcels/{parcel}/deferred-cod/confirm-reimbursement` | Confirm full cash or matching digital reimbursement. |
| POST | `/store-owner/bookings/{booking}/parcels/{parcel}/deferred-cod/mark-defaulted` | Default an overdue record. |

The generated `contracts/openapi.json` contains **146 operations across 134 paths and 90 schemas**, including Phase 7 settlement and release-eligibility surfaces. Server-owned rates, funding source, calculated totals, allocations, currency, receiver data, wallet secrets, source keys, and internal evidence paths remain absent from client submission schemas.

## 10. Approved Phase 0 Policy Baseline

All prior product-policy questions are resolved for the target as of 2026-08-16. The accepted ADR records rationale and rejected alternatives.

| Topic | Approved target |
| --- | --- |
| Lifecycle | Every type uses `pending -> payment_required -> active`; `accepted_at` is evidence, not a status. |
| Payment expiry | Cancel with a `payment_expired` reason/event; retain `expired` for unanswered/unreceived cases. |
| Walk-In | Pending shopper booking with separate 24-hour, single-use owner-acceptance QR. |
| Deadlines | 30 minutes after acceptance; timely valid digital review pauses expiry; one 15-minute correction window after first rejection. |
| Activation obligations | Service fee for every booking plus every non-deferred COD principal/conversion obligation; Deferred reimbursement stays claim-gated. |
| Funding | Service fee is unsplit; COD selected per parcel; mixed prefunding supported; combined transfer requires immutable allocations. |
| Conversion | Administrator range 0-5%, default 2%, half-up, digital COD portion only. |
| Deferred split | Mixed Deferred reimbursement deferred; full cash and full digital are approved. |
| Adjustments/refunds | Mismatch blocks receipt; explicit shopper-approved adjustment; approved activation/courier-payment refund boundaries. |
| Disputes/default | Immutable evidence and Administrator resolution; unresolved default blocks only new Deferred requests. |
| Snapshot/privacy | Acceptance-time encrypted terms/account/QR; full instructions only for booking shopper and assigned owner. |

## 11. Implementation Roadmap

The tasks below are ordered by dependency. Each public API phase must update implementation, validation, authorization, Resources, Pest feature tests, `contracts/openapi.json`, and relevant knowledge notes together.

### Phase 0 - Approve the target state machine and policies

- [x] Completed 2026-08-16 as documentation-only approval.
- [x] Resolved every decision in Section 10 and accepted ADR-0001.
- [x] Updated the product specification, target flow, status terminology, examples, and acceptance cases.
- [x] Confirmed that runtime code, public API, migrations, Pest tests, mobile code, and `contracts/openapi.json` remain unchanged.

**Implementation status:** Phases 1-6 are complete. Phase 7 is implemented and SQLite-verified but awaits its TiDB Cloud compatibility and concurrency gate. Phase 8 remains.

### Phase 1 - Add schema and enum foundations

- [x] Add store settings for digital COD prefunding, conversion enablement/rate, maximum digital COD, and mixed funding, disabled/zero by default.
- [x] Add administrator-configured conversion-rate bounds of 0-5% with a 2% default.
- [x] Preserve immutable `payment_references` and add parcel-aware obligations plus immutable confirmed allocations.
- [x] Store per-parcel digital/cash portions, bounded funding mode, provider, conversion rate/fee, and expected totals with fixed decimals.
- [x] Add encrypted/masked per-booking/provider receiver snapshots without synthesizing them from current live wallet settings.
- [x] Add booking credentials that remain strictly separate from parcel claim credentials.
- [x] Add adjustment, outbound refund-obligation, and dispute foundations with bounded enums.
- [x] Extend payment purposes for booking payments, COD prefunding, refunds, and adjustments.
- [x] Add only target `payment_required` to booking status; represent acceptance and payment expiry with timestamps/evidence rather than `accepted` or `payment_expired` statuses.
- [x] Add explicit Eloquent casts, hidden encrypted attributes, relationships, fillable boundaries, and factories.
- [x] Apply one forward, data-preserving migration with workflow-v1 and `legacy_unspecified` backfill semantics plus rollback refusal for genuine Phase 1 records.
- [x] Regenerate and inspect `contracts/openapi.json`; only the booking-status enum changed publicly.

Acceptance criteria:

- [x] Existing service-fee, multi-parcel, and Deferred-COD records migrate without losing or rewriting source history.
- [x] Existing bookings, legacy snapshots, and obligations cannot change when store conversion settings later change.
- [x] Confirmed attempts receive exact immutable allocations; pending, submitted, cash-due, and rejected attempts do not.
- [x] `payment_required` can be stored, rendered, and filtered while current transitions remain unchanged.
- [x] Monetary columns use fixed decimals and never floating point.

Completed **2026-08-17**. Executable evidence: database suite **19 tests / 257 assertions**; booking/payment/database target suite **50 tests / 618 assertions**; contract export test **1 test / 139 assertions**; complete SQLite Pest suite **120 tests, 114 passed, 6 expected skips / 1,245 assertions**; Pint passed. The regenerated contract diff contains only `payment_required`.

### Phase 2 - Implement authoritative COD pricing

- [x] Create a backend pricing component for COD funding and cash conversion.
- [x] Calculate the fee only from the GCash/Maya COD portion.
- [x] Never include the service fee in the conversion base.
- [x] Return zero conversion fee for non-COD and fully cash-funded COD.
- [x] Validate that digital plus cash COD portions equal the full COD amount.
- [x] Enforce the store's maximum digital COD and mixed-payment setting.
- [x] Use integer-centavo arithmetic with standard half-up rounding.
- [x] Compose the new COD breakdown with the existing bulk service-fee pricing rules.

Acceptance criteria:

- [x] The backend reproduces Examples A-D from the target document exactly.
- [x] Multi-parcel totals equal the sum of immutable per-parcel COD components plus the booking-level combined service fee.

Completed **2026-08-18** as an internal-only pricing foundation. Executable evidence: pricing unit suite **40 tests / 100 assertions**; bulk booking/quote and relevant database regression suite **33 tests / 351 assertions**; complete SQLite Pest suite **160 tests, 154 passed, 6 expected skips / 1,345 assertions**; Pint passed; `contracts/openapi.json` has no diff. Authoritative pricing now exists behind `CodPricingService::calculate(...)` and `BookingPricingService::calculatePaymentBreakdown(...)`; Phase 3 API input/output integration remains unimplemented.

### Phase 3 - Expand settings, discovery, quote, and booking APIs — Complete 2026-08-20

- [x] Extend Store Owner settings validation/actions/resources for the new controls.
- [x] Expose safe conversion and Deferred-COD availability fields in shopper-facing store detail and availability responses.
- [x] Extend `POST /stores/{store}/booking-quote` to accept COD funding choices and return the full payment breakdown.
- [x] Extend `POST /bookings` validation/data objects to accept only approved per-parcel funding shapes.
- [x] Reject client-supplied rates and calculated fee totals.
- [x] Return service fee, COD principal, funding portions, conversion rate/fee, and amounts due as separate fields.
- [x] Preserve current 1-5 parcel validation, schedules, capacity, credit, and idempotency behavior.

Acceptance criteria:

- Quote and creation use the same pricing component and produce identical snapshots under locked store settings.
- Public responses do not expose private wallet details; the booking owner receives only the authorized selected account/payment instructions.

Executable evidence: focused pricing suite (29 passing); API feature suite (87 passing); complete SQLite Pest suite (162 discovered, 156 passed, 6 expected MySQL-only skips, 1,373 assertions); OpenAPI export assertion (1 passing / 161 assertions); Pint passed; `php artisan contract:export` regenerated `contracts/openapi.json`.

### Phase 4 - Implement payment-gated booking activation — Complete 2026-08-21

- [x] Replace direct activation with the approved `payment_required` flow for every booking type.
- [x] Make owner acceptance snapshot all final payment terms under a transaction and row locks.
- [x] Create the exact required cash and digital payment obligations at acceptance.
- [x] Add a single transition service that activates only after every required pre-delivery obligation is confirmed.
- [x] Prevent parcel receipt unless the booking is active and every applicable prefunding/adjustment gate is resolved.
- [x] Ensure rejection/resubmission cannot duplicate or over-confirm an obligation.
- [x] Add the approved 30-minute deadline, digital-review pause, one 15-minute correction window, and expiry cancellation actions.

Booking-specific tasks:

- [x] **Walk-In:** add the approved 24-hour, single-use pre-delivery booking credential/QR and owner decision flow.
- [x] **Pre-Scheduled:** prohibit payment collection before acceptance and activate only after required payment verification.
- [x] **On-Demand immediate prefunding:** support rapid `pending -> payment_required -> active` transitions while keeping response, payment, and active-reservation clocks separate.
- [x] **On-Demand Deferred COD:** apply the approved service-fee timing while preserving owner approval and the snapshotted cap.

Completed **2026-08-21**. Phase 4 adds exact cash/digital obligation construction and immutable allocations, activation-only delivery clocks, Walk-In booking credentials and throttled preview, deadline/correction expiry, exact reservation release, pre-activation refund liabilities, receipt/claim defense-in-depth gates, participant-only receiver visibility, and payment-required dashboard/history/account-guard compatibility. Executable evidence: dedicated Phase 4 suite **16 tests / 198 assertions**; complete SQLite Pest suite **181 discovered, 172 passed, 9 expected MySQL-only skips / 1,618 assertions**; OpenAPI export assertion **1 test / 185 assertions** across **124 operations, 112 paths, and 75 schemas**; MySQL-tagged concurrency specifications cover competing acceptance, simultaneous final confirmation, confirmation versus expiry, cancellation versus expiry, and receipt versus activation; Pint passed; `contracts/openapi.json` regenerated by `php artisan contract:export`.

### Phase 5 - Extend manual payment verification — Complete 2026-08-22

- [x] Extend Phase 4 exact-sum attempts to support approved partial, under-, and overpayment behavior.
- [x] Record submitted-versus-expected variance and create the approved shortfall/refund consequences.
- [x] Enforce transaction-reference uniqueness for confirmed payments by receiving store and provider.
- [x] Expose complete expected-vs-submitted line items on Store Owner verification resources.
- [x] Settle the immutable outbound refund obligations created by pre-activation cancellation/expiry.
- [x] Add actual-COD adjustment and dispute evidence/resolution actions.
- [x] Extend the existing secret-safe payment audits to refund and adjustment settlement transitions.

Completed **2026-08-22**. Phase 5 adds immutable allocation intents, signed variance snapshots, partial/under/overpayment handling, same-store/provider confirmed-reference claims, deadline-aware digital review, partial/full owner-recorded refunds, actual-COD delta adjustments, private participant evidence, and transition-scoped disputes with bounded administrator dispositions. Executable evidence: Phase 4 regression suite **18 tests / 209 assertions**; dedicated Phase 5 API/unit suite **9 tests / 70 assertions**; complete SQLite Pest suite **198 discovered, 184 passed, 14 expected MySQL-only skips / 1,770 assertions**; OpenAPI export assertion **1 test / 243 assertions** within that full run across **138 operations, 126 paths, and 85 schemas**; MySQL-tagged Phase 5 concurrency specifications cover duplicate confirmation, competing partial allocation, refund replay, adjustment approval versus dispute opening, and settlement versus activation/receipt, and were skipped locally because MySQL is unavailable; Pint passed; `contracts/openapi.json` regenerated by `php artisan contract:export`.

### Phase 6 - Apply conversion fees to Deferred COD — Complete 2026-08-23

- [x] Snapshot the conversion terms that apply to an accepted Deferred-COD parcel.
- [x] Calculate digital reimbursement fee from only the digitally reimbursed principal.
- [x] Keep cash reimbursement free of conversion fees.
- [x] Reject mixed Deferred reimbursement in the first implementation; support full cash or full digital only.
- [x] Require confirmation of principal plus conversion fee before changing the record to reimbursed.
- [x] Return a clear reimbursement breakdown in Deferred-COD resources.
- [x] Preserve defaulting, overdue filtering, late recovery, idempotency, and claim blocking.

Completed **2026-08-23**. Acceptance snapshots immutable PHP conversion terms and every enabled GCash/Maya receiver; the first reimbursement action locks one full method; cash and digital confirmations create parcel-scoped immutable allocations; and claim release requires exact satisfaction in addition to `reimbursed` status. Conservative migration compatibility keeps records without trustworthy historical receiver snapshots cash-capable and leaves existing confirmed/reimbursed history unchanged. Executable evidence: focused pricing suite **32 tests / 83 assertions**; focused payment suite **75 tests / 478 assertions**; booking suite **15 tests / 144 assertions**; database suite **12 tests / 117 assertions**; dedicated Phase 6 API suite **10 tests / 55 assertions**; complete SQLite Pest suite **222 discovered, 207 passed, 15 expected MySQL-only skips / 1,897 assertions**; OpenAPI export assertion **1 test / 273 assertions** across **138 operations, 126 paths, and 87 schemas**. MySQL-tagged specifications include simultaneous cash-versus-digital method selection and competing confirmation/reference/default/claim races, but were skipped locally because the configured test database is SQLite. Pint passed, and `contracts/openapi.json` was regenerated and inspected as an additive two-schema change.

### Phase 7 - Strengthen receipt, settlement, and claim rules

- [ ] At parcel receipt, recheck the approved service-fee and COD-funding obligations.
- [ ] Add an approved way to record/reconcile the actual courier COD amount.
- [ ] Record whether the courier was paid from prefunded money or store-funded Deferred COD.
- [ ] Prevent parcel release while any required service fee, COD principal, conversion fee, or Deferred reimbursement remains unconfirmed.
- [ ] Preserve the current secure QR scan/completion separation and atomic release behavior.
- [ ] Preserve independent multi-parcel completion and capacity/credit updates.

Implemented and locally verified **2026-08-24**, but deliberately left unchecked until the required TiDB Cloud compatibility and concurrency workflow passes. The schema migration adds one settlement aggregate per COD parcel, append-only event/private-evidence records, exact obligation/dispute links, and Deferred cancellation; a separate reversible migration performs conservative legacy grandfathering. Owner payment/refusal/reversal/recovery actions are idempotent and server-priced, with refusal limited to active bookings and pending COD parcels. Owner-facing `allowed_actions` mirrors those transition requirements, settlement Resources reuse the already-loaded inverse parcel, and a registered policy centrally authorizes evidence for the assigned shopper, assigned owner, or an Administrator while preserving `404` privacy. Receipt, QR verification, and atomic claim completion share scoped monetary, dispute, refund, settlement, and Deferred gates. Remediation evidence on **2026-08-25**: focused settlement/deferred-COD/booking/migration/administrator/OpenAPI verification **50 tests / 804 assertions**; full SQLite suite **242 discovered, 225 passed, 17 expected MySQL-only skips / 2,057 assertions**; OpenAPI **146 operations, 134 paths, 90 schemas**; Pint passed. The outstanding blocker is execution of the TiDB Cloud races, including Phase 7 payment-versus-refusal and duplicate recovery.

### Phase 8 - Tests, contract, and documentation

- [ ] Add pricing unit tests for zero, full-cash, full-digital, mixed, boundary, and half-up rounding cases.
- [ ] Add feature tests for all three end-to-end booking types.
- [ ] Add tests proving receipt upload alone never confirms payment or activates a booking.
- [ ] Add tests for acceptance-time snapshots and later store-setting changes.
- [ ] Add tests for payment deadlines, rejection/resubmission, duplicate references, underpayment, and overpayment according to approved policy.
- [x] Add Deferred-COD full-cash, full-digital, mixed-rejection, default, and late-recovery tests with conversion fees.
- [ ] Add concurrency tests for final payment confirmation, activation, receipt, and claim.
- [ ] Regenerate `contracts/openapi.json` and inspect the diff for every new/changed public field and endpoint.
- [ ] Update the product specification, architecture/data-model notes, workflow notes, and progress notes.

Local Phase 8 consolidation evidence on **2026-08-25**: a dedicated all-booking-type flow and digital proof-submission suite passes **4 tests / 154 assertions**; the mapped pricing and Phase 4-8 regression set passes **119 discovered, 101 passed, 18 expected MySQL-only skips / 739 assertions**; and the complete SQLite suite passes **247 discovered, 229 passed, 18 expected MySQL-only skips / 2,211 assertions**. The MySQL-tagged suite now also specifies a distinct-idempotency-key race for the same claim verification and parcel, while retaining the separate-parcel race. Pint and PHP syntax checks pass. `php artisan contract:export` leaves `contracts/openapi.json` unchanged at **146 operations, 134 paths, and 90 schemas**, and the export test passes **1 test / 311 assertions**. Phase 8 remains open, and no checkbox or completion heading is advanced, because the final candidate has not passed the required TiDB Cloud workflow defined by ADR-0002; no TiDB Cloud staging credentials were available during that local verification.

## 12. Suggested Delivery Slices

To reduce risk, implement the roadmap in independently testable slices:

1. **Pricing and snapshots:** schema, store settings, pure calculation service, quote response, and tests.
2. **Full digital COD prefunding:** one digital method per parcel, manual verification, and activation gate.
3. **Full cash COD prefunding:** owner cash confirmation and activation gate.
4. **Mixed COD prefunding:** digital/cash portions and partial-obligation tracking.
5. **Deferred-COD conversion fee:** cash and digital reimbursement behavior.
6. **Walk-In booking QR and revised state machine:** implement the approved PD-03 replacement with compatibility coverage.
7. **Payment expiry/refunds/adjustments:** implement the approved deadline, correction, refund, mismatch, and dispute policies.

## 13. Definition of Alignment

The backend will follow `ABOTSARI_BOOKING_AND_COD_PAYMENT_FLOW.md` when all of the following are true:

- Every booking type can represent the approved COD funding choices.
- The server calculates and snapshots conversion charges only on digital COD principal.
- Cash COD and non-COD parcels never receive a conversion charge.
- The shopper sees a complete, separated breakdown before payment.
- Uploading a receipt never confirms payment by itself.
- A booking reaches `active` only under the approved acceptance and payment rules.
- The store cannot receive or release a parcel while required monetary obligations remain incomplete.
- Digital Deferred-COD reimbursement includes the correct conversion fee.
- Current multi-parcel, capacity, credit, privacy, audit, idempotency, notification, and QR-security guarantees remain intact.
- The generated OpenAPI contract and Pest tests demonstrate every public behavior.
