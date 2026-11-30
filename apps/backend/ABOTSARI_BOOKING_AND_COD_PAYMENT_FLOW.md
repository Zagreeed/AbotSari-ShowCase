# AbotSari Booking and COD Payment Flow Specification

> **2026-09-11 shopper delivery update:** Live Expo discovery and the five-step booking journey now connect to the existing acceptance/payment-gated API. Booking options, immutable submitted estimates (including later Deferred reimbursement estimates), unresolved-default Deferred restrictions, account-scoped operation lookup/atomic closure, private accepted-payment QR streaming, and bounded store-name search are implemented. Acceptance captures final prices separately from the submitted estimate. The implementation and verification record is [Shopper booking journey](../../knowledge/07-development/Shopper%20booking%20journey.md). Historical phase/gate notes below are not new production or TiDB verification claims.


## 1. Status, Purpose, and Authority

**Status:** Approved target policy; Phases 1-6 complete. Phase 7 runtime is implemented and locally verified but awaits its MySQL 8.4 concurrency gate. Phase 8 consolidation coverage and local SQLite/contract gates pass as of 2026-08-25, but Phase 8 remains open for the same final-candidate MySQL gate.

This document defines the approved future booking, payment, COD funding, adjustment, refund, dispute, receipt, and claim behavior for Walk-In, Pre-Scheduled, and On-Demand bookings.

It is a target specification plus the implemented Phase 1-6 baseline, not a complete description of later settlement behavior. Phase 4 provides payment-gated activation, booking QR decisions, exact obligations/allocations, deadlines/corrections, and pre-activation refund liabilities. Phase 5 adds allocation plans for partial/under/overpayment, confirmed-reference protection, refund settlement, actual-COD delta adjustments, evidence, and transition-scoped disputes. Phase 6 adds server-priced, method-locked, allocation-backed Deferred reimbursement. Current Laravel code, migrations, Pest tests, and `contracts/openapi.json` are authoritative for the running API. See [ABOTSARI_CURRENT_STATE_OF_LOGIC.md](ABOTSARI_CURRENT_STATE_OF_LOGIC.md) for the compatibility comparison and [ADR-0001](../../knowledge/06-decisions/ADR-0001-booking-acceptance-and-cod-payment-gating.md) for the accepted decision record.

The target preserves existing multi-parcel, capacity, parcel-credit, manual-verification, private-file, audit, notification, idempotency, Deferred-COD, and claim-security guarantees.

## 2. Canonical Terms

| Term | Meaning |
| --- | --- |
| Acceptance | Assigned owner decision recorded by `accepted_at`; it is not a persisted booking status. |
| `payment_required` | Persisted booking status after acceptance and before all activation obligations are confirmed. |
| Booking QR | Future 24-hour, single-use Walk-In acceptance credential; it exists before activation and is never a claim credential. |
| Claim QR | Post-receipt, short-lived, single-use parcel credential used for secure release. |
| Service fee | One booking-level amount for receiving, holding, and releasing 1-5 parcels; it uses one unsplit payment method. |
| COD principal | Amount payable to the courier for one COD parcel. |
| COD prefunding | Cash and/or digital COD principal confirmed before activation so the owner can pay the courier. |
| Deferred COD | Eligible On-Demand arrangement where the store pays the courier first and the shopper reimburses at claim. |
| Conversion fee | Half-up rounded fee charged only on digital COD principal that requires the store's physical cash liquidity. |
| Payment obligation | Immutable amount due for a specific purpose and, where applicable, parcel. |
| Payment attempt | Cash-due or submitted external-payment evidence with machine status `pending`, `cash_due`, `submitted`, `confirmed`, or `rejected`. |
| Payment allocation | Immutable assignment of confirmed money from one attempt to one compatible obligation. |
| Partial satisfaction | Derived sum of confirmed allocations compared with the obligation amount; never a payment-attempt status. |
| Adjustment | Immutable revision and resolution record for COD mismatch, shortfall, overpayment, or refund. |
| Dispute | Immutable evidence trail that freezes only the affected transition until documented Administrator resolution. |

