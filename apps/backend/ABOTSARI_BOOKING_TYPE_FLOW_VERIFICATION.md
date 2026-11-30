# AbotSari Booking-Type Flow Verification Specification

## 1. Purpose

This document defines the intended end-to-end behavior of every AbotSari booking type. Use it as a comparison and testing reference against the current implementation.

For every step, verify four things:

1. The correct actor can perform the action.
2. The wrong actor cannot perform it.
3. The booking, payment, parcel, QR, notification, and deferred-COD records are updated consistently.
4. The next action is unavailable until all required prerequisites are satisfied.

This specification is based on the AbotSari Final Manuscript. It treats the following as the core booking lifecycle:

`Draft -> Pending Store Decision -> Accepted -> Awaiting Parcel -> Parcel Received -> Claim Verification -> Claimed/Completed`

Possible alternative endings are `Declined`, `Cancelled`, `Expired`, or `Failed/Defaulted` where applicable.

## 2. Actors and responsibilities

### Online Shopper

- Registers and logs in.
- Finds a verified, active store.
- Selects a booking type.
- Enters parcel, delivery, COD, and payment information.
- Pays the required amount according to the booking type.
- Monitors booking and parcel status.
- Notifies the courier independently when the booking requires delivery redirection.
- Presents a valid, time-limited claim QR code.
- Pays any outstanding COD or deferred-COD reimbursement before or during claim.
- Rates the store after completion.

### Store Owner

- Maintains an approved, subscribed, and visible store profile.
- Configures payment methods, service fee, capacity, operating hours, and Deferred COD settings.
- Receives and reviews booking requests.
- Accepts or declines requests.
- Receives the parcel from the courier.
- Captures a parcel-receipt photo and marks the parcel received.
- Scans and validates the shopper's QR code.
- Releases the parcel only after successful verification and required payment checks.
- Pays the courier on the shopper's behalf when Deferred COD is approved.
- Records reimbursement and completes the booking.

### Courier Rider

The courier is not an integrated system actor in the manuscript. The shopper or store owner communicates with the courier outside AbotSari. The app records the resulting store receipt and Deferred COD confirmation, but it does not automatically redirect the courier.

### Administrator

The administrator approves store applications and manages platform-level authorization. Administrative booking controls should remain strictly authorization-gated and should not be treated as ordinary shopper or store-owner actions.

## 3. Shared rules for all booking types

### 3.1 Store eligibility

The selected store must:

- Be approved by the administrator.
- Have an active subscription.
- Be visible on the shopper map.
- Be within operating hours or otherwise accept the booking according to its settings.
- Have available parcel capacity.
- Support the selected payment method.
- Accept the selected booking type if the implementation exposes booking-type settings.

An inactive, unapproved, unsubscribed, closed, full, or unavailable store must not be bookable.

### 3.2 Required booking information

At minimum, a booking must retain:

- Unique booking ID.
- Shopper/user ID.
- Store ID.
- Booking type: `walk_in`, `pre_scheduled`, or `on_demand`.
- Parcel/order reference or identifying parcel information.
- Expected delivery date; for on-demand, the urgent/request timestamp.
- Parcel size/details and any capacity-impacting information.
- Whether the order is COD.
- COD amount, if applicable.
- Service/hub fee.
- Selected payment method and payment status.
- Booking status and status-history timestamps.
- Cancellation/decline reason when applicable.
- Receipt photo reference when received.
- QR-code reference when generated.
- Claim/completion timestamp.

Do not silently overwrite the original booking type, amount, COD value, or payment history after acceptance.

### 3.3 Shared booking state meanings

