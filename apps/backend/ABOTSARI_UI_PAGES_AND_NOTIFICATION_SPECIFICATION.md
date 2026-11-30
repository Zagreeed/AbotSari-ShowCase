# AbotSari UI Pages and Notification Specification


## Current shopper booking implementation — 2026-09-11

This section and executable Laravel behavior supersede historical storyboard requirements below where they disagree. The mobile journey is **Booking type → Parcel count → Parcel details → Payment choices → Review booking**, then a resumable server-driven booking status. All three types support 1–5 parcels. A shared editor preserves inputs and optional courier/tracking/description, with booking notes separate. Only Pre-Scheduled submits required future per-parcel schedules (Philippine time, configured horizon); Walk-In and On-Demand prohibit them. Type/count changes confirm destructive removal. Review offers Edit/Add/Remove and refreshes server pricing after edits.

Payment choices covers one service-fee method plus independent per-COD funding. Review shows base/add-on service allocations, principal, cash/digital split, provider/rate/conversion, grouped payment after acceptance, and separate Deferred cash/digital later estimates. Money is collected after acceptance. A current-policy acknowledgment starts unchecked and resets when reviewed choices/prices/policy change. Changed accepted prices remain visible against the immutable submitted estimate.

Status includes Walk-In booking QR, Pre-Scheduled pending schedules, On-Demand response deadline/manual courier instructions, final accepted charges, proof/reference submission, verification, partial/cash outstanding, rejection/correction, refund status, cancellation, and active summary. Only server confirmation activates a booking. Focused online polling is five seconds; local deadlines trigger refresh only. Current bookings and terminal requests can be reopened. Account-scoped recovery checks original operations; a server-confirmed close safely retires absent requests after app restart without treating unknown lookup as failure.

| Canonical surface | Inventory mapping | Implementation |
| --- | --- | --- |
| Booking type | SH-04 | Three explicit selection states |
| Parcel count/details | SH-05, SH-06, SH-08 | Shared editor, 1–5 parcels, per-parcel schedule only when applicable |
| Payment choices | SH-07 | Service method and independent COD funding; no transfer yet |
| Review booking | SH-09, SH-10 | One final editable, itemized review |
| Booking status / QR | SH-11, SH-12, SH-14, SH-17, SH-18 | Pending instructions, 24-hour Walk-In booking QR, server deadlines |
| Accepted payment / verification | SH-13, SH-15, SH-16 | Snapshotted instructions, actual amount, explicit allocations, optional reference and/or image proof |
| Active booking summary | SH-19 | Server-confirmed activation and delivery reservation |

Collection, claim QR, reimbursement execution, ratings submission, full history, and Store Owner UI are outside this mobile slice. Android device screenshots/accessibility/native proof-upload checks remain pending in an equipped development build. Brilliant canvas edits were refused in view-only mode; code implementation does not imply new design frames were saved.

## 1. Purpose

This document lists all user interfaces required to support the complete AbotSari workflow for:

1. Online Shopper
2. Sari-Sari Store Owner
Administrator operations are delivered through the protected REST API and are not a UI deliverable in the current scope.

It is based on the finalized Walk-In, Pre-Scheduled, On-Demand, COD prefunding, COD Cash-Conversion Fee, Deferred COD, parcel receipt, QR claiming, and rating workflows.

The screens are organized by actor and in the order each actor normally encounters them. Notification events, required screen states, validation behavior, and deep-link destinations are included so an LLM or development agent can use this document as an implementation reference.

Where this specification conflicts with an older AbotSari storyboard, this revised specification takes precedence for booking, payment, and notification UI behavior.

---

## 2. Platform and Navigation Structure

### 2.1 Online Shopper Mobile Application

Recommended bottom navigation:

1. Home
2. Bookings
3. Notifications
4. Profile

### 2.2 Store Owner Mobile Application

Recommended bottom navigation:

1. Dashboard
2. Bookings
3. Scan
4. Notifications
5. Store

### 2.3 Administrator Delivery Boundary

There is no administrator web application in the authorized UI scope. Administrator capabilities are consumed through `/api/v1/admin` by an authorized REST API client with password plus email-OTP MFA. Do not create AD screens, navigation, or deep links unless a separate web-client scope is explicitly approved.

---

## 3. Shared Authentication and System Screens

These screens are shared or adapted for the two mobile actors.

### SYS-01: Splash Screen

Purpose:

- Display the AbotSari logo while the app restores the session and checks the actor's account state.

Required states:

- Loading
- Offline
- Maintenance
- Update required
- Session found
- No session

Next destination:

- Role entry, login, shopper home, owner dashboard, application review status, or parcel-credit access depending on account state.

### SYS-02: Welcome and Role Selection

Required actions:

- Continue as Online Shopper
- Register as Store Owner
- Log in

### SYS-03: Login

Required fields:

- Email address
- Password

Required actions:

- Log in
- Forgot password
- Register

Required states:

- Invalid credentials
- Locked account
- Unverified account
- Inactive store account
- Network error

### SYS-04: Shopper Registration

Required fields:

- Full name
- Email address
- Mobile number
- Password
- Password confirmation
- Agreement to Terms and Privacy Policy

Required verification:

- Enter the six-digit code sent to the registered email.
- Show the 15-minute expiry, five-attempt limit, resend cooldown, invalid/expired states, and verified success.

### SYS-05: Forgot and Reset Password

Required steps:

1. Enter the registered email address.
2. Open the password-reset link sent by email.
3. Enter and confirm the new password.
4. Show reset success, invalid/expired token, throttled, and network states.

### SYS-06: Permission Setup

Request and explain:

- Location permission for nearby store discovery
- Notification permission for booking and parcel alerts
- Camera permission for owner QR scanning and parcel proof photos
- Photo-library permission for payment receipt upload

Every denied permission must have an explanation and an Open Settings action.

### SYS-07: Terms, Privacy, and Booking Policy Viewer

Required documents:

- Terms of Use
- Privacy Policy
- Parcel custody terms
- COD prefunding terms
- COD Cash-Conversion Fee explanation
- Deferred COD agreement
- Cancellation and refund policy

### SYS-08: Global Offline and Error Screen

Required actions:

- Retry
- Return to safe page
- View cached booking information when available

Financial confirmations, parcel release, and QR validation must never be treated as successful while the server result is unknown.

---

# PART I: ONLINE SHOPPER UI

## 4. Shopper Discovery and Store Selection

### SH-01: Shopper Home Map

Purpose:

- Show nearby verified, subscribed, and currently bookable stores.

Required UI:

- Current location
- Store markers
- Search bar
- Map/list toggle
- Filters
- Recenter button
- Notification badge

Recommended filters:

- Open now
- Accepts cash
- Accepts GCash
- Accepts Maya
- Accepts digital COD prefunding
- Deferred COD available
- Lowest service fee
- Nearest
- Available parcel capacity

Required states:

- Loading map
- Location denied
- No nearby stores
- Offline cached results
- Store unavailable

### SH-02: Store Search and List Results

Each store card must show:

- Store name and photo
- Distance and address
- Rating
- Open/closed status
- Service fee range or current fee
- Accepted payment methods
- COD cash-conversion rate
- Deferred COD badge
- Available/unavailable status

### SH-03: Store Details

Required content:

- Store name, photo, address, and map location
- Operating hours
- Rating and verified reviews
- Service fee
- Accepted payment methods
- COD Cash-Conversion Fee rate and explanation
- Maximum digital COD amount
- Deferred COD availability and maximum coverage
- Parcel size and capacity rules
- Store booking terms

Primary action:

- Book This Store

### SH-04: Booking Type Selection

Display three cards:

1. Walk-In - arrange the booking personally before delivery.
2. Pre-Scheduled - reserve the store through the app in advance.
3. On-Demand - urgently request a store while already away from home.

Each card must show:

- When to use it
- Payment timing
- Whether store acceptance is required
- Whether Deferred COD may be available
- Important limitations

---

## 5. Shared Shopper Booking Wizard

### SH-05: Parcel Details Form

Required fields:

- Courier or delivery service
- Tracking number, if available
- Parcel description
- Expected delivery date
- Expected delivery time or range, if known
- Optional notes

Validation:

- Expected date cannot be in the past.
- Tracking number length and allowed characters must be validated.
- The shopper must acknowledge that parcel information is manually entered and must be accurate.

### SH-06: Parcel Size and COD Details

Required inputs:

- Parcel size category
- Is this a COD parcel?
- COD amount when COD is selected

Required warnings:

- Parcel must fit the store's accepted limits.
- Entered COD amount must match the amount expected by the courier.

Validation:

- COD amount must be greater than zero for a COD parcel.
- COD amount cannot exceed applicable store limits.

### SH-07: COD Funding Method

Show only methods supported by the selected store:

- Full cash prefunding
- Full GCash prefunding
- Full Maya prefunding
- Mixed cash and digital prefunding
- Request Deferred COD, for eligible On-Demand bookings only

Required explanation:

- Digital COD funding is different from paying the service fee digitally.
- The store must provide physical cash to the courier.
- The COD Cash-Conversion Fee applies only to the GCash/Maya COD portion.

For mixed funding, include:

- Digital COD amount input
- Cash COD amount input
- Live validation that both portions equal the total COD amount

### SH-08: Schedule and Delivery Information

- Pre-Scheduled: required expected arrival window per parcel, "From" and "To" Philippine calendar dates with no time of day (`expected_from`, `expected_until`): from today, ending within the server horizon (currently 30 days), at most 14 days long. Offer “Use these dates for all parcels” and individual overrides.
- Walk-In and On-Demand: omit both dates. Walk-In visit guidance belongs with the booking QR expiry.
- On-Demand: optional urgency/delivery instructions use booking notes. Do not add structured courier status, ETA, or automatic redirection.

### SH-09: Payment Breakdown and Terms

Display separate line items:

- Service fee
- COD amount
- Digital COD portion
- Cash COD portion
- COD Cash-Conversion Fee rate
- COD Cash-Conversion Fee amount
- Total digital payment due
- Total cash payment due
- Payment deadline

Required actions:

- View fee explanation
- View booking terms
- Accept terms
- Continue

The app must never hide the cash-conversion charge inside the service fee.

### SH-10: Booking Review and Submit

Display:

- Shopper and store
- Booking type
- Parcel details
- Schedule
- COD and funding information
- Complete payment breakdown
- Courier redirection reminder when applicable
- Accepted terms

Required actions:

- Edit section
- Submit booking

### SH-11: Booking Submitted Confirmation

Display:

- Booking reference
- Current status
- What happens next
- Expected response or payment deadline

Next action varies:

- Walk-In: open the active booking tracker; the booking is already active because it was created at the store.
- Pre-Scheduled: wait for owner decision.
- On-Demand: open response timer and contact courier.

---

## 6. Walk-In Shopper Sequence

Sequential screen path:

```text
SH-01 Home Map
-> SH-03 Store Details
-> SH-04 Booking Type Selection
-> SH-05 Parcel Details
-> SH-06 Parcel Size and COD
-> SH-07 COD Funding Method
-> SH-08 Walk-In visit guidance (no schedule field)
-> SH-09 Payment Breakdown
-> SH-10 Review and Submit
-> SH-11 Booking Submitted (Pending)
-> SH-12 Booking QR / Owner Acceptance
-> SH-15 Accepted Booking Payment
-> SH-16 Payment Verification
-> SH-19 Active Booking Tracker
```

### SH-12: Walk-In Booking QR

After submission, show the server-issued booking QR and its 24-hour expiry. The assigned owner scans it to accept the pending request. It is distinct from the parcel claim QR. Acceptance consumes this credential and moves the booking to payment required.


### SH-13: In-Store Acceptance and Payment

After the owner accepts, show final accepted prices and any changes from submission. Collect/submit payments in the separate payment window. Cash requires owner confirmation; digital references/proofs are for verification. Activation is displayed only after Laravel confirms all required payments.

---

## 7. Pre-Scheduled Shopper Sequence

Sequential screen path:

```text
SH-01 Home Map
-> SH-03 Store Details
-> SH-04 Booking Type Selection
-> SH-05 Parcel Details
-> SH-06 Parcel Size and COD
-> SH-07 COD Funding Method
-> SH-08 Pre-Scheduled Date
-> SH-09 Estimated Payment Breakdown
-> SH-10 Review and Submit
-> SH-14 Owner Decision Pending
-> SH-15 Accepted Booking Payment
-> SH-16 Receipt Upload and Verification Status
-> SH-19 Active Booking Tracker
```

### SH-14: Owner Decision Pending

Display:

- Booking reference
- Pending status
- Submitted information
- Estimated fees
- Expected response window
- Cancel request action, if allowed

No payment should be collected before acceptance unless a future authorized payment-hold feature is implemented.

### SH-15: Accepted Booking Payment

Display:

- Accepted status
- Store GCash/Maya QR code or account number
- Service fee
- Digital COD portion
- Cash COD portion
- COD Cash-Conversion Fee
- Exact total due
- Payment deadline
- Instructions for preserving a readable receipt

Required actions:

- Choose an accepted digital wallet
- Open or enlarge payment QR
- Copy wallet number
- Upload receipt
- View cash payment instructions for any cash portion

### SH-16: Receipt Upload and Payment Verification Status

Required upload fields:

- Receipt image
- Payment method
- Amount paid
- Transaction reference number

Required states:

- No receipt submitted
- Uploading
- For verification
- Payment approved
- Payment rejected
- Partial payment
- Payment expired

If rejected, show:

- Rejection reason
- Expected amount
- Confirmed amount, if any
- Amount still due
- Resubmit receipt action

The booking becomes active only after the store owner verifies all required cash and digital payment.

---

## 8. On-Demand Shopper Sequence

Sequential screen path:

```text
SH-01 Home Map
-> SH-03 Store Details
-> SH-04 Booking Type Selection
-> SH-05 Parcel Details
-> SH-06 Parcel Size and COD
-> SH-17 Urgent Delivery and Courier Redirection
-> SH-07 COD Funding or Deferred COD
-> SH-09 Payment Breakdown
-> SH-10 Review and Submit
-> SH-18 Store Response Timer
-> SH-15 Accepted Booking Payment or SH-20 Deferred COD Status
-> SH-16 Receipt Verification, when applicable
-> SH-19 Active Booking Tracker
```

### SH-17: On-Demand Delivery Instructions

Show the selected store/address and server response deadline. Explain manual courier coordination. Optional urgency/instructions use booking notes. Do not invent structured ETA/courier state fields or imply automatic parcel redirection. The two-hour delivery reservation starts only at activation.

### SH-18: Store Response Timer

Display:

- Countdown timer
- Pending store response
- Store information
- Submitted request summary
- Courier-contact reminder
- Cancel request action

Required outcomes:

- Accepted
- Declined with reason
- Expired with option to choose another store

### SH-20: Deferred COD Status and Agreement

Display:

- Requested COD amount
- Store maximum coverage snapshot
- Request status
- Service fee payment status
- Reimbursement method choices
- Cash-conversion fee that will apply if reimbursement is digital
- Deferred COD terms

Required states:

- Requested
- Approved
- Rejected
- Store paid courier
- Reimbursement required
- Receipt for reimbursement under verification
- Reimbursed
- Defaulted

Required shopper actions:

- Accept Deferred COD agreement
- Select reimbursement method
- Pay reimbursement
- Upload receipt for GCash/Maya reimbursement

---

## 9. Active Booking, Parcel Claim, and Records Screens

### SH-19: Active Booking Tracker and Detail

This is one reusable page with status-specific content.

Display:

- Booking reference and type
- Store and parcel summary
- Status timeline
- Payment breakdown and verification state
- Scheduled/expected dates
- Courier-contact reminder
- Proof-of-receipt availability
- Deferred COD balance, if applicable
- Contextual next action

Timeline stages:

- Pending owner decision
- Payment required
- Payment verification
- Active / Awaiting Parcel
- Parcel received / Ready for pickup
- Claimed and completed
- Declined, expired, or cancelled

### SH-21: Parcel Received and Ready for Pickup

Display:

- Ready-for-pickup status
- Store address and operating hours
- Received timestamp
- Approved proof-of-receipt thumbnail, excluding sensitive store-only details
- Outstanding payment warning
- Generate/View Pickup QR action

### SH-22: Pickup QR Code

Display:

- Time-limited QR code
- Countdown or expiration time
- Booking, parcel, and store reference
- Refresh code action when policy allows
- Brightness control recommendation

Required states:

- Active
- Expired
- Refreshing
- Already used
- Booking not eligible
- Outstanding reimbursement blocks release

