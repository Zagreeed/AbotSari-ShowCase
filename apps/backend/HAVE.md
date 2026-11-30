# What the AbotSari Backend Can Do

This document is a human-readable inventory of the functionality that currently exists in the AbotSari Laravel backend.

It describes implemented API routes, actions, validation, authorization, database behavior, scheduled work, and Pest-tested flows. It is not a wish list. The booking-type verification specification describes the intended product flow; this document focuses on the behavior that is currently present in the backend.

All application endpoints are versioned under `/api/v1`. Shopper and Store Owner access uses Laravel Sanctum bearer tokens. Administrator access uses a separate protected authentication flow.

## User roles

The backend recognizes three roles:

- Shopper
- Store Owner
- Administrator

It applies role and record-level authorization so that users can access only the accounts, bookings, stores, parcels, payment evidence, documents, disputes, and other private records that belong to them or that they are authorized to manage.

## Authentication and account management

The backend can:

- Register a Shopper account.
- Register a Store Owner account.
- Log a Shopper or Store Owner in and issue a Sanctum access token.
- Log out the current access token.
- Log out all access tokens belonging to an account.
- Require both an email address and mobile number during registration.
- Send and verify a six-digit email contact-verification code.
- Resend a verification code with rate limiting.
- Prevent access to normal application features until the email address is verified.
- Start a password-reset flow without revealing whether an email address exists.
- Reset a password through the supported reset flow.
- Return the authenticated user's profile.
- Update allowed profile information.
- Deactivate an account when it has no active obligations.
- Refuse account deactivation when active bookings or payment obligations still exist.
- Register a mobile device and its push token without returning or logging the token.
- Restore a matching previously removed device registration or atomically transfer a known physical token to the newly authenticated account while revoking the old linked session and detaching historical delivery ownership.
- Remove an owned device and revoke its linked access token.
- Rate-limit repeated registration, login, verification, password-reset, and other sensitive requests.
- Reject inactive accounts from protected application operations.

## Administrator authentication

The backend has a separate Administrator authentication flow. It can:

- Accept Administrator credentials.
- Require a second OTP verification step.
- Rate-limit Administrator login and OTP attempts.
- Return the authenticated Administrator profile.
- Log an Administrator out.
- Keep Administrator-only routes separate from ordinary Shopper and Store Owner routes.

## Store Owner application and approval

A Store Owner can apply to operate a store. The backend can:

- Create one store application for an owner.
- Save and update an application while it is in an editable state.
- Validate store identity, address, city, coordinates, and other application information.
- Upload, replace, download, and delete private application documents.
- Require a business permit, government ID, barangay clearance, and store photo before submission.
- Accept JPEG, PNG, or PDF official documents and a JPEG, PNG, or WebP store photo, subject to the configured size rules.
- Keep private document paths and files hidden from unrelated users.
- Submit a complete application for Administrator review.
- Withdraw a submitted application back to a draft state where allowed.
- Preserve audit evidence for application changes.
- Clean up private files safely when an upload or database operation fails.

An Administrator can:

- List and inspect store applications.
- Privately view supporting documents.
- Approve an application.
- Reject an application.
- Request changes from the applicant.
- Create the approved store state through the review workflow.

## Store management

An approved Store Owner can:

- View the store profile they own.
- Update safe public profile fields.
- View and replace store settings atomically.
- Configure the base service fee and small- and medium-parcel add-on fees within platform limits.
- Configure maximum parcel capacity.
- Configure operating and booking availability settings supported by the store model.
- Enable or disable supported payment methods.
- Configure GCash and Maya receiving information used for manual payments.
- Configure cash and digital COD prefunding support.
- Configure the maximum digitally funded COD amount.
- Enable or disable Deferred COD and set its maximum coverage.
- View current capacity, reserved capacity, held parcels, and booking availability.

Sensitive store fields cannot be changed through the ordinary profile-update endpoint. Payment receiving details are kept private and are masked outside the assigned booking participants.

An Administrator can:

- List stores and inspect store details.
- Deactivate a store listing.
- Reactivate an eligible store listing.

## Store discovery and availability

Verified users can:

- List active, approved, bookable stores.
- Search and filter available stores through the supported discovery parameters.
- View a public store profile without receiving private owner or application data.
- Check a store's booking availability for a payment method and booking type.
- See whether capacity or parcel-credit availability prevents a booking.
- View a store's public ratings.
- Request a server-calculated booking quote before creating a booking.