| State | Meaning | Required restrictions |
|---|---|---|
| `draft` | Shopper has entered but not finalized the request. | No store reservation or parcel handling yet. |
| `pending` | Request submitted and awaiting store decision. | Shopper may view/cancel if allowed; store may accept or decline. |
| `accepted` | Store agreed to receive the parcel. | Store capacity must be reserved; parcel is not yet received. |
| `awaiting_parcel` | Accepted booking is waiting for courier delivery. | Cannot claim yet; QR should not be usable for release. |
| `received` | Store confirmed receipt and uploaded proof. | Generate/display claim QR; shopper may claim. |
| `claim_verification` | Store is actively checking the QR. | No release until QR and payment checks pass. |
| `claimed` | Parcel was released after successful verification. | No second claim or second release. |
| `completed` | Transaction, payment records, and rating prompt are finalized. | Booking is read-only except permitted post-completion actions. |
| `declined` | Store rejected the request. | No parcel may be delivered under this booking. |
| `cancelled` | Booking was cancelled under the applicable rules. | Cannot be accepted, received, or claimed. |
| `expired` | Time-limited action, request, or QR is no longer valid. | Must require a new valid action; never bypass expiry. |
| `defaulted` | Deferred COD reimbursement was not completed under the configured policy. | Must be visible in the deferred-COD record and restricted from false completion. |

The manuscript also describes the shopper-facing normal status labels as `Awaiting Parcel`, `Parcel Received`, and `Claimed and Completed`. The internal statuses may be more granular, but the displayed status must map correctly.

### 3.4 Shared receipt and claim rules

1. The store owner receives the physical parcel.
2. The store owner captures a photo as proof of receipt.
3. The store owner marks the parcel as received.
4. The system notifies the shopper that the parcel is ready.
5. The system generates or activates a unique, time-limited QR code tied to the booking, shopper, store, and parcel.
6. The shopper presents the QR code in person.
7. The store scans it through the app.
8. The system checks that the QR is valid, unexpired, unused, and belongs to the correct booking, shopper, store, and parcel.
9. The system checks all required payments before release.
10. The store releases the parcel and marks it claimed/completed.
11. The system records the claim event and prompts the shopper to rate the store.

The store must not be able to mark a parcel claimed merely by entering a booking ID, without successful QR verification, unless an explicitly authorized recovery process exists.

### 3.5 Shared QR failure behavior

The system must reject and log:

- Expired QR code.
- Already-used QR code.
- QR code belonging to another booking.
- QR code belonging to another shopper.
- QR code presented at another store.
- Malformed or unreadable QR code.
- QR scanned before the parcel is marked received.
- QR scanned for a cancelled, declined, or completed booking.

The error must be clear and actionable, such as: `This claim code is expired. Ask the shopper to generate a new code.`

## 4. Payment model and non-negotiable distinctions

AbotSari does not include a built-in payment gateway. GCash and Maya transactions are made directly between the shopper and store owner, and the store owner manually confirms the payment in the system. A payment marked as online must therefore have a manual confirmation step and evidence/reference field where the current build supports it.

Always separate these amounts:

1. **Service/hub fee** - compensation for the store/platform service.
2. **COD amount** - the amount the shopper must ultimately pay for the parcel.
3. **Deferred-COD reimbursement** - repayment to the store when the store fronted the COD amount.

The system must not treat a shopper's online payment of the service fee as payment of the COD parcel amount.

### Payment matrix

| Booking type | Service fee | COD amount without Deferred COD | COD amount with Deferred COD | Courier redirection |
|---|---|---|---|---|
| Walk-In | Cash at the store before delivery | Cash at the store before delivery, if COD | Not part of the defined Walk-In flow | Usually not required; booking is arranged in person before delivery |
| Pre-Scheduled | GCash/Maya or cash at the store | Must remain separately represented; settle according to the selected booking agreement, not as a side effect of fee payment | Deferred COD is not defined for this type | Normally arranged through the original delivery process |
| On-Demand | GCash/Maya only | Shopper settles COD under the booking terms | Store pays courier, then shopper reimburses store at claim | Shopper must notify courier independently |

If the current build allows a COD order to be considered fully paid merely because the shopper paid the service fee online, that is a critical flow defect. The UI must explicitly show what each payment covers and what remains payable.

## 5. Flow A - Walk-In Booking

### 5.1 Intended scenario