The UI may label `submitted` as **For verification** and `confirmed` as **Paid**. Machine/API terminology remains `submitted` and `confirmed`.

## 3. Authoritative Booking Transitions

### 3.1 Canonical state machine

```text
pending -> payment_required -> active -> completed
        -> declined
        -> cancelled
        -> expired

payment_required -> cancelled (reason/event: payment_expired)
active -> expired (when every unreceived parcel reservation expires)
```

`accepted` and `payment_expired` are not persisted booking statuses. Acceptance is represented by `accepted_at` plus acceptance evidence. Payment deadline failure is represented by `cancelled` plus a `payment_expired` reason/event.

### 3.2 Transition table

| From | Trigger | To | Required effects |
| --- | --- | --- | --- |
| none | Shopper creates any booking | `pending` | Persist 1-5 immutable parcel entries and advisory pricing. A Walk-In booking receives a 24-hour booking QR. An On-Demand booking receives a ten-minute response deadline. |
| `pending` | Assigned owner declines | `declined` | Record reason/actor/time, invalidate any booking QR, notify shopper, and retain evidence. |
| `pending` | Request/Walk-In credential deadline elapses unanswered | `expired` | Invalidate credential, record expiry event, notify shopper, and create no capacity/credit reservation. |
| `pending` | Assigned owner accepts | `payment_required` | Record `accepted_at`; invalidate Walk-In booking QR; recheck eligibility; snapshot terms, rate, receiving account/QR, and obligations; reserve capacity and parcel-credit availability; set 30-minute payment deadline. A booking with no activation obligation — an all-Deferred On-Demand booking — continues straight to `active` in the same transaction, with no payment deadline. |
| `payment_required` | Every activation obligation confirmed | `active` | Record activation event/time and start the existing booking-type delivery reservation clocks. |
| `payment_required` | Shopper cancels while eligible | `cancelled` | Release capacity/credit reservations; create refunds required by policy; preserve attempts and allocations. |
| `payment_required` | Payment deadline/correction window fails | `cancelled` | Record `payment_expired` reason/event, release reservations, create required refunds, and notify both parties. |
| `active` | All parcels terminal and at least one claimed | `completed` | Preserve independent parcel outcomes and release remaining counters/reservations exactly once. |
| `active` | Every parcel becomes unreceived/terminal without a claim | `expired` | Preserve existing unreceived-reservation expiry meaning and release reservations. |

### 3.3 Separate clocks

| Clock | Applies | Starts | Ends/pauses |
| --- | --- | --- | --- |
| Walk-In booking QR | Walk-In pending request | Booking creation | 24 hours, first successful decision, or invalidation |
| On-Demand response | On-Demand pending request | Booking creation | 10 minutes or owner decision |
| Payment deadline | Every accepted booking | Acceptance | 30 minutes, activation, cancellation, or a valid digital submission pause |
| Correction window | One rejected digital submission | First rejection | 15 minutes, corrected submission, or cancellation |
| Delivery reservation | Existing booking-type policy | Activation | Existing receipt/reservation rules; On-Demand remains two hours |
| Claim QR | Received parcel | Credential issue | Existing 10-minute, regeneration, and single-use rules |

## 4. Authoritative Payment Obligations

### 4.1 Obligation table