### SH-23: Claim Verification Result

Shopper-facing result after scan:

- Verified - parcel may be released
- Payment required - settle balance first
- Verification failed - retry or ask owner for assistance
- Already claimed

### SH-24: Claim Completion

Display:

- Parcel successfully claimed
- Completion timestamp
- Final payment summary
- Transaction reference
- Rate Store action

### SH-25: Rating and Review

Required inputs:

- 1-to-5 star rating
- Optional written review

Rules:

- Available only for completed bookings
- One rating per booking
- Allow editing only according to approved policy

### SH-26: Booking List

Tabs or filters:

- Pending
- Payment Required
- Active
- Ready for Pickup
- Completed
- Cancelled/Declined

Each card shows:

- Store
- Booking type
- Parcel reference
- Current status
- Expected or completed date
- Outstanding action badge

### SH-27: Transaction History and Receipt

Display:

- Completed booking details
- Service fee
- COD amount
- COD Cash-Conversion Fee
- Payment methods
- Wallet transaction references
- Deferred COD reimbursement
- Claim timestamp
- Download/share transaction summary action, if implemented

### SH-28: Notification Center

Required UI:

- All/unread filter
- Notification type icon
- Timestamp
- Read/unread state
- Mark all as read
- Deep-link to the related booking, payment, QR, or profile screen

### SH-29: Shopper Profile and Settings

Required pages or sections:

- Personal information
- Change mobile number
- Change password
- Notification preferences
- Location permissions
- Terms and policies
- Help and support
- Log out
- Account deletion request

### SH-30: Help, Dispute, and Report Issue

Required categories:

- Incorrect payment
- Receipt rejected
- Store did not receive parcel
- Parcel damaged or missing
- Incorrect COD amount
- Unable to claim parcel
- Deferred COD dispute
- Other issue

Required fields:

- Related booking
- Description
- Evidence upload
- Contact details

---

# PART II: STORE OWNER UI

## 10. Store Owner Registration, Verification, and Parcel-Credit Access

### SO-01: Store Owner Login and Registration Entry

Actions:

- Log in
- Start store application
- Continue incomplete application
- Forgot password

### SO-02: Owner Personal Information

Required fields:

- Owner name
- Email address
- Mobile number
- Password
- Government ID type and number
- Terms and Privacy agreement

### SO-03: Store Information

Required fields:

- Store name
- Address
- Barangay
- Map pin/location
- Store contact number
- Operating hours
- Store photo

### SO-04: Verification Document Upload

Required uploads:

- Government ID
- Business permit
- Store photo
- Barangay clearance

Required states:

- Missing
- Uploading
- Uploaded
- Invalid file
- Requires replacement

### SO-05: Application Review and Submit

Display all application information and required agreements before submission.

### SO-06: Application Status

Required states:

- Draft
- Submitted
- Under review
- Approved
- Rejected
- Resubmission required

If rejected, display the reason and fields/documents requiring correction.

### SO-07: Parcel-Credit Plan and Access Activation

Required content:

- Available parcel-credit plans
- Price and included parcel credits
- Non-expiring credit explanation
- Payment instructions
- Proof/reference submission
- Pending review, confirmed, and rejected states
- Available, reserved, and ledger credit balances

An approved store may appear to shoppers only when its listing is active and reservation-aware available parcel credits are sufficient. A pending purchase does not change the balance; credits are added only after administrator confirmation.

---

## 11. Store Owner Dashboard and Booking Intake

### SO-08: Store Owner Dashboard

Display:

- New booking requests
- Urgent On-Demand requests
- Payments awaiting verification
- Active bookings
- Parcels expected today
- Parcels ready for pickup
- Deferred COD exposure
- Current parcel capacity
- Available and reserved parcel credits
- Service-fee earnings summary

Primary quick actions:

- Review requests
- Verify payments
- Receive parcel
- Scan pickup QR

### SO-09: Booking Management List

Tabs:

- Requests
- Payment Required
- Active
- Ready for Pickup
- Completed
- Declined/Cancelled

Filters:

- Booking type
- Delivery date
- COD/prepaid
- Payment status
- Deferred COD

### SO-10: Incoming Booking Request Detail

This screen applies to pending Pre-Scheduled and On-Demand requests. Walk-In bookings are already active and appear in SO-18 instead of this acceptance queue.

Display:

- Shopper and booking reference
- Booking type
- Parcel and schedule details
- Parcel size
- COD amount
- Funding method
- Digital and cash COD portions
- Cash-conversion rate and fee
- Deferred COD request
- Store capacity impact
- Booking terms

Required actions:

- Accept
- Decline with required reason
- Approve or reject Deferred COD

Before accepting, the owner must see exactly how much cash the store may need to provide to the courier.

### SO-11: Retired - Walk-In Booking Scanner

Do not design or implement this screen. Walk-In has no booking QR and no owner-acceptance transition. Keep the camera/QR workflow for SO-25 Pickup QR Scanner, which verifies parcel release only.

### SO-12: Accept Booking and Lock Terms

Confirmation sheet must display:

- Service fee snapshot
- COD amount snapshot
- COD funding split
- Cash-conversion rate snapshot
- Conversion fee
- Payment deadline
- Store cash/liquidity obligation
- Capacity impact

Required action:

- Confirm Acceptance

---

## 12. Store Owner Payment Screens

### SO-13: Payment Verification Queue

Display:

- Shopper
- Booking reference
- Expected amount
- Submitted amount
- Payment method
- Submission time
- Urgency
- Potential duplicate warning

### SO-14: Payment Receipt Verification Detail

Display:

- Receipt image with zoom
- GCash/Maya provider
- Transaction reference
- Shopper-entered amount
- Expected service fee
- Expected digital COD amount
- Expected conversion fee
- Expected total
- Cash amount still required

Owner instruction:

> Confirm this transaction in your own GCash or Maya account. A screenshot alone is not proof of payment.

Required actions:

- Confirm Payment
- Confirm Partial Payment
- Reject Receipt

Required rejection reasons:

- Payment not received
- Wrong recipient account
- Incorrect amount
- Unreadable receipt
- Failed transaction
- Duplicate transaction reference
- Receipt does not match booking
- Other, with notes

### SO-15: Cash Payment Confirmation

Display:

- Expected service-fee cash amount
- Expected cash COD portion
- Total physical cash expected
- Cash received checkbox or amount input

Required action:

- Confirm Cash Received

Only the store owner can confirm physical cash receipt.

### SO-16: Payment Completion and Booking Activation

Display:

- All verified digital payments
- All confirmed cash payments
- Outstanding balance
- Payment status

The Activate Booking action is enabled only when the complete required amount has been verified.

### SO-17: Payment Rejection and Correction

Required inputs:

- Rejection reason
- Confirmed amount, if partial
- Amount still due
- Notes

Submitting this screen notifies the shopper and returns the payment to a correctable state.

---

## 13. Active Booking and Parcel Receipt Screens

### SO-18: Active Booking Detail

Display:

- Booking type and status
- Shopper and parcel details
- Expected delivery date/time
- Payment status
- COD funding source
- COD amount to pay courier
- Deferred COD status
- Notes
- Audit timeline

Contextual actions:

- Mark Courier Arriving, optional
- Record COD Payment to Courier
- Receive Parcel
- Report Delivery Issue
- Cancel according to policy

### SO-19: COD Settlement Confirmation

Before receiving a COD parcel, display:

- COD amount expected by system
- COD amount requested by courier
- Funding source: shopper-prefunded cash, shopper-prefunded digital funds, or store Deferred COD funds
- Discrepancy warning

Required actions:

- Confirm COD Paid to Courier
- Report Amount Mismatch
- Reject/hold delivery according to policy

For Deferred COD, confirmation updates the record to `paid_by_store`.

### SO-20: Mandatory Parcel Photo Capture

Required UI:

- Camera preview
- Capture button
- Retake
- Flash control
- Guidance to include the parcel label and condition without unnecessarily exposing personal data

Camera capture should be required where supported. Gallery upload should be allowed only according to approved anti-fraud policy.

### SO-21: Parcel Receipt Review

Display:

- Captured photo
- Tracking number
- Parcel condition
- Received date/time
- COD settlement confirmation
- Optional condition notes

Required action:

- Confirm Parcel Received

After confirmation:

- Parcel becomes `received`.
- Capacity count increases.
- Shopper is notified.
- Pickup QR becomes available to the shopper.

### SO-22: Delivery Issue Report

Issue types:

- COD amount mismatch
- Wrong recipient or tracking number
- Parcel too large
- Damaged parcel
- Courier refused store delivery
- Courier requested unsupported payment
- Other

Allow notes and evidence photos.

---

## 14. Deferred COD Screens

### SO-23: Deferred COD Management

Tabs or filters:

- Requested
- Approved
- Paid by Store
- Reimbursement Required
- Reimbursed
- Defaulted

Display totals:

- Current amount exposed
- Number of outstanding reimbursements
- Remaining configured coverage

### SO-24: Deferred COD Detail

Display:

- Shopper and booking
- COD amount
- Snapshotted coverage limit
- Approval timestamp
- Store payment-to-courier timestamp
- Reimbursement method
- Digital reimbursement conversion fee
- Reimbursement receipt
- Current status

Required actions:

- Approve/Reject Request
- Confirm Paid Courier
- Verify Reimbursement Receipt
- Confirm Cash Reimbursement
- Mark Reimbursed
- Report Default or Dispute

---

## 15. Parcel Claim and Release Screens

### SO-25: Pickup QR Scanner

Required states:

- Scanning
- Valid QR
- Expired QR
- Wrong store
- Wrong booking state
- Already claimed
- Outstanding reimbursement
- Network/server unavailable

A scan result must be verified by the backend before parcel release.

### SO-26: Claim Verification Result

Display:

- Shopper name
- Booking reference
- Parcel information
- QR validity
- Payment status
- Deferred COD reimbursement status
- Parcel release eligibility

Required actions:

- Proceed to Release
- Collect/Verify Outstanding Payment
- Reject Release
- Report Issue

### SO-27: Parcel Release Confirmation

Confirmation must state:

- Correct parcel selected
- Shopper verified
- No required balance remains
- Parcel is being handed over

Required action:

- Confirm Parcel Released

After confirmation:

- Parcel becomes `claimed`.
- Booking becomes `completed`.
- QR code becomes unusable.
- Capacity count decreases.
- Transaction record is generated.
- Shopper is notified and prompted to rate the store.

---

## 16. Store Records, Settings, and Account Screens

### SO-28: Transactions and Earnings

Display separately:

- Service-fee earnings
- COD Cash-Conversion Fee earnings
- COD amounts handled, not treated as revenue
- Deferred COD reimbursements, not treated as revenue
- Completed bookings
- Date and booking-type filters

### SO-29: Transaction Detail

Display:

- Booking and parcel
- Service fee
- Conversion fee
- COD amount
- Payment methods
- Receipt references
- Deferred COD history
- Parcel receipt proof
- Claim completion
- Audit timeline

### SO-30: Store Settings

Required sections:

- Store identity and contact information
- Map location
- Operating hours
- Parcel capacity
- Supported parcel sizes
- Service fee
- Accepted cash/GCash/Maya methods
- Wallet QR codes and account numbers
- Digital COD prefunding toggle
- COD Cash-Conversion Fee toggle and rate
- Maximum digital COD amount
- Mixed-payment toggle
- Deferred COD toggle and maximum coverage

Required warnings:

- Setting changes affect future acceptances only.
- Existing accepted bookings retain snapshotted values.
- Disabling a method cannot invalidate already active bookings.

### SO-31: Wallet Account Setup

Required fields:

- Provider
- Account holder name
- Mobile/account number
- Payment QR image
- Active/inactive toggle

Require confirmation before replacing an account used by pending payment requests.

### SO-32: Parcel-Credit Management

Display:

- Available, reserved, and total parcel-credit balance
- Credit plans with price and included credits
- Purchase proof/reference submission
- Pending, confirmed, and rejected purchase history
- Immutable ledger history, including parcel-receipt consumption
- Low-credit and exhausted-credit explanations

Credits do not expire. Do not show renewal, grace-period, lapse, or expiration language.

### SO-33: Store Notification Center

Same shared notification behavior as SH-28, with deep links to requests, payments, parcels, Deferred COD, and parcel-credit purchases/balance.

### SO-34: Owner Profile, Help, and Logout

Required sections:

- Owner profile
- Security and password
- Verification documents status
- Notification preferences
- Help and disputes
- Terms and policies
- Log out

---

# PART III: ADMINISTRATOR DELIVERY BOUNDARY

## 17. No Administrator UI in Current Scope

AD-01 through AD-15 are retired from this UI inventory. The authorized administrator surface is the versioned REST API under `/api/v1/admin`, protected by password plus email-OTP MFA, equal administrator permissions, authorization checks, throttling, and audit logging. A future administrator web client requires a new, explicit product scope and its own design audit.

---

# PART IV: REUSABLE UI COMPONENTS AND MODALS

## 18. Shared Components

These should be designed once and reused consistently.

### CMP-01: Booking Status Timeline

Supports pending, payment required, active, parcel received, claimed, completed, declined, expired, and cancelled states.

### CMP-02: Payment Breakdown Card

Always separates service fee, COD amount, digital/cash split, conversion rate, conversion fee, and totals.

### CMP-03: Payment QR and Wallet Account Card

Supports enlarged QR, masked number, copy action, provider badge, and account-holder name.

### CMP-04: Receipt Image Uploader

Supports camera/gallery choice, preview, crop, replace, validation, progress, and upload failure.

### CMP-05: Receipt Verification Badge

States: pending, for verification, approved, rejected, partial, expired, and refunded.

### CMP-06: Booking Accept Confirmation Modal

Shows financial obligation, capacity effect, and snapshotted terms.

### CMP-07: Decline or Reject Reason Sheet

Uses predefined reasons plus optional notes.

### CMP-08: Cancel Booking Confirmation

Shows refund/fee consequence according to approved policy.

### CMP-09: COD Cash-Conversion Fee Explanation

Explains why digitally funded COD requires a separate fee and gives a calculation example.

### CMP-10: Deferred COD Agreement Modal

Shows coverage, reimbursement, conversion fee, risk, and claim restrictions.

### CMP-11: QR Scanner and Result Overlay

Supports camera permission, scanning, success, failure, expiration, and retry.

### CMP-12: Proof-of-Receipt Photo Viewer

Supports authorized viewing, zoom, timestamp, and privacy restrictions.

### CMP-13: Empty, Loading, Error, and Retry States

Required for every list and server-backed page.

### CMP-14: Destructive or Financial Action Confirmation

Required for payment verification, booking cancellation, Deferred COD approval, parcel receipt, and parcel release.

---

# PART V: NOTIFICATION SPECIFICATION

## 19. Notification Delivery Rules

Every critical event should create an in-app notification. Push notifications should be sent when permission and a valid device token are available.

Each notification record should include:

- Recipient actor and ID
- Event type
- Title
- Message
- Related booking/store/payment/credit-purchase ID
- Deep-link destination
- Read status
- Created timestamp

Financial and parcel-release actions should also create an audit record. Notifications must not be treated as proof that an action occurred; the destination page must fetch the authoritative server state.

---

## 20. Online Shopper Notifications