The shopper visits the selected store in person before the expected delivery date and arranges custody directly with the store owner. The service fee and, for a COD order, the COD amount are settled in cash during that visit. The courier later delivers the parcel to the store.

### 5.2 Step-by-step flow

| # | Actor | Action | Expected system behavior | Verification points |
|---:|---|---|---|---|
| W01 | Shopper | Logs in and opens the map. | Shows nearby approved, subscribed stores. | Unverified or inactive stores are excluded. |
| W02 | Shopper | Opens a store profile. | Shows store name, location, hours, rating, service fee, accepted payment methods, capacity/availability, and booking options. | Values come from the selected store, not stale cached data. |
| W03 | Shopper | Selects `Walk-In Booking`. | Opens the Walk-In form and clearly explains in-person arrangement and cash requirements. | The type is stored as `walk_in`. |
| W04 | Shopper | Enters parcel details, order reference, expected delivery date, parcel size, COD flag, and COD amount if applicable. | Validates required fields, date, amount, and capacity. | COD amount cannot be negative or omitted when COD is enabled. |
| W05 | Shopper | Reviews the fee and payment summary. | Separately displays service fee and COD amount. States that payment is cash at the store. | No GCash/Maya-only control is incorrectly required. |
| W06 | Shopper and Store Owner | Shopper visits store and explains the booking. | Store owner can locate the booking using the generated booking reference/QR flow. | No duplicate booking is created when the owner retrieves it. |
| W07 | Shopper | Pays service fee in cash. | Store owner records service-fee payment as `cash`, with confirmation timestamp and confirming actor. | Fee payment does not set COD payment to paid unless COD was also separately collected. |
| W08 | Shopper | If COD, pays COD amount in cash during the visit. | System records COD payment separately from service-fee payment. | A COD booking cannot appear fee-paid-only as fully settled. |
| W09 | Store Owner | Confirms the Walk-In arrangement. | Booking becomes accepted/awaiting parcel according to the implementation. Capacity is reserved. | Shopper is notified of acceptance. |
| W10 | Store Owner / Shopper | Provides booking details to the courier through the normal delivery process. | System does not claim that AbotSari automatically redirected the courier. | Any courier communication is outside-app or explicitly recorded as manual. |
| W11 | Courier | Delivers the parcel to the store. | Physical handover occurs. | No automatic receipt status before store confirmation. |
| W12 | Store Owner | Takes a parcel photo and confirms receipt. | Saves proof photo, received timestamp, receiver, and booking association. Status becomes `received`. | Photo is required before status transition if mandatory in the build. |
| W13 | System | Sends ready-for-pickup notification. | Shopper sees booking ID, store, parcel, and pickup instructions. | Notification is not sent at acceptance instead of receipt. |
| W14 | System | Generates/activates claim QR. | QR is unique, time-limited, booking-bound, and shown to the correct shopper. | QR is not claimable before `received`. |
| W15 | Shopper | Goes to store and presents QR. | App displays the active claim code. | Shopper must be authenticated or otherwise bound to the booking. |
| W16 | Store Owner | Scans QR. | System validates QR, booking, shopper, store, parcel, expiry, and unused state. | Invalid/expired/wrong QR is rejected. |
| W17 | Store Owner | If all required payments are settled, releases parcel. | Store marks parcel `claimed`; QR becomes used; claim timestamp is recorded. | Release cannot be recorded twice. |
| W18 | Shopper | Rates the store. | Rating prompt appears after successful claim/completion. | Rating cannot be submitted for an unclaimed booking. |

### 5.3 Walk-In negative tests

- Attempt to create Walk-In for an inactive/full store.
- Attempt to submit without parcel details or expected delivery date.
- Attempt to mark accepted without the in-person arrangement confirmation.
- Attempt to mark received without receipt photo.
- Attempt to claim before receipt.
- Attempt to claim using another booking's QR.
- Attempt to finish when service fee is unpaid.
- For COD, verify that fee payment alone does not satisfy COD payment.
- Attempt to scan the same QR twice.