| Obligation | Scope | Timing gate | Method rule | Conversion fee |
| --- | --- | --- | --- | --- |
| Service fee | One per booking | Confirmed before activation, except on an all-Deferred On-Demand booking, where it is confirmed at claim | One unsplit cash, GCash, or Maya method; On-Demand is restricted to GCash or Maya unless every COD parcel is Deferred, when it must be cash | Never |
| Non-deferred COD principal | One per COD parcel | Every cash/digital portion confirmed before activation | Selected independently per parcel; full cash, full digital, or supported mixed funding. On-Demand is restricted to full digital, because the shopper is away from the store for the whole payment window | Only on the digital portion |
| COD conversion fee | One per digital COD portion | Confirmed before activation | Same compatible digital method/receiver as its principal allocation | Rate is 0-5%, default 2%, half-up rounding |
| Deferred-COD principal reimbursement | One per eligible parcel | Confirmed before claim/release, not before activation | Full cash or full digital in the first implementation | Digital reimbursement only |
| Deferred-COD premium | One per eligible parcel | Confirmed before claim/release, alongside the principal | Same method as the reimbursement it accompanies | Never; the premium is charged on the principal, not on a fee |
| Deferred conversion fee | One per digital reimbursement | Confirmed before claim/release | Same acceptance-snapshotted digital method/receiver as principal | Acceptance-time rate applied to principal only; cash is fee-free |
| Adjustment shortfall/refund | Affected parcel/obligation | Resolved before blocked receipt/transition continues | Explicit new obligation or refund record | Recalculated only for revised digital COD principal |

Mixed COD prefunding is supported. Mixed cash/digital Deferred-COD reimbursement is deferred and must not be silently approximated.

**On-Demand is paid online before activation, unless nothing is owed before activation.** The booking type exists for a shopper who is already away from home when a courier calls, so no cash can reach the counter inside the 30-minute payment window. A non-deferred On-Demand COD parcel must therefore be fully digitally prefunded, and the service fee is restricted to GCash or Maya.

**Pre-Scheduled is paid online before activation, with no exception.** It is requested remotely and the shopper does not control when the store accepts, so the 30-minute window opens at a moment they cannot plan a counter visit around. The service fee is GCash or Maya and COD funding is `digital`; cash and mixed funding belong to Walk-In.

The On-Demand exception is a booking whose every COD parcel is Deferred. There the store fronts the courier and nothing is due until the shopper is physically at the counter, so no payment window exists to miss — and requiring an online fee would contradict the premise of Deferred COD, which is that the shopper has no online money right now. Such a booking must use a cash service fee, settles it at claim alongside the principal and premium, and activates on acceptance alone. `App\Services\StoreEligibilityService::evaluate()` enforces both directions for discovery, quote, creation and acceptance alike, reporting `on_demand_service_fee_cash_unsupported`, `on_demand_deferred_service_fee_must_be_cash` and `on_demand_cash_cod_funding_unsupported`; creation surfaces all three as `ON_DEMAND_CASH_UNSUPPORTED`. `Booking::settlesAtClaim()` is the derived predicate the rest of the code reads.

**The Deferred-COD premium** is the store's compensation for releasing its own physical cash to the courier and carrying the risk until claim. It is an Administrator-bounded 0-5% per-store rate (`store_settings.deferred_cod_premium_rate`, default 0), snapshotted at acceptance onto the Deferred-COD record, and charged on the principal for **every** reimbursement method. It is distinct from the conversion fee, which prices the store's wallet liquidity and therefore applies to digital reimbursement only. It is always its own obligation and allocation, never folded into the principal.

### 4.2 Activation rule

A booking becomes `active` only when all of the following are true:

1. The assigned owner accepted it and `accepted_at` is present.
2. The booking-level service fee is confirmed.
3. Every non-deferred COD cash portion is owner-confirmed.
4. Every non-deferred COD digital principal and conversion-fee obligation is covered by confirmed immutable allocations.
5. No affected obligation, adjustment, or transition is disputed or frozen.
6. The booking remains otherwise eligible and its capacity/credit reservations remain valid.

For a Deferred-COD parcel, only the service fee is activation-gated. Its principal reimbursement and digital conversion fee remain claim-gated.