| Event type | Trigger | Example message | Deep link |
| --- | --- | --- | --- |
| `booking_submitted` | Shopper submits booking | Booking #[ref] was submitted. | SH-19 |
| `booking_accepted` | Owner accepts | [Store] accepted your booking. | SH-19 |
| `booking_declined` | Owner declines | Your booking was declined: [reason]. | SH-19 |
| `booking_response_expiring` | On-Demand timer nearly ends | The store has not responded yet. Your request expires in [time]. | SH-18 |
| `booking_expired` | Response/payment deadline expires | Booking #[ref] expired. Choose another store or create a new request. | SH-19 |
| `payment_required` | Accepted booking needs payment | Pay PHP [amount] before [deadline] to activate your booking. | SH-15 |
| `cash_payment_required` | Cash portion remains | Bring PHP [amount] in cash to [Store] according to the active booking terms. | SH-19 |
| `payment_receipt_submitted` | Shopper uploads receipt | Your receipt was submitted for verification. | SH-16 |
| `payment_approved` | Owner verifies payment | Payment confirmed. Booking #[ref] is now active. | SH-19 |
| `payment_rejected` | Owner rejects receipt | Your payment needs correction: [reason]. | SH-16 |
| `payment_deadline_reminder` | Payment deadline approaches | Complete payment for booking #[ref] before [time]. | SH-15 |
| `booking_active` | All activation conditions pass | [Store] is ready to receive your parcel. | SH-19 |
| `courier_redirect_reminder` | On-Demand accepted/submitted | Contact your courier and provide [Store]'s address. | SH-17 |
| `scheduled_delivery_reminder` | Expected delivery approaches | Your parcel is expected at [Store] on [date]. | SH-19 |
| `deferred_cod_approved` | Owner approves request | Deferred COD of PHP [amount] was approved. | SH-20 |
| `deferred_cod_rejected` | Owner rejects request | Deferred COD was not approved: [reason]. | SH-20 |
| `deferred_cod_paid_by_store` | Store pays courier | [Store] paid PHP [amount] to the courier. Reimbursement is required. | SH-20 |
| `deferred_cod_reimbursement_required` | Parcel received/store paid | Reimburse PHP [amount] plus applicable conversion fee before release. | SH-20 |
| `deferred_cod_reimbursed` | Owner confirms reimbursement | Your Deferred COD reimbursement was confirmed. | SH-20 |
| `parcel_received` | Owner confirms parcel receipt | Your parcel is ready for pickup at [Store]. | SH-21 |
| `pickup_qr_ready` | Parcel received and eligible | Your pickup QR code is ready. | SH-22 |
| `pickup_qr_expiring` | Active code nears expiry | Your pickup QR expires in [time]. Generate a new code if needed. | SH-22 |
| `booking_completed` | Owner releases parcel | Booking #[ref] is complete. Thank you for using AbotSari. | SH-24 |
| `rating_reminder` | Completed but unrated | How was your experience with [Store]? | SH-25 |
| `booking_cancelled` | Booking cancelled | Booking #[ref] was cancelled. | SH-19 |
| `refund_update` | Refund status changes | Your refund for booking #[ref] is [status]. | SH-27 |
| `dispute_update` | Support/dispute changes | Your report for booking #[ref] has an update. | SH-30 |

---

## 21. Store Owner Notifications

| Event type | Trigger | Example message | Deep link |
| --- | --- | --- | --- |
| `application_submitted` | Owner submits application | Your store application was submitted. | SO-06 |
| `application_approved` | Admin approves | Your store was approved. Review parcel-credit access to go live. | SO-07 |
| `application_rejected` | Admin rejects | Your application needs attention: [reason]. | SO-06 |
| `application_resubmission_required` | Admin requests changes | Replace the requested documents to continue review. | SO-04 |
| `credit_purchase_submitted` | Owner submits purchase proof | Your parcel-credit purchase is pending review. | SO-32 |
| `credit_purchase_confirmed` | Admin confirms purchase | [count] parcel credits were added to your store. | SO-32 |
| `credit_purchase_rejected` | Admin rejects purchase | Your parcel-credit purchase needs attention: [reason]. | SO-32 |
| `parcel_credits_low` | Available credits cross the warning threshold | Only [count] parcel credits are available after reservations. | SO-32 |
| `new_booking_request` | Pre-Scheduled request arrives | New booking request #[ref] needs review. | SO-10 |
| `new_on_demand_request` | Urgent request arrives | Urgent On-Demand request. Respond within [time]. | SO-10 |
| `request_response_reminder` | Owner response deadline approaches | Booking #[ref] will expire soon. | SO-10 |
| `payment_receipt_received` | Shopper uploads receipt | Verify a PHP [amount] receipt for booking #[ref]. | SO-14 |
| `payment_resubmitted` | Shopper corrects receipt | A corrected receipt was submitted for booking #[ref]. | SO-14 |
| `cash_payment_pending` | Booking awaits cash | Booking #[ref] still requires PHP [amount] cash confirmation. | SO-15 |
| `booking_activated` | All payment conditions pass | Booking #[ref] is active. | SO-18 |
| `parcel_expected_today` | Scheduled date arrives | Parcel #[ref] is expected today. | SO-18 |
| `deferred_cod_requested` | Shopper requests Deferred COD | Review a Deferred COD request for PHP [amount]. | SO-24 |
| `deferred_cod_reimbursement_submitted` | Shopper uploads reimbursement | Verify the Deferred COD reimbursement for booking #[ref]. | SO-24 |
| `parcel_pickup_reminder` | Parcel remains unclaimed | Parcel #[ref] has been waiting for [duration]. | SO-18 |
| `capacity_warning` | Store nears capacity | Your store is holding [count]/[maximum] parcels. | SO-08 |
| `booking_cancelled_by_shopper` | Shopper cancels | Booking #[ref] was cancelled by the shopper. | SO-18 |
| `dispute_opened` | Shopper reports issue | A dispute was opened for booking #[ref]. | SO-29 |
| `dispute_update` | Admin/support updates dispute | Dispute #[ref] has an update. | SO-29 |

Immediate actions performed by the owner, such as confirming a payment or releasing a parcel, should show an in-app success result even when a separate push notification to the same device is unnecessary.

---

## 22. Administrator Operational Alerts

Administrator alerts are REST API data, not UI notification designs in this scope. They must not use AD deep links. Any future client must fetch the authoritative protected resource and must not expose secrets or private file locations in an alert payload.

---

# PART VI: END-TO-END SEQUENCES

## 23. Walk-In End-to-End UI Sequence

### Shopper

```text
Home Map
-> Store Details
-> Booking Type
-> Parcel Details
-> COD and Funding
-> Payment Breakdown
-> Review
-> Active Confirmation
-> Active Booking
-> Parcel Ready
-> Pickup QR
-> Completion
-> Rating
```

### Store Owner