## 6. Flow B - Pre-Scheduled Booking

### 6.1 Intended scenario

The shopper reserves a store in advance through the app and specifies the expected delivery date. The service fee is paid either through GCash/Maya or in cash at the store. The store owner reviews and accepts or declines the request. After acceptance, receipt, QR verification, claim, and rating follow the shared lifecycle.

### 6.2 Step-by-step flow

| # | Actor | Action | Expected system behavior | Verification points |
|---:|---|---|---|---|
| P01 | Shopper | Selects a verified store and chooses `Pre-Scheduled Booking`. | Opens the advance-reservation form. | Type is stored as `pre_scheduled`. |
| P02 | Shopper | Enters parcel details and expected delivery date. | Validates required data, future/allowed date, parcel size, and capacity. | Date is not silently converted to another timezone/date. |
| P03 | Shopper | Enters COD flag and COD amount if applicable. | Shows COD as a distinct amount. | COD amount is not merged with the service fee. |
| P04 | Shopper | Selects service-fee payment method: GCash/Maya or cash at store. | Shows the correct payment instructions and amount. | Online fee requires manual store confirmation; cash fee requires store-side confirmation. |
| P05 | Shopper | Submits booking request. | Creates a pending booking and sends a request notification to the store owner. | No `received`, `claimed`, or active QR at this point. |
| P06 | Store Owner | Reviews request details. | Shows shopper, parcel, date, COD, fee, payment method, capacity impact, and any proof/reference. | Store sees the same amounts the shopper saw. |
| P07 | Store Owner | Accepts or declines. | Acceptance reserves capacity and changes state to accepted/awaiting parcel; decline records a reason and ends the booking. | Decline requires confirmation; shopper is notified. |
| P08 | Store Owner | If online service fee was selected, checks the direct GCash/Maya payment and confirms manually. | Payment becomes confirmed only after owner action. | No gateway callback is falsely assumed. |
| P09 | Store Owner / Shopper | If cash service fee was selected, shopper pays at the store. | Owner records cash fee confirmation. | Online and cash records are not interchangeable. |
| P10 | Shopper / Courier | Ensures the parcel is delivered according to the scheduled arrangement. | Booking remains awaiting parcel until store confirms receipt. | Store cannot claim future scheduled parcel as received without physical receipt. |
| P11 | Store Owner | Receives parcel, captures proof photo, and marks received. | Status becomes `received`; timestamp/photo are stored. | Receipt proof belongs to the correct booking. |
| P12 | System | Notifies shopper and activates claim QR. | Ready notification contains pickup details; QR is unique/time-limited. | One active QR per booking or a controlled regeneration history. |
| P13 | Shopper / Store Owner | Shopper presents QR; owner scans. | System validates all QR conditions. | Expired, reused, wrong-booking, and pre-receipt scans fail. |
| P14 | Store Owner | Confirms handover. | Booking becomes claimed/completed and parcel becomes claimed. | Completion is atomic with claim/QR-use recording. |
| P15 | Shopper | Rates store. | Rating prompt appears once. | No rating prompt after decline/cancellation. |

### 6.3 Pre-Scheduled payment verification

The build must make the payment scope explicit. At minimum, test these combinations separately:

1. Non-COD + online service fee: booking is not accepted as fee-paid until manual confirmation.
2. Non-COD + cash service fee: owner confirms cash at the store.
3. COD + online service fee: service fee is paid online, but COD remains a separately labeled obligation unless the product's final agreement explicitly collects it another way.
4. COD + cash service fee: service fee payment must not silently equal COD payment.
5. COD + cash COD collection: COD payment is recorded separately with amount, time, and confirming actor.

The application should never display only `Paid` without identifying whether that means fee paid, COD paid, or both.

## 7. Flow C - On-Demand Booking

### 7.1 Intended scenario

The shopper is already away from home and urgently requests remote parcel redirection. The shopper submits the booking through the app and pays the service fee online through GCash or Maya. The shopper must independently notify the courier. For a COD parcel, Deferred COD may be requested only when the selected store has enabled it and the COD amount is within the store's maximum coverage.