The eligibility checks are shared across discovery, quoting, booking creation, and Store Owner acceptance. This reduces the chance that a store appears available in one part of the API but is rejected under different rules in another part.

## Parcel-credit commercial access

The current commercial-access model uses non-expiring parcel credits rather than a time-based subscription.

The backend can:

- Publish active credit plans to verified users.
- Let a Store Owner view the store's current credit balance and access status.
- Let a Store Owner submit a credit purchase with private payment proof.
- Keep a submitted purchase pending without granting credits immediately.
- Let an Administrator list, confirm, or reject credit purchases.
- Add credits exactly once when an Administrator confirms a purchase.
- Keep an immutable credit-ledger history.
- Reserve credit availability when a booking is accepted.
- Consume one credit for each parcel actually received.
- Avoid double-debiting a parcel credit when a receipt request is retried.
- Release reserved availability when a booking is declined, cancelled, or expires.
- Prevent discovery, quotes, booking creation, or acceptance when the store lacks enough available credits.
- Allow an Administrator to create, update, activate, and deactivate credit plans.

## Booking quotes and pricing

The backend calculates prices on the server. It does not trust client-supplied totals.

It can:

- Quote a booking for one to five parcels.
- Support small and medium parcel sizes.
- Apply the store's base service fee to the parcel with the highest applicable add-on.
- Apply size add-on fees to the remaining parcels.
- Return a combined booking service fee and per-parcel allocations.
- Calculate COD principal, digitally funded COD, cash-funded COD, conversion fees, and expected totals separately.
- Apply the configured COD cash-conversion rate with money-safe rounding.
- Reject unsupported payment methods, COD funding modes, digital providers, Deferred COD requests, full stores, and stores without enough credits.
- Snapshot accepted prices and payment instructions so later store-setting changes do not rewrite an existing booking.

## Creating bookings

A Shopper can create these booking types:

- Walk-In
- Pre-Scheduled
- On-Demand

Each booking can contain between one and five parcels. For every parcel, the backend can retain its courier name, tracking number, description, size, COD status, COD amount, funding method, scheduled time when applicable, allocated service fee, and payment breakdown.

The backend can:

- Validate that only a Shopper creates a booking.
- Require an idempotency key so a safe retry does not create a duplicate booking.
- Reject reuse of an idempotency key with a different request payload.
- Require acceptance of the current booking terms version.
- Require a future timestamp with an explicit timezone offset for Pre-Scheduled parcels.
- Reject a scheduled timestamp for booking types that do not use it.
- Require a positive COD amount for a COD parcel.
- Reject a COD amount on a non-COD parcel.
- Support no COD funding, cash funding, digital funding, and mixed funding where the selected store permits them.
- Keep service-fee payment separate from every parcel's COD obligation.
- Restrict Deferred COD to eligible On-Demand COD parcels within the store's configured limit.
- Start every current workflow booking in `pending` status.
- Give an On-Demand request a ten-minute Store Owner response deadline.
- Issue a separate 24-hour, single-use booking QR for a Walk-In booking.
- Notify the Shopper and Store Owner when the booking is created.

## Store Owner booking decisions

A Store Owner can:

- List only bookings assigned to their store.
- View complete details for an assigned booking.
- Preview a Walk-In booking by scanning its booking QR.
- Accept a valid pending booking.
- Decline a valid pending booking and record a reason.
- Accept or decline a Walk-In booking through its separate booking-QR flow.

On acceptance, the backend can:

- Recheck store activity, capacity, parcel credits, payment methods, and Deferred COD eligibility under a database lock.
- Snapshot pricing, terms, conversion settings, and the selected receiving account.
- Reserve parcel capacity and credit availability.
- Record the acceptance time.
- Create the exact payment obligations needed for activation.
- Move the booking to `payment_required` rather than treating acceptance as payment.
- Give the booking a 30-minute payment deadline.
- Invalidate the Walk-In booking QR after a decision.
- Notify the Shopper of the decision.

On decline, it can record the outcome, invalidate applicable credentials, release reservations, prevent later receipt or claim actions, and notify the Shopper.

## Booking lifecycle and monitoring

The current booking statuses are:

- `pending`
- `payment_required`
- `active`
- `completed`
- `declined`
- `cancelled`
- `expired`

The parcel has its own status so a multi-parcel booking can track each parcel as pending, received, claimed, or expired.

The backend can:

- Let a Shopper list and filter their own bookings.
- Let a Shopper view one owned booking.
- Hide a booking from unrelated Shoppers and unrelated Store Owners.
- Return the parcels belonging to a booking.
- Return a chronological booking timeline.
- Record auditable state-change events.
- Cancel a booking under the currently allowed rules and retain the reason.
- Create refund obligations when cancellation requires repayment of confirmed funds.
- Automatically expire unanswered On-Demand requests.
- Automatically cancel unpaid payment-required bookings when their deadline passes.
- Expire eligible active delivery reservations without expiring a parcel that has already been received.
- Release capacity and credit reservations during terminal transitions.
- Begin delivery reservation clocks only after payment obligations are satisfied and the booking becomes active.
- Run booking-expiration processing every minute without overlapping itself.

## Manual payments

AbotSari does not contain a built-in GCash or Maya payment gateway. Digital money moves directly between the Shopper and Store Owner, and the backend records and controls the manual verification process.

The backend can:

- Create explicit payment obligations for service fees, COD principal, COD conversion fees, Deferred COD reimbursement, refunds, and adjustments.
- Mark whether an obligation is due at activation, claim, or adjustment resolution.
- Let a Shopper view the obligations for their booking.
- Let a Shopper submit an external GCash or Maya payment reference and private proof.
- Let the assigned Store Owner list and inspect submitted payment references.
- Let the Store Owner privately view proof.
- Let the Store Owner confirm or reject a submitted payment.
- Let the Store Owner confirm cash received against specific obligations.
- Support partial payments and later settlement of the remaining amount.
- Support one transfer allocated explicitly across compatible obligations and multiple parcels.
- Keep payment allocations immutable after confirmation.
- Prevent a confirmed external reference from being reused for the same store and provider.
- Give the Shopper one correction window after the first rejected digital submission.
- Pause payment expiry while a timely digital submission is waiting for Store Owner review.
- Cancel the booking after a missed correction window or a second rejection when the rules require cancellation.
- Activate a booking only after all activation-stage obligations are satisfied and no blocking dispute remains.
- Record payment history without confusing the service fee with COD principal or Deferred COD reimbursement.
- Protect raw receiving-account data and payment evidence from unrelated actors.

## Adjustments, underpayments, overpayments, and refunds

The backend can:

- Let a Store Owner propose an actual COD adjustment when the courier amount differs from the booking snapshot.
- Require the Shopper to approve the revised COD portions.
- Record COD increases, COD decreases, underpayments, overpayments, refunds, and courier-refusal adjustments.
- Keep receipt blocked until a required COD adjustment is approved and financially reconciled.
- Create a new obligation for a genuine shortfall.
- Create an outbound refund obligation for an overpayment instead of silently applying extra money elsewhere.
- Let the Store Owner record partial or full refund settlement.
- Keep activation, receipt, refund, or release blocked when an unresolved adjustment or dispute affects that transition.

## Payment disputes

The backend can:

- Let the booking Shopper open a payment dispute.
- Let the assigned Store Owner open a payment dispute.
- Attach additional private evidence to a dispute.
- Restrict evidence access to authorized booking participants and Administrators.
- Freeze the affected booking transition while the dispute is open.
- Let an Administrator resolve the dispute with documented notes.
- Let the Administrator approve an adjustment, cancel an adjustment, or resolve the dispute without changing the adjustment.
- Resume an otherwise eligible activation after its blocking dispute is resolved.

## Parcel receipt

For an active booking, the assigned Store Owner can:

- List parcels associated with their store's bookings.
- Record the courier settlement required before receipt for a COD parcel.
- Upload a private receipt photo.
- Replace the receipt photo through the authorized endpoint.
- Mark the correct parcel as received.

When a parcel is received, the backend can atomically:

- Validate the booking and parcel state.
- Validate that payment, courier-settlement, adjustment, and dispute prerequisites are satisfied.
- Store the receipt photo privately.
- Record who received the parcel and when.
- Move the parcel to `received`.
- Increase the store's held-parcel count.
- Reduce reserved capacity.
- Debit exactly one parcel credit.
- Issue the parcel's claim credential.
- Create the ready-for-pickup notification and audit history.

Retries and concurrent final-capacity operations are designed to avoid duplicate receipts, duplicate ledger debits, or capacity overflow.

## Courier settlement

The courier is not an authenticated AbotSari user and the backend does not contact or redirect a courier automatically. The Shopper or Store Owner handles courier communication outside the app.

The backend can record what happened at the store:

- Record the exact COD amount paid to the courier.
- Derive whether the money came from cash prefunding, digital prefunding, mixed prefunding, or Store Owner Deferred COD.
- Refuse client attempts to set server-owned settlement fields.
- Require an approved and reconciled adjustment when the actual COD differs from the accepted snapshot.
- Record courier refusal.
- Record reversal of a courier payment.
- Record recovery of principal by the Store Owner.
- Preserve a chronological settlement-event history.
- Accept private evidence for supported settlement events.
- Show participant-safe settlement details and only the actions currently allowed by the state.
- Expire only the affected parcel after a valid refusal rather than incorrectly terminating unrelated parcels in the same booking.
- Create the correct refund obligations around refusal, reversal, and recovery.
- Retain the conversion fee after courier payment while delaying principal refund until reversal and recovery are confirmed.

## Deferred COD

Deferred COD is implemented for eligible On-Demand COD parcels. It allows the Store Owner to pay the courier first and the Shopper to reimburse the Store Owner before parcel release.

The backend can:

- Check that the store enabled Deferred COD.
- Check the store's snapshotted maximum coverage.
- Reject Deferred COD for a non-COD parcel, unsupported booking type, disabled store setting, or amount above the limit.
- Create one Deferred COD record for the eligible parcel.
- Let the Store Owner mark the courier amount as paid by the store.
- Require the paid-by-store state before receipt where applicable.
- Let the Shopper submit a reimbursement reference.
- Let the Store Owner confirm the reimbursement.
- Support cash or digital reimbursement according to the accepted snapshot.
- Add the conversion fee to digitally reimbursed principal.
- Block claim completion while reimbursement remains outstanding.
- Mark an overdue reimbursement as defaulted.
- Block only new Deferred COD requests for a Shopper with an unresolved default.
- Continue allowing that Shopper to use ordinary prepaid or prefunded bookings.
- Remove the future Deferred COD restriction when the defaulted reimbursement is later recovered, while retaining the historical default and recovery evidence.
- Cancel an unnecessary reimbursement obligation when a courier payment is reversed and recovered.
- Let a Store Owner list and inspect Deferred COD records assigned to the store.

Mixed Deferred COD reimbursement is not part of the current implementation.

## Claim QR and parcel release

The claim QR is separate from the Walk-In booking QR.

The backend can:

- Issue a unique opaque claim credential only after the parcel is received.
- Give a claim credential a ten-minute lifetime.
- Let the Shopper view the active claim QR for an owned received parcel.
- Regenerate the claim credential up to five times in a rolling hour.
- Invalidate older active credentials when a new one is generated.
- Let the assigned Store Owner scan and verify a claim QR.
- Return a generic invalid result for malformed or wrong-store credentials without leaking booking information.
- Reject expired, invalidated, reused, wrong-booking, wrong-store, pre-receipt, and terminal-state credentials.
- Create a separate two-minute claim verification after a successful scan.
- Report release eligibility separately from QR validity.
- Block release when a payment, reimbursement, courier settlement, adjustment, or dispute remains unresolved.
- Complete the handover only through a valid, unexpired verification.
- Consume the claim credential and prevent a second release.
- Mark the parcel claimed.
- Complete the booking after all of its parcels reach a terminal successful state.
- Release held capacity and record earnings, transaction history, notifications, and audit evidence atomically.
- Protect against two simultaneous redemption attempts releasing the same parcel twice.

## Ratings

The backend can:

- Let the Shopper who owns a completed booking rate its store.
- Accept a score from one to five and an optional review.
- Allow one rating per booking.
- Let the owner update the existing rating.
- Reject ratings for incomplete bookings or unrelated users.
- Publish store ratings through discovery.
- Let a Store Owner view ratings received by their store.
- Include ratings in Shopper transaction history, Store Owner history, and Administrator oversight.

## Notifications

The backend can:

- Store in-app notifications generated by important booking and payment events.
- Let a user list only their own notifications.
- Mark one notification as read.
- Mark all of the user's notifications as read.
- Create notification work in a transactional outbox so database changes and notification intent stay consistent.
- Dispatch pending outbox work on a scheduled process every minute.
- Retry failed work, recover stale processing records, and move repeatedly failing work to a dead-letter state.
- Prevent ordinary API retries from creating uncontrolled duplicate event work.

The backend stores device registrations needed for mobile delivery, but this document does not claim that an external push-notification provider is currently integrated.

## Shopper transaction history

A Shopper can:

- List their booking transactions.
- Filter and paginate supported transaction views.
- Open a detailed transaction record.
- See booking, parcel, payment, claim, store, and rating information that belongs to the transaction.