```text
Dashboard
-> Active Booking Detail
-> COD Settlement
-> Parcel Photo
-> Confirm Receipt
-> Pickup QR Scanner
-> Verify Claim
-> Release Parcel
```

## 24. Pre-Scheduled End-to-End UI Sequence

### Shopper

```text
Home Map
-> Store Details
-> Booking Type
-> Parcel Details
-> COD and Funding
-> Schedule
-> Estimated Breakdown
-> Submit
-> Decision Pending
-> Accepted Payment Screen
-> Receipt Upload
-> Payment Verification
-> Active Booking
-> Parcel Ready
-> Pickup QR
-> Completion
-> Rating
```

### Store Owner

```text
New Request Notification
-> Request Detail
-> Accept and Lock Terms
-> Receipt Verification Queue
-> Verify Digital Payment and/or Cash
-> Activate Booking
-> Active Booking Detail
-> COD Settlement
-> Parcel Photo
-> Confirm Receipt
-> Pickup QR Scanner
-> Verify Claim
-> Release Parcel
```

## 25. On-Demand End-to-End UI Sequence

### Shopper

```text
Home Map
-> Store Details
-> On-Demand Booking
-> Parcel and Urgent Delivery Details
-> Courier Redirection Confirmation
-> COD Funding or Deferred COD
-> Payment Breakdown
-> Submit
-> Response Timer
-> Accepted Payment or Deferred COD Status
-> Active Booking
-> Parcel Ready
-> Reimburse Deferred COD if required
-> Pickup QR
-> Completion
-> Rating
```

### Store Owner

```text
Urgent Request Notification
-> Request Detail
-> Accept/Decline
-> Approve Deferred COD if requested
-> Verify Required Payment
-> Activate Booking
-> COD Settlement or Pay Courier Using Deferred COD
-> Parcel Photo
-> Confirm Receipt
-> Verify Reimbursement
-> Pickup QR Scanner
-> Verify Claim
-> Release Parcel
```

---

# PART VII: FINAL SUMMARY

## 26. Summary of Required UI Deliverables

### Shared mobile system screens: 8

1. Splash
2. Welcome and Role Selection
3. Login
4. Shopper Registration
5. Forgot/Reset Password
6. Permission Setup
7. Terms and Policies
8. Global Offline/Error

### Online Shopper screens: 28 active requirements plus 2 retired IDs

1. Home Map
2. Store Search/List
3. Store Details
4. Booking Type Selection
5. Parcel Details
6. Parcel Size and COD Details
7. COD Funding Method
8. Schedule/Delivery Information
9. Payment Breakdown and Terms
10. Booking Review and Submit
11. Booking Submitted Confirmation
12. Retired - Walk-In Booking QR
13. Retired - In-Store Acceptance and Payment
14. Owner Decision Pending
15. Accepted Booking Payment
16. Receipt Upload and Verification
17. Urgent Delivery and Courier Redirection
18. Store Response Timer
19. Active Booking Tracker and Detail
20. Deferred COD Status and Agreement
21. Parcel Received/Ready for Pickup
22. Pickup QR Code
23. Claim Verification Result
24. Claim Completion
25. Rating and Review
26. Booking List
27. Transaction History and Receipt
28. Notification Center
29. Shopper Profile and Settings
30. Help, Dispute, and Report Issue

### Store Owner screens: 33 active requirements plus 1 retired ID

1. Owner Login/Registration Entry
2. Owner Personal Information
3. Store Information
4. Verification Document Upload
5. Application Review and Submit
6. Application Status
7. Parcel-Credit Plan and Access Activation
8. Owner Dashboard
9. Booking Management List
10. Incoming Booking Request Detail
11. Retired - Walk-In Booking Scanner
12. Accept Booking and Lock Terms
13. Payment Verification Queue
14. Payment Receipt Verification Detail
15. Cash Payment Confirmation
16. Payment Completion and Booking Activation
17. Payment Rejection and Correction
18. Active Booking Detail
19. COD Settlement Confirmation
20. Mandatory Parcel Photo Capture
21. Parcel Receipt Review
22. Delivery Issue Report
23. Deferred COD Management
24. Deferred COD Detail
25. Pickup QR Scanner
26. Claim Verification Result
27. Parcel Release Confirmation
28. Transactions and Earnings
29. Transaction Detail
30. Store Settings
31. Wallet Account Setup
32. Parcel-Credit Management
33. Store Notification Center
34. Owner Profile, Help, and Logout

### Administrator web screens: 0

Administrator UI is outside the current product scope. The protected REST API remains authorized.

### Reusable components/modals: 14

1. Booking Status Timeline
2. Payment Breakdown Card
3. Payment QR and Wallet Card
4. Receipt Uploader
5. Receipt Verification Badge
6. Booking Accept Confirmation
7. Decline/Reject Reason Sheet
8. Cancel Booking Confirmation
9. COD Cash-Conversion Explanation
10. Deferred COD Agreement
11. QR Scanner and Result Overlay
12. Proof-of-Receipt Viewer
13. Empty/Loading/Error States
14. Financial or Destructive Action Confirmation

### Notification event groups

- 27 Online Shopper notification events
- 23 Store Owner notification events
- Administrator operational alerts are REST API data and are not UI notification definitions.

### Total design inventory

```text
8 shared system screens
28 active shopper screens (plus 2 retired IDs)
33 active store owner screens (plus 1 retired ID)
0 admin screens
14 reusable components/modals
50 mobile notification event definitions
```

The first implementation priority is the shared mobile foundation, Online Shopper flow, Store Owner flow, payment verification, parcel receipt, QR claim, and notification system. Do not add an administrator web client without a newly authorized scope.