**An On-Demand booking whose every COD parcel is Deferred has no activation obligation at all.** Its service fee is cash at the claim, so rule 2 is satisfied vacuously and acceptance activates the booking in the same transaction. The shopper never passes through `payment_required`, no payment deadline is set, and the reimbursement is restricted to cash so that one counter payment settles the service fee, the principal and the premium together. A single prefunded parcel beside the Deferred one cancels this: that booking keeps an online service fee and the ordinary payment gate.

### 4.3 Compatible combined transfers and allocations

One external transfer may cover the service fee and multiple parcel obligations only when the method, provider, receiving store, acceptance-time account snapshot, and currency are compatible. Confirmation creates immutable allocations whose sum cannot exceed the confirmed amount.

- Allocations identify the exact booking-level or parcel-level obligation satisfied.
- A later overpayment never silently pays another obligation.
- Rejected attempts remain immutable and receive no confirmed allocation.
- A reference already confirmed for the same receiving store and provider cannot be confirmed again.
- A resubmission creates a new attempt rather than rewriting the rejected attempt.

## 5. Conversion, Snapshot, and Privacy Policy

### 5.1 Conversion calculation

```text
conversion_fee_centavos = half_up(digital_cod_portion_centavos * rate_percent / 100)
```

The rate is Administrator-governed from 0% through 5%, inclusive, with a 2% default. Currency calculations use integer centavos or fixed decimal arithmetic, never binary floating point.

The conversion fee:

- applies only to digital GCash/Maya COD principal;
- never applies to the booking service fee;
- never applies to cash COD principal;
- never applies to a prepaid parcel;
- applies to digital Deferred-COD reimbursement because the store previously released physical cash;
- is recomputed only through an approved adjustment when actual COD differs.

### 5.2 Acceptance-time snapshots

Acceptance immutably snapshots:

- booking and parcel service-fee terms;
- full COD principal and selected per-parcel funding portions;
- conversion rate and calculated fee;
- Deferred-COD eligibility/maximum where applicable;
- accepted store terms/version;
- the selected receiving provider, encrypted account identifier, and encrypted QR/payment instructions;
- masked display value used in non-private representations.

Later store setting, account, QR, rate, or terms changes do not alter an accepted booking.

### 5.3 Visibility

Full snapshotted receiving instructions are visible only to the booking shopper and assigned owner after authorization. Public discovery, unrelated shoppers/owners, ordinary Administrator lists, notifications, audit summaries, logs, and analytics show masked identifiers only. Wallet PINs, OTPs, reusable secrets, and raw private-file paths are never stored or logged.

## 6. Deadline and Manual-Review Policy

1. Every acceptance starts a 30-minute payment deadline.
2. Cash must be physically received and owner-confirmed before the deadline.
3. A syntactically and contextually valid digital submission made before the deadline pauses expiry for that submitted attempt while the assigned owner reviews it.
4. A missing file alone does not make a valid reference invalid when the approved method permits reference-only evidence; required evidence rules remain method-specific.
5. Confirmation satisfies only the attempt's immutable allocations and may trigger activation when all obligations are satisfied.
6. The first rejection records a reason and opens one 15-minute correction window.
7. A corrected submission pauses that correction window during owner review.
8. A second rejection, no corrected submission, or unresolved cash obligation cancels the booking with `payment_expired` evidence. No second correction window exists.
9. Review latency after a timely valid submission does not penalize the shopper, but fraud, wrong receiver, duplicate reference, malformed allocation, or disputed evidence cannot activate the booking.

## 7. Booking-Type Flows

### 7.1 Walk-In

1. Shopper creates a pending booking and receives a 24-hour booking QR.
2. Shopper presents the booking QR at the assigned store.
3. Owner scan resolves only that store's pending booking and reveals the minimum data needed for a decision.
4. Accept or decline consumes/invalidate the credential. Replay and wrong-store scans fail safely.
5. Acceptance moves the booking to `payment_required`, creates the snapshots/obligations, and reserves capacity/credit availability.
6. Shopper provides cash and/or submits compatible digital payment evidence.
7. Owner confirms obligations; complete satisfaction activates the booking.
8. Courier delivery, receipt proof, claim credential, QR verification, release, and completion follow the existing secure parcel flow.