### 7.2 Step-by-step flow without Deferred COD

| # | Actor | Action | Expected system behavior | Verification points |
|---:|---|---|---|---|
| O01 | Shopper | Selects a verified store and chooses `On-Demand Booking`. | Opens urgent-request form and displays response timer/availability message. | Type is stored as `on_demand`. |
| O02 | Shopper | Enters parcel/order details, COD flag/amount, and urgent delivery information. | Validates all required fields and capacity. | COD amount is mandatory when COD is enabled. |
| O03 | Shopper | Selects GCash or Maya for the service fee. | Shows only supported online methods and exact fee. | Cash service-fee option is not offered if the manuscript flow restricts On-Demand to online payment. |
| O04 | Shopper | Submits request and pays/arranges online service-fee payment. | Creates pending request and records payment as pending until manually confirmed. | Submission is not treated as store acceptance. |
| O05 | Shopper | Notifies courier independently of the address change. | App provides a clear reminder that AbotSari does not contact the courier automatically. | No false “courier redirected” status is shown. |
| O06 | Store Owner | Receives urgent request notification. | Shows response timer and complete booking/payment details. | Expired response window is handled according to cancellation/expiry policy. |
| O07 | Store Owner | Reviews and accepts or declines quickly. | Accept reserves capacity; decline records reason and notifies shopper. | A declined request cannot later be received or claimed. |
| O08 | Store Owner | Manually confirms the direct GCash/Maya fee payment. | Fee payment becomes confirmed. | No built-in-gateway callback is assumed. |
| O09 | Courier | Redirected parcel reaches store through the shopper's independent coordination. | Physical delivery occurs outside the app. | App waits for store receipt confirmation. |
| O10 | Store Owner | Captures proof photo and marks parcel received. | Status becomes received and shopper is notified. | Photo and timestamp are required and linked. |
| O11 | System | Generates/activates claim QR. | QR is unique, time-limited, and tied to the booking. | QR is unavailable before receipt. |
| O12 | Shopper / Store Owner | Shopper presents QR; owner scans and verifies. | System validates QR and payment prerequisites. | Wrong/expired/reused QR fails. |
| O13 | Shopper | Pays COD amount directly under the confirmed booking terms, if COD applies. | COD payment is recorded separately from service-fee payment. | Fee-paid status cannot close COD obligation. |
| O14 | Store Owner | Releases parcel and marks claim complete. | Booking and parcel become claimed/completed; QR is consumed. | Cannot release without successful verification and required COD settlement. |
| O15 | Shopper | Rates store. | Rating prompt appears after completion. | One completion/rating lifecycle only. |

### 7.3 On-Demand with Deferred COD

Deferred COD is an optional feature under On-Demand only. It means the store owner advances the COD amount to the courier, then the shopper reimburses the store when claiming the parcel.

| # | Actor | Action | Expected system behavior | Verification points |
|---:|---|---|---|---|
| D01 | Store Owner | Enables Deferred COD and sets maximum coverage. | Saves the setting in store settings. | Coverage must be a valid non-negative amount and must be visible to shoppers when relevant. |
| D02 | Shopper | Chooses Deferred COD for a COD On-Demand request. | System checks that Deferred COD is enabled and COD amount <= coverage. | Request above coverage is rejected with an actionable error. |
| D03 | Shopper | Submits request and pays service fee online. | Creates a pending Deferred COD record with the booking. | Fee payment and deferred COD are separate records/statuses. |
| D04 | Store Owner | Reviews request and approves/accepts Deferred COD. | Booking acceptance and Deferred COD approval are recorded. | Store cannot approve above its snapshotted coverage. |
| D05 | Shopper | Notifies courier about redirection. | Reminder remains visible; app does not claim automatic courier coordination. | No false external integration. |
| D06 | Store Owner | Receives parcel and pays COD amount to courier. | Owner records confirmation, amount, and `paid_by_store_at`; Deferred COD status becomes `paid_by_store`. | Store cannot mark paid without confirmation; amount must equal the COD amount. |
| D07 | Store Owner | Uploads parcel receipt photo and marks received. | Parcel becomes received; shopper receives ready notification; QR activates. | Receipt and store-fronted COD are both recorded. |
| D08 | Shopper | Arrives and presents QR. | QR is scanned and validated. | QR alone is not enough to bypass reimbursement. |
| D09 | Shopper | Reimburses the store owner for the COD amount. | Owner records `reimbursed_by_user_at`; Deferred COD status becomes `reimbursed`. | Reimbursement amount must equal the advanced COD amount. |
| D10 | Store Owner | Releases parcel and completes claim. | Booking becomes claimed/completed only after successful QR and reimbursement confirmation. | Do not mark completed while Deferred COD remains pending. |
| D11 | Shopper | Rates store. | Rating prompt appears after completion. | Rating follows actual handover. |