## Store Owner dashboard and history

A Store Owner can:

- View a dashboard summary for their store.
- View assigned bookings and parcels.
- View transaction history.
- View earnings information.
- View received ratings.
- View manual payment references requiring attention.
- View Deferred COD records and their current state.

## Administrator oversight and operations

An Administrator can:

- List and inspect user accounts.
- Deactivate or reactivate eligible accounts.
- Review stores and store applications.
- Review and decide credit purchases.
- Manage parcel-credit plans.
- View audit logs.
- View sanitized system activity.
- View bookings, transactions, and ratings across the platform.
- Resolve payment disputes and inspect authorized evidence.
- Inspect authorized courier-settlement and payment-adjustment evidence.
- View analytics for a chosen date range.
- See total and active accounts.
- See total and active store listings.
- See booking and parcel totals.
- See completed bookings, claimed parcels, and expired parcels.
- See booking counts grouped by type, status, and day.
- See store counts grouped by application and listing status.
- See total, reserved, and held capacity.
- See the average store rating.
- View operational alerts for failed queue jobs, stale or dead-letter outbox work, and missing scheduler or queue heartbeats.

## Security, privacy, and reliability behavior

The backend includes the following safeguards:

- Sanctum bearer-token authentication for native application users.
- Separate Administrator authorization middleware.
- Verified-email and active-account gates.
- Policies and ownership checks that return safe not-found responses for unrelated private records.
- Private storage for store documents, parcel photos, payment proof, dispute evidence, adjustment evidence, and courier-settlement evidence.
- Masking of payment receiver identifiers outside authorized contexts.
- Validation that rejects unexpected fields, including attempts to write server-owned amounts or settlement state.
- Rate limits on sensitive authentication and QR-scanning operations.
- Required idempotency keys for critical mutations.
- Payload-fingerprint checks that reject an idempotency key reused for different data.
- Database transactions and locks for critical booking, payment, receipt, claim, credit, and settlement changes.
- Audit logs for important successful and failed actions.
- Transactional outbox handling for reliable side effects.
- An FCM HTTP v1 adapter with messaging-scoped ADC tokens, bounded timeouts, in-process token reuse, validated minimal payloads, safe-copy fallback, shared throughput limiting, precise invalid-device handling, bounded retries, sanitized telemetry, and terminal dead-letter behavior.
- A null push rollback adapter that records delivery suppression rather than falsely recording a send.
- Cleanup handling for private files when a transaction fails.
- Pagination limits on list endpoints.
- Consistent JSON responses for business-rule failures.

## Health, readiness, scheduling, and API contract

The backend can:

- Return a basic health response.
- Run a readiness check against the database and private local storage.
- Return a not-ready response when either dependency fails.
- Run booking expiration every minute without overlapping jobs.
- Run notification-outbox dispatch every minute without overlapping jobs.
- Record scheduler and queue heartbeats for operational monitoring.
- Generate the OpenAPI contract used by other clients from the backend API definitions.
- Run a production-refusing, explicitly attested `fcm:auth-check` staging command that sends no message and prints only safe pass/fail reason codes.

## Important limits and boundaries

The current backend intentionally does not:

- Provide an integrated GCash or Maya payment gateway.
- Automatically confirm a digital transfer without Store Owner review.
- Store a user's GCash or Maya login credentials.
- Treat payment of the service fee as payment of COD principal.
- Authenticate the courier as an AbotSari system actor.
- Contact, redirect, or track a courier automatically.
- Allow Deferred COD for Walk-In or Pre-Scheduled bookings.
- Allow mixed Deferred COD reimbursement in the first implementation.
- Release a parcel merely because a QR is valid when financial or settlement requirements are still incomplete.
- Expose private documents, photos, proofs, evidence, or full receiving-account details through public store responses.
- Treat FCM as authoritative delivery state; the Laravel notification inbox remains authoritative when push is unavailable, suppressed, deferred, or failed.

## Short summary

The backend currently supports the full server-side journey from registration and store approval through store discovery, pricing, booking creation, acceptance, payment gating, parcel receipt, courier settlement, claim verification, completion, rating, notifications, history, and Administrator oversight.

Its main design principle is that every important transition is authorized, validated, auditable, idempotent, and financially explicit. Service fees, COD principal, conversion fees, Deferred COD reimbursement, adjustments, and refunds remain separate so one payment cannot silently satisfy a different obligation.