The booking QR never releases a parcel and never becomes the post-receipt claim QR.

### 7.2 Pre-Scheduled

1. Shopper submits a pending request with future parcel schedules and advisory pricing.
2. No final payment instruction or collection occurs before acceptance.
3. Owner accepts or declines after reviewing eligibility, schedule, funding, capacity, and credits.
4. Acceptance creates final snapshots, reserves availability, and starts the 30-minute payment deadline.
5. Complete confirmed activation obligations move the booking to `active` and start the existing scheduled-delivery reservation clocks.
6. Each parcel then follows its independent receipt, expiry, claim, and completion flow.

### 7.3 On-Demand prefunded

1. Shopper submits one-store urgent request, paying the service fee through GCash or Maya, and independently coordinates courier redirection.
2. Owner must respond within the existing ten-minute window.
3. Acceptance ends the response clock, creates final snapshots/obligations, reserves availability, and starts the separate 30-minute payment window. Prefunding is digital: the shopper is away from the store for the whole window.
4. Complete confirmed prefunding activates the booking and starts the existing two-hour delivery reservation.
5. Receipt remains blocked by unresolved actual-COD mismatch, adjustment, or dispute.

### 7.4 On-Demand Deferred COD

1. Eligibility requires an On-Demand COD parcel, enabled store setting, snapshotted maximum, and no unresolved shopper Deferred-COD default.
2. When every COD parcel on the booking is Deferred, the service fee is cash and claim-gated, and owner acceptance activates the booking directly: nothing is owed before activation, so no payment window opens and the parcel is ready for pickup at once. Otherwise acceptance moves the booking to `payment_required` and the online service fee must be confirmed before activation. Deferred principal is never prefunded.
3. Store pays the courier, records the existing `paid_by_store` transition, and the reimbursement remains claim-gated.
4. Cash reimbursement has no conversion fee. Full digital reimbursement includes the snapshotted conversion fee. Both owe the snapshotted Deferred-COD premium, as a separate obligation.
5. A claim-settled booking reimburses in cash only, and that one counter payment also carries its claim-staged service fee. A digital reference cannot allocate a cash obligation, so offering both methods there would strand the fee.
6. Claim/release remains blocked until reimbursement obligations are confirmed. A booking that ends with nothing ever claimed voids its outstanding claim-stage obligations rather than leaving a debt with no counter left to pay it at.
7. An unresolved default blocks new Deferred-COD requests only; ordinary prefunded or prepaid bookings remain allowed.

## 8. COD Mismatch, Underpayment, and Overpayment

### 8.1 Actual COD mismatch

The owner compares the courier-presented COD to the accepted snapshot before receipt. A mismatch blocks receipt.

1. Owner records actual amount, evidence, and proposed revised cash/digital portions.
2. Backend authoritatively recalculates principal and any digital conversion fee.
3. Shopper approves or disputes the revision.
4. A higher amount creates an outstanding shortfall obligation; a lower amount creates a refund/adjustment.
5. Receipt remains blocked until all revised amounts and refunds are resolved or an Administrator-authorized dispute resolution permits the transition.

### 8.2 Underpayment

Underpayment leaves an explicit outstanding balance. A later confirmed attempt reduces only the obligations in its immutable allocations. It does not activate the booking or unblock receipt until the relevant obligations are fully satisfied.

### 8.3 Overpayment

Overpayment creates a refund/adjustment record. Excess value never silently pays another parcel, service fee, Deferred reimbursement, or future booking.

## 9. Cancellation, Refund, Courier-Refusal, and Dispute Policy