### 7.4 Deferred COD financial safeguards

- `cod_amount` must be stored on the booking and Deferred COD record.
- `max_coverage` must be snapshotted at booking time; later store-setting changes must not rewrite the historical limit.
- Deferred COD must be one-to-one with the On-Demand booking.
- Status progression should be `pending -> paid_by_store -> reimbursed`.
- A failed or unrecovered reimbursement must not be reported as successfully completed.
- The system must show the shopper that the online fee is not the COD reimbursement.
- The store must see the amount it is expected to advance before accepting.
- A store owner must not be able to create Deferred COD for Walk-In or Pre-Scheduled bookings unless the product specification is deliberately changed.

## 8. Store-owner acceptance and decline rules

### Accept

When accepting, the store owner must see and confirm:

- Booking type.
- Shopper identity.
- Parcel details and size.
- Expected delivery/urgency.
- COD amount.
- Service fee and payment status.
- Deferred COD request, if applicable.
- Capacity impact.

The system should reserve capacity and prevent conflicting overbooking.

### Decline

Declining must:

- Require a confirmation prompt.
- Record a reason or selectable decline category.
- Notify the shopper.
- Release any temporary capacity reservation.
- Prevent receipt, QR generation, claiming, rating, and completion.
- Apply the defined refund/payment resolution for any confirmed service fee.

## 9. Notification checklist

| Trigger | Recipient | Required message purpose |
|---|---|---|
| Booking submitted | Store owner | New booking request requiring review. |
| Booking submitted | Shopper | Request received and pending store decision. |
| Booking accepted | Shopper | Store accepted; next steps and delivery expectations. |
| Booking declined | Shopper | Request declined, reason, and payment/refund instruction. |
| Online fee manually confirmed | Shopper | Service fee confirmed; explicitly state what remains unpaid. |
| Response timer near expiry/expired | Shopper and/or store | Urgent request requires attention or has expired. |
| Store marks parcel received | Shopper | Parcel is ready for pickup; store and pickup instructions. |
| QR generated/renewed | Shopper | Claim code is available and expiry rules. |
| QR invalid/expired/reused | Store owner | Claim rejected and corrective action. |
| Deferred COD approved | Shopper | Store will advance COD subject to stated terms. |
| Store paid courier | Shopper/store | COD was advanced; reimbursement is required at claim. |
| Reimbursement recorded | Shopper/store | Deferred COD settled. |
| Claim completed | Shopper | Parcel released; transaction completed; rating prompt. |
| Capacity/store availability changes | Shopper | Existing/new booking may be affected according to policy. |

Notifications should be idempotent: a repeated API request or retry must not send uncontrolled duplicates or create duplicate booking events.

## 10. Cross-type comparison matrix