| Situation | Approved result |
| --- | --- |
| Service fee before activation | Refundable on cancellation/payment expiry. |
| Service fee after activation | Non-refundable. |
| COD principal before courier payment | Refundable. |
| Conversion fee before courier payment | Refundable. |
| Courier refuses before payment | Apply the activation boundary to service fee; refund COD principal and conversion fee because courier payment did not occur. |
| Courier payment completed | Conversion fee retained. Principal refundable only if courier transaction is reversed and the store confirms recovery. |
| Unresolved shortfall/refund | Keep the affected transition blocked. |
| Dispute | Preserve immutable evidence, freeze only the affected transition, and require documented Administrator resolution without automatic liability assignment. |

Refunds and adjustments are separate obligations/records and must be auditable. They do not rewrite confirmed attempts or allocations.

## 10. Authoritative Examples

Assume a PHP 30.00 service fee and 2% conversion rate unless stated otherwise.

### 10.1 Prepaid

```text
Service fee paid through GCash                 PHP   30.00
COD principal                                  PHP    0.00
Conversion fee                                 PHP    0.00
Total digital                                  PHP   30.00
```

### 10.2 Full-cash COD

```text
Service fee paid in cash                       PHP   30.00
Cash COD principal                             PHP 1,000.00
Conversion fee                                 PHP    0.00
Total cash                                     PHP 1,030.00
```

### 10.3 Full-digital COD

```text
Service fee                                    PHP   30.00
Digital COD principal                          PHP 1,000.00
Conversion fee: PHP 1,000.00 x 2%              PHP   20.00
Total digital                                  PHP 1,050.00
```

### 10.4 Mixed COD prefunding

```text
Service fee paid through GCash                 PHP   30.00
Digital COD principal                          PHP  600.00
Conversion fee: PHP 600.00 x 2%                PHP   12.00
Digital transfer                               PHP  642.00
Cash COD principal                             PHP  400.00
Total value                                    PHP 1,042.00
```

### 10.5 Multi-parcel combined transfer

```text
Booking service fee allocation                 PHP   45.00
Parcel A digital COD allocation                PHP  600.00
Parcel A conversion allocation                 PHP   12.00
Parcel B digital COD allocation                PHP  400.00
Parcel B conversion allocation                 PHP    8.00
One compatible GCash transfer                  PHP 1,065.00
```

The confirmation produces five immutable allocations. It is not one undifferentiated paid amount.

### 10.6 Cash Deferred reimbursement

```text
Service fee confirmed before activation        separate obligation
Store-paid COD principal                       PHP  800.00
Cash reimbursement at claim                    PHP  800.00
Conversion fee                                 PHP    0.00
```

### 10.7 Digital Deferred reimbursement

```text
Service fee confirmed before activation        separate obligation
Digital reimbursement principal                PHP  800.00
Conversion fee: PHP 800.00 x 2%                PHP   16.00
Total digital reimbursement                    PHP  816.00
```

## 11. Given/When/Then Acceptance Cases

### 11.1 Walk-In acceptance credential

- **Given** an unused booking QR for a pending Walk-In booking, **when** the assigned owner accepts within 24 hours, **then** `accepted_at` is recorded, the QR is invalidated, availability is reserved, and status becomes `payment_required`.
- **Given** an expired, replayed, wrong-store, or already-decided booking QR, **when** it is scanned, **then** the request fails without revealing unrelated booking data or changing state.
- **Given** a booking QR was consumed, **when** the parcel is later received, **then** a new claim QR is issued under the existing claim rules and has no credential relationship to the booking QR.

### 11.2 Deadline, review, rejection, and correction

- **Given** an accepted booking with no valid payment activity, **when** 30 minutes elapse, **then** it is cancelled with `payment_expired` evidence and reservations are released.
- **Given** a valid digital submission before the deadline, **when** review passes the original deadline, **then** expiry remains paused until decision.
- **Given** the first rejection, **when** the shopper corrects within 15 minutes, **then** review may continue; **when** no correction arrives or the corrected attempt is rejected, **then** cancellation occurs with no second window.
- **Given** a cash obligation, **when** the deadline elapses before owner confirmation, **then** a claim of payment without confirmation does not pause expiry.

### 11.3 Reservations and activation clocks

- **Given** owner acceptance, **when** the transaction commits, **then** capacity and credit availability are reserved but no credit ledger debit occurs.
- **Given** payment cancellation or expiry, **when** it commits, **then** those reservations release exactly once.
- **Given** complete activation obligations, **when** activation commits, **then** delivery reservation clocks begin; elapsed acceptance/payment-review time is not subtracted.

### 11.4 Mismatch, payment variance, cancellation, and refusal

- **Given** lower actual COD, **when** owner records it, **then** receipt blocks until shopper approval and refund/adjustment resolution.
- **Given** higher actual COD, **when** owner records it, **then** receipt blocks until shopper approval and confirmed shortfall.
- **Given** underpayment, **when** another payment is confirmed, **then** only explicit allocations reduce the outstanding balance.
- **Given** overpayment, **when** confirmed, **then** a refund/adjustment is created and excess cannot pay another obligation.
- **Given** cancellation before activation, **then** service fee is refundable; **given** cancellation after activation, **then** it is not.
- **Given** courier refusal before courier payment, **then** COD principal and conversion fee are refundable; **given** payment occurred, **then** the post-payment recovery rule applies.

### 11.5 Snapshots, privacy, references, disputes, and defaults

- **Given** store settings change after acceptance, **when** either party views or pays the booking, **then** acceptance-time terms, rate, and receiving instructions remain authoritative.
- **Given** an unauthorized actor, **when** requesting a full wallet identifier, QR image, proof, or snapshot, **then** access is denied or the representation is masked.
- **Given** a confirmed reference for the same store/provider, **when** another attempt tries to confirm it, **then** duplicate confirmation is rejected and audited.
- **Given** a dispute with evidence, **when** it affects activation, receipt, refund, or release, **then** the affected transition freezes until documented Administrator resolution.
- **Given** an unresolved Deferred-COD default, **when** the shopper requests Deferred COD, **then** it is blocked; **when** the shopper creates a prepaid or prefunded booking, **then** the default alone does not block it.

## 12. Audit and Security Requirements

Audit at minimum: booking QR issue/scan/expiry/invalidation/replay; acceptance; snapshot creation; reservation/release; payment-required and activation; deadline pause/resume/expiry; payment submit/confirm/reject; correction window; allocations; duplicate reference rejection; COD mismatch; adjustment approval/resolution; underpayment; overpayment/refund; courier refusal/payment/reversal/recovery; dispute evidence/freeze/resolution; Deferred default/recovery; receipt; claim verification; release.

Every critical transition is idempotent, authorized, transactional, and row-locked where concurrency can change money, reservations, credits, custody, credentials, or release. Notifications are emitted after commit and delivery failure never rolls back domain state.

## 13. Implementation Boundary

Phases 1-6 are complete. Phase 7's runtime, migration, contract, and SQLite verification are implemented, but Phase 7 remains formally open until its MySQL 8.4 concurrency gate passes. Phase 8 now has consolidated all-booking-type, proof-submission, and same-parcel claim-race coverage plus green local SQLite, Pint, syntax, and no-diff contract gates; it also remains open until that race passes in the final-candidate MySQL 8.4 workflow. Courier settlement is parcel-scoped, server-derived, append-only, privacy-safe, and rechecked at receipt and claim. Each public API phase must update implementation, validation, authorization, Resources, Pest feature tests, `contracts/openapi.json`, and relevant knowledge notes together.

Phases 4-6 did not scaffold mobile code. The public contract now includes booking QR retrieval/preview, allocation-aware payment submission and cash confirmation, payment obligations and variance state, owner-recorded refunds, actual-COD adjustments, participant evidence/disputes, administrator resolution, receiver instructions, Deferred reimbursement breakdowns, and derived allowed actions.