| Rule | Walk-In | Pre-Scheduled | On-Demand |
|---|---:|---:|---:|
| Shopper visits store before booking arrangement | Yes | No, app-based | No, remote |
| Booking submitted through app | Yes, parcel details/QR support | Yes | Yes |
| Store owner reviews request | Arrangement/confirmation | Yes | Yes, urgent |
| Expected delivery date required | Yes | Yes | Urgent request/time |
| Service fee cash allowed | Yes | Yes | No in manuscript flow |
| Service fee GCash/Maya allowed | Not defined as primary flow | Yes | Yes |
| Manual online payment confirmation | If online is enabled | Yes | Yes |
| Deferred COD allowed | No | No | Yes, optional |
| Courier must be notified independently | Usually no | Normally no | Yes |
| Receipt photo required | Yes | Yes | Yes |
| QR required for claim | Yes | Yes | Yes |
| Rating after claim | Yes | Yes | Yes |

## 11. Database and API consistency checks

For each test scenario, inspect the database or API response and confirm:

1. One booking record exists for one submitted request.
2. The booking type never changes unexpectedly.
3. User, store, parcel, amount, and payment references point to the same booking.
4. Status transitions are forward and auditable.
5. Store capacity is reserved on acceptance and released on decline/cancellation/completion according to policy.
6. Receipt photo is attached to the correct booking and cannot be reused accidentally.
7. QR record is unique to the booking, time-limited, and marked used after claim.
8. Notification records identify the triggering event and recipient.
9. Deferred COD exists only for an eligible On-Demand booking.
10. `max_coverage` is historical and does not change when store settings later change.
11. `paid_by_store_at` is set only after the store confirms courier payment.
12. `reimbursed_by_user_at` is set only after reimbursement confirmation.
13. A completed booking has no unresolved required payment.
14. Retrying acceptance, receipt, QR scan, claim, or reimbursement does not create duplicate records or double-count money.

## 12. Recommended test dataset

Create at least these test cases:

- Walk-In, non-COD, cash service fee.
- Walk-In, COD, cash service fee plus separate cash COD.
- Pre-Scheduled, non-COD, GCash service fee.
- Pre-Scheduled, non-COD, Maya service fee.
- Pre-Scheduled, cash service fee.
- Pre-Scheduled, COD with online service-fee payment; verify COD remains distinct.
- On-Demand, non-COD, GCash service fee.
- On-Demand, COD without Deferred COD.
- On-Demand, COD with Deferred COD within coverage.
- On-Demand, COD exceeding coverage.
- On-Demand with Deferred COD disabled.
- Each booking type with declined request.
- Each booking type with cancellation before receipt.
- Each booking type with expired, reused, wrong-booking, and pre-receipt QR.
- Duplicate submission and retry of every critical action.

## 13. Pass/fail decision

Mark a booking type as **PASS** only when the normal path and negative tests satisfy all of the following:

- Correct actor permissions are enforced.
- Correct booking-specific payment rules are enforced.
- COD is never confused with the service fee.
- Deferred COD is restricted to eligible On-Demand bookings and coverage limits.
- Store acceptance is required where the flow defines it.
- Courier redirection limitations are honestly represented.
- Receipt photo and received status precede QR claim.
- QR validation prevents unauthorized or repeated release.
- Claim completion is tied to actual required payment settlement.
- Notifications are sent at the correct state changes.
- Database/API records remain consistent and idempotent.

Any failure involving payment scope, COD-versus-fee confusion, unauthorized claim, incorrect booking type, or false courier integration should be treated as a critical defect.

## 14. Manuscript basis and implementation notes

The manuscript describes:

- Three booking types: Walk-In, Pre-Scheduled, and On-Demand.
- Walk-In cash settlement at the store before delivery.
- Pre-Scheduled booking through the app with GCash, Maya, or cash at the store for the service fee.
- On-Demand online service-fee payment and independent courier notification.
- Optional Deferred COD for On-Demand, subject to store coverage.
- Store acceptance/decline, parcel-receipt photo, ready notification, QR generation, QR scanning, claim completion, and rating.
- Manual confirmation of direct GCash/Maya payments because there is no built-in payment gateway.

Where the manuscript is not explicit about a particular COD settlement variant, the implementation must display the rule clearly and preserve separate fee and COD records. It must never infer that paying one amount paid the other.
