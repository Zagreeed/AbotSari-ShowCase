# AbotSari UI Design Coverage Audit and Task Tracker


## Shopper booking delivery update — 2026-09-11

Laravel and the Expo shopper client now implement live discovery through server-confirmed activation. The August audit below is historical design coverage, not current executable behavior. Its old counts are not recomputed because no new frames could be saved: Brilliant rejected the canonical-frame creation call with **“This project is open in view-only mode: canvas edits are disabled.”** Editing requires an editor session or editable fork. No canvas modification or Android pixel verification is claimed.

| Family / task | Mobile code disposition | Brilliant follow-up |
| --- | --- | --- |
| Booking type / parcel count | Consolidated selectable states; explicit type; 1–5 parcels | Keep useful named variants; correct acceptance copy |
| All Enter Parcel Details variants | One editor with per-parcel access, saved inputs, optional fields, schedules only for Pre-Scheduled | Consolidate variants into shared editor |
| Review Parcel Details — Multiple Parcels | Parcel-list pattern reused within final Review booking | Retire as separate mandatory checkpoint |
| Review Booking variants | One editable final review with all four pricing layers | Consolidate conditional schedule/funding/instructions |
| Choose Payment Method — Mixed Cash on Delivery (`60e6f3fa279226a8`) | Canonical payment-choice screen implemented | Misnamed history content must be renamed; add real payment choices |
| Walk-In submitted | Pending booking QR then accepted payment then active | Immediate-activation copy must be replaced |
| On-Demand pending | Server ten-minute deadline, address, manual courier coordination | New canonical pending frame required |
| Accepted payment | Final prices/differences, grouped obligations, accepted account/optional QR, cancellation | New canonical accepted-payment frame required |
| Verification | Reference and/or image evidence, partial/cash outstanding, rejection/correction, refund states | New canonical verification frame required |
| Failure/recovery | Input preserved; original-key retry; server-confirmed closure after restart; terminal status | New correction/offline/unknown/terminal frames required |

- [x] Connect real store pages, detail, availability and paginated ratings; retain map/address search.
- [x] Implement canonical five-step wizard and resumable server-driven status/payment/booking QR.
- [x] Resolve bounded code review: Android Back, payment draft retention, scroll reset, accessible choice detail, activation copy.
- [x] Update public API, generated contract/mobile types, product policy and UI inventory.
- [ ] Save canonical payment-choice, On-Demand pending, accepted-payment, verification and failure frames once Brilliant is editable.
- [ ] Correct/retire the older Brilliant copy and mandatory parcel-review checkpoint.
- [ ] Capture small/standard/large Android widths, 200% text, TalkBack, keyboard/safe areas, reduced motion and real native QR/proof upload in a development build. No adb/emulator/AVD is installed in the available SDK.

## Audit snapshot

| Field | Value |
| --- | --- |
| Audit date | 2026-08-19 |
| UI inventory compared | `apps/backend/ABOTSARI_UI_PAGES_AND_NOTIFICATION_SPECIFICATION.md` |
| Product/backend reference | `knowledge/01-product/ABOTSARI_APP_SPECIFICATION.md`, Laravel code, and Pest tests |
| Brilliant source inspected | `main.bl` in the currently open Brilliant project |
| Brilliant inventory inspected | 35 top-level frames and 2,716 elements after UI-P0-02; the canonical decision board is `UI-P0-01 / Foundation Decisions / Resolved` |
| Inspection type | Layer, text, structure, rendered-frame review, foundation-decision implementation, and duplicate-family canonicalization |

This document is the working design gap register. It records which required interfaces have a credible normal-state design, which exist only partially, which need correction, and which do not exist in Brilliant yet.

It does not claim that a frame is implemented in the mobile application. “Done” below means the required normal-state design is present in Brilliant. Interaction wiring, responsive behavior, and runtime behavior were not tested.

## Status legend

| Status | Meaning |
| --- | --- |
| **Done** | A clear, usable normal-state frame covers the main specification requirement. Global loading/error/permission variants may still be outstanding. |
| **Partial** | A related frame exists, but required content, states, actions, or workflow logic are missing. |
| **Redesign** | A frame exists but contains misleading, contradictory, duplicated, inaccessible, or stale behavior/copy. |
| **Missing** | No matching UI was found in the inspected Brilliant project. A link, icon, list card, or sentence that mentions a feature does not count as its screen. |
| **Extra / decision needed** | Brilliant contains a design that is not defined by the UI inventory or conflicts with the current product/backend contract. |
| **Gated** | The design is absent and must not be prioritized without the required product-owner authorization. |
| **Retired** | The identifier is preserved for traceability but is not a current UI requirement and must not be designed. |

## Executive coverage summary

### Required screens and reusable components

| Inventory | Total | Done | Partial or redesign | Missing/gated |
| --- | ---: | ---: | ---: | ---: |
| Shared system screens | 8 | 1 | 3 | 4 |
| Online Shopper screens | 28 | 2 | 17 | 9 |
| Store Owner screens | 33 | 0 | 2 | 31 |
| Reusable components/modals | 14 | 0 | 4 | 10 |
| **Total active UI requirements** | **83** | **3** | **26** | **54** |

Historical August retired/out-of-scope inventory (SH-12 and SH-13 reinstated by the September update): SO-11 remains retired; all 15 proposed Administrator web screens are outside the current product scope.

### Notifications

- Complete notification-center designs: **0**.
- Fully designed notification event treatments: **0 of 50 mobile events**.
- Existing fragments: a home-screen bell/badge, a Profile “Notifications” row, a Deferred COD label, and “we’ll notify you” explanatory copy.
- Those fragments do not cover notification lists, unread states, push previews, event-specific copy, or deep-link behavior.

### Main conclusion

The Brilliant file is a strong early **Shopper visual exploration**, not yet a complete system design. It has useful foundations for authentication, store discovery, a simplified booking flow, history, claim completion, and rating. The Store Owner operational app—the priority user in the Brilliant design brief—is almost entirely absent. Payment verification, parcel receipt, QR scanning/release, Deferred COD, reusable states, and notifications are also absent.

## Resolved source-of-truth decisions

UI-P0-01 resolved these conflicts on 2026-08-16. Laravel behavior and Pest tests remain authoritative for executable behavior. The Brilliant decision board `UI-P0-01 / Foundation Decisions / Resolved` carries the same rules for designers.

### DEC-01: Walk-In creation and acceptance (superseded 2026-09-11)

Walk-In creation is pending. SH-12 booking QR and SH-13 acceptance/payment are active requirements. Owner acceptance consumes the 24-hour booking QR, reserves capacity/credit and moves to `payment_required`. Only confirmed required payments activate the booking. Existing immediate-activation Brilliant copy is stale.

### DEC-02: Subscription versus parcel credits

- UI inventory: SO-07, SO-32, AD-07, and multiple notifications use subscription/renewal/expiry language.
- Current backend/product decision: commercial access uses non-expiring parcel credits with reservation-aware availability and an immutable ledger.
- **Resolution:** all UI and notification language uses non-expiring parcel credits. SO-07 and SO-32 cover plans, proof submission, pending review, balance, purchase history, and ledger history. Renewal, expiry, grace-period, and lapse states are removed.

### DEC-03: Pre-Scheduled activation (corrected 2026-09-11)

Pre-Scheduled submission is pending, owner acceptance moves to `payment_required`, and confirmed required payments move to active. Do not invent a response countdown. Correct any Brilliant “Active immediately” copy.

### DEC-04: Administrator delivery

- UI inventory: proposes 15 administrator web pages and labels them review-only.
- Current product/backend specification: administrator delivery is an authorized REST API scope; no administrator web UI is part of the backend scope.
- **Resolution:** Administrator delivery is REST API only. AD-01 through AD-15 are removed from the active UI inventory. A web client requires a new, explicit scope.

### DEC-05: Verification channel

- UI inventory: recommends mobile-number OTP for Shopper registration.
- Brilliant: contains separate Shopper and Store Owner **email** verification screens.
- **Resolution:** Shopper and Store Owner registration uses a six-digit email OTP with a 15-minute expiry and five-attempt cap. Password recovery uses the registered email and a reset link. The existing Brilliant email-verification frames are valid normal-state references.

## Existing Brilliant frame disposition

This list groups duplicates and variants so duplicate canvases are not mistaken for additional requirement coverage.

| Brilliant frame/group | Count | Maps to | Disposition |
| --- | ---: | --- | --- |
| Splash Redesign | 1 | SYS-01 / onboarding | Redesign: interactive onboarding is mixed into a session-restoration splash. |
| Role Selection Redesign | 1 | SYS-02 | Partial: actions do not exactly match the required entry choices. |
| Shopper Login Redesign | 1 | SYS-03 | Partial: normal state only. |
| Store Owner Login Redesign | 1 | SYS-03 / SO-01 | Partial: normal state only; incomplete-application entry is absent. |
| Registration Screens | 1 group / 2 screens | SYS-04 / SO-02 | Shopper base form done; Owner form partial. |
| Shopper Verify Email | 1 | SYS-04 verification state | Correct normal-state channel; add invalid, expired, throttled, resend, network, and success variants later. |
| Store Owner Verify Email | 1 | SO-02 verification state | Correct normal-state channel; add invalid, expired, throttled, resend, network, and success variants later. |
| UI-P0-01 / Foundation Decisions / Resolved | 1 | UI-P0-01 | Done: canonical DEC-01 through DEC-05 board using the AbotSari theme and approved typography fallback. |
| Shopper Home | 1 | SH-01 / SH-02 | Partial. |
| Store Pin Selected | 1 | SH-03 collapsed state | Partial variant. |
| Store Sheet Expanded | 1 | SH-03 expanded state | Partial variant. |
| Active Bookings | 1 | SH-19 / SH-26 | Partial. |
| Booking History | 1 | SH-26 / SH-27 | Partial. |
| Booking History Details — Single Parcel | 1 | SH-27 | Partial. |
| Booking History Details — Bulk Booking | 1 | SH-27 | Partial. |
| Shopper Profile | 1 | SH-29 | Partial. |
| Show Claim QR | 1 | SH-22 | Strong active-state design; other states missing. |
| Cancel Request Confirmation | 1 | CMP-08 / CMP-14 | Partial. |
| SH-04 / Booking Type Selection / Walk-In Selected — Canonical | 1 | SH-04 | Partial canonical source. |
| SH-04 / Booking Type Selection / Pre-Scheduled Selected — Variant | 1 | SH-04 state | Explicit state grouped with the canonical source. |
| SH-04 / Booking Type Selection / On-Demand Selected — Variant | 1 | SH-04 state | Explicit state grouped with the canonical source. |
| SH-05 / Parcel Details / Superseded Legacy | 1 | SH-05 / SH-06 | Preserved for traceability and explicitly excluded as a source frame. |
| SH-05 / Parcel Count / Single Selected — Canonical | 1 | Multi-parcel extension to SH-05 | Canonical single-parcel selection state. |
| SH-05 / Parcel Count / Bulk Selected — Variant | 1 | Multi-parcel extension to SH-05 | Explicit bulk-selection state grouped with the canonical source. |
| SH-05 / Parcel Details / Bulk Item Entry — Variant | 1 | SH-05 / SH-06 | Partial bulk item-entry state. |
| SH-05 / Parcel Details / Bulk Review — Canonical | 1 | SH-05 / SH-06 | Canonical bulk review source. |
| SH-10 / Booking Review / Walk-In Single — Canonical | 1 | SH-10 | Canonical Walk-In single-parcel review source. |
| SH-10 / Booking Review / Walk-In Bulk — Variant | 1 | SH-10 | Explicit Walk-In bulk state. |
| SH-10 / Booking Review / Pre-Scheduled Bulk — Variant (UI-P0-03) | 1 | SH-10 | Explicit Pre-Scheduled bulk state; contradictory activation copy remains assigned to UI-P0-03. |
| SH-11 / Booking Submitted Confirmation / Walk-In Active — Canonical | 1 | SH-11 | Canonical Walk-In confirmation; three identical copies removed. |
| SH-05 / Parcel Details / Pre-Scheduled Single — Variant | 1 | SH-05 / SH-06 / SH-08 | Partial explicit variant. |
| SH-05 / Parcel Details / Pre-Scheduled Bulk — Variant | 1 | SH-05 / SH-06 / SH-08 | Partial explicit variant. |
| SH-14 / Owner Decision Pending / Pre-Scheduled — Canonical | 1 | SH-14 | Strong partial; response-window detail is missing. |
| Claim / Confirmed | 1 | SH-24 | Done normal state. |
| Rating / Create | 1 | SH-25 | Done normal state. |

## Shared system screen inventory

| ID | Required screen | Status | Brilliant evidence | Gap / next action |
| --- | --- | --- | --- | --- |
| SYS-01 | Splash Screen | Redesign | Splash Redesign | Separate passive session restoration from onboarding. Add loading, offline, maintenance, update-required, session-found, and no-session outcomes. |
| SYS-02 | Welcome and Role Selection | Partial | Role Selection Redesign | Required actions are “Continue as Online Shopper,” “Register as Store Owner,” and “Log in.” Current cards imply both roles can simply continue and say roles can be switched later. |
| SYS-03 | Login | Partial | Shopper Login Redesign; Store Owner Login Redesign | Add invalid credentials, lockout, unverified, inactive-store, and network-error variants. Use email as the identifier. |
| SYS-04 | Shopper Registration | Done | Shopper Registration; Shopper Verify Email | Email and mobile number are required; verification uses the six-digit email OTP. Add non-normal verification states in a later state-coverage task. |
| SYS-05 | Forgot and Reset Password | Missing | Login links only | Design registered-email entry, reset-link landing, new password, success, invalid/expired token, throttled, and network states. |
| SYS-06 | Permission Setup | Missing | None | Design location, notification, camera, and photo-library education; granted, denied, permanently denied, and Open Settings states. |
| SYS-07 | Terms, Privacy, and Booking Policy Viewer | Missing | Terms/Profile links only | Design document index and viewer for all seven required policies. |
| SYS-08 | Global Offline and Error Screen | Missing | None | Design retry, safe return, cached-booking mode, unknown-result financial state, and server-unavailable state. |

## Online Shopper screen inventory

| ID | Required screen | Status | Brilliant evidence | Gap / next action |
| --- | --- | --- | --- | --- |
| SH-01 | Shopper Home Map | Partial | Shopper Home | Has map, markers, search, availability chips, store cards, and bell. Add map/list toggle, recenter, canonical filters, denied-location, no-results, offline-cache, and unavailable-store states. |
| SH-02 | Store Search and List Results | Partial | Nearby Stores sheet on Shopper Home | No dedicated results view. Cards lack the complete rating, address, hours, payment, COD conversion, Deferred COD, and unavailable-reason detail. |
| SH-03 | Store Details | Partial | Store Pin Selected; Store Sheet Expanded | Strong visual base. Add COD Cash-Conversion Fee rate/explanation, maximum digital COD, parcel-size/capacity rules, full booking terms, reviews, and unavailable reasons. |
| SH-04 | Booking Type Selection | Partial | Base, Pre-Scheduled-selected, and On-Demand-selected frames | Good state variants. Make payment timing, acceptance requirement, Deferred COD eligibility, response window, and limitations explicit for every card. |
| SH-05 | Parcel Details Form | Partial | Parcel Details and integrated variants | Courier, tracking, description, parcel count, and size exist. Add optional notes, manual-entry acknowledgement, validation messages, and complete expected-delivery behavior. |
| SH-06 | Parcel Size and COD Details | Partial | Parcel Details and integrated variants | Size/COD toggle and amount appear in examples. Add invalid/over-limit/zero states and explicit “amount must match courier” warning. |
| SH-07 | COD Funding Method | Missing | Service-fee payment selector is not COD funding | Design full cash, GCash, Maya, mixed funding, and eligible Deferred COD. Include live mixed-total validation and cash-conversion explanation. |
| SH-08 | Schedule and Delivery Information | Partial | Pre-Scheduled Parcel Details screens | Pre-Scheduled date/time exists. Only Pre-Scheduled sends schedules; visit/response deadlines belong in status and On-Demand notes remain optional. |
| SH-09 | Payment Breakdown and Terms | Missing | Simplified service-fee summary only | Design all required service fee, COD, cash/digital split, conversion rate/fee, digital total, cash total, deadline, fee explanation, and terms rows. |
| SH-10 | Booking Review and Submit | Partial / Redesign | Review and Review — Integrated variants | Add Shopper identity, schedule, complete financial breakdown, edit-per-section actions, and type-specific reminders. Correct the Pre-Scheduled activation copy. |
| SH-11 | Booking Submitted Confirmation | Partial / Redesign | Four Confirmed frames; Pre-Scheduled Pending Approval | Walk-In normal state is strong, but duplicate frames reuse Walk-In copy. Consolidate into type-specific Walk-In, Pre-Scheduled, and On-Demand outcomes. |
| SH-12 | Walk-In Booking QR | Missing in Brilliant / implemented in mobile | Server-issued booking credential | Restore QR frame with 24-hour expiry; keep claim QR distinct. |
| SH-13 | In-Store Acceptance and Payment | Missing in Brilliant / implemented in mobile | Accepted payment status | Final prices before payment; confirmation required for activation. |
| SH-14 | Owner Decision Pending | Partial | Pre-Scheduled Pending Approval | For On-Demand show the server deadline; do not invent a Pre-Scheduled countdown. Add submitted-details access, fee estimate details, cancel eligibility, declined, and expiry outcomes. |
| SH-15 | Accepted Booking Payment | Missing | None | Design accepted status, wallet choice, enlarged QR, copyable number, full totals, deadline, receipt guidance, and cash instructions. |
| SH-16 | Receipt Upload and Verification Status | Missing | None | Design upload form and no-receipt, uploading, verifying, approved, rejected, partial, expired, and resubmission states. |
| SH-17 | Urgent Delivery and Courier Redirection | Missing | Small reminder sentences only | Design delivery status, courier contact, ETA, destination, rider note, required warning, copy address, map directions, and confirmation checkbox. |
| SH-18 | Store Response Timer | Partial | On-Demand card in Active Bookings | A countdown fragment exists. Create the focused response screen with request summary, courier reminder, cancellation, accepted, declined, expired, and choose-another-store outcomes. |
| SH-19 | Active Booking Tracker and Detail | Partial | Active Bookings; history details; approval timeline | Build one canonical status-aware detail screen with the complete booking/parcel/payment/Deferred COD timeline and contextual action region. |
| SH-20 | Deferred COD Status and Agreement | Missing | Labels only | Design requested through defaulted/reimbursed states, coverage snapshot, fee, agreement, reimbursement method, payment, and receipt upload. |
| SH-21 | Parcel Received and Ready for Pickup | Partial | Ready card and Claim QR summary | Create a focused ready screen with address, hours, receipt time, authorized proof thumbnail, outstanding balance warning, and pickup-QR action. |
| SH-22 | Pickup QR Code | Partial | Show Claim QR | Strong active state with countdown and regenerate action. Add expired, refreshing, used, ineligible, reimbursement-blocked, and server-unavailable states; use 10-minute backend TTL. |
| SH-23 | Claim Verification Result | Missing | None | Design verified, payment-required, failed/retry, already-claimed, and server-unavailable Shopper results. |
| SH-24 | Claim Completion | Done | Claim / Confirmed | Strong normal-state completion with timestamp, payment confirmation, transaction context, rating action, and booking-details action. |
| SH-25 | Rating and Review | Done | Rating / Create | Has 1–5 stars, optional review, booking context, submit, and later action. Add already-rated/edit-policy states when policy is finalized. |
| SH-26 | Booking List | Partial | Active Bookings; Booking History | Current tabs do not match required Pending, Payment Required, Active, Ready, Completed, and Cancelled/Declined filters. Add outstanding-action badges consistently. |
| SH-27 | Transaction History and Receipt | Partial | Booking History; single/bulk detail | Good cash examples and timelines. Add full conversion-fee, wallet-reference, Deferred COD reimbursement, claim timestamp, and share/download treatment. |
| SH-28 | Notification Center | Missing | Bell/badge and Profile row only | Design all/unread tabs, rows, event icons, time, unread state, mark-all-read, pagination/empty/error, and deep-link behavior. |
| SH-29 | Shopper Profile and Settings | Partial | Shopper Profile | Has identity/contact rows, notification link, sessions, help, policies, logout, and deactivate. Add change mobile/password, permissions, notification preferences, and destructive confirmation flows. |
| SH-30 | Help, Dispute, and Report Issue | Missing | Help link only | Design category selection, related booking, description, evidence upload, contact details, submitted status, and dispute updates. |

## Store Owner screen inventory

The absence of Store Owner operational UI is the largest design gap. Only authentication/account-entry work exists.

| ID | Required screen | Status | Brilliant evidence | Gap / next action |
| --- | --- | --- | --- | --- |
| SO-01 | Owner Login and Registration Entry | Partial | Store Owner Login Redesign | Add explicit Start Application, Continue Incomplete Application, and Forgot Password actions and states. |
| SO-02 | Owner Personal Information | Partial | Store Owner Registration | Add government-ID type/number if still required by the UI contract; confirm separation between account data and private application documents. |
| SO-03 | Store Information | Missing | None | Design identity, address/barangay, map pin, contact, hours, and store photo. |
| SO-04 | Verification Document Upload | Missing | None | Design required business permit, government ID, barangay clearance, store photo, upload progress, invalid, and replacement states. |
| SO-05 | Application Review and Submit | Missing | None | Design read-only review, edit links, agreements, missing requirement warnings, and submit confirmation. |
| SO-06 | Application Status | Missing | None | Design draft, submitted, under review, approved, rejected, and changes-requested/resubmission states. |
| SO-07 | Access / Parcel-Credit Activation | Missing / redesign spec | None | Replace subscription language with current parcel-credit plans, proof submission, pending review, and activated credit balance. |
| SO-08 | Store Owner Dashboard | Missing | None | Design requests, urgent requests, payments, active bookings, expected/ready parcels, Deferred COD exposure, capacity, credits, and earnings without clutter. |
| SO-09 | Booking Management List | Missing | None | Design all required tabs, filters, urgent indicators, and empty/loading/error states. |
| SO-10 | Incoming Booking Request Detail | Missing | None | Design full financial/liquidity/capacity context plus accept, decline, and Deferred COD decisions for Pre-Scheduled and On-Demand only. |
| SO-11 | Retired - Walk-In Booking Scanner | Retired | None | Do not design. Walk-In has no booking QR or owner-acceptance transition; SO-25 remains the parcel-release scanner. |
| SO-12 | Accept Booking and Lock Terms | Missing | None | Design snapshots, cash obligation, capacity effect, confirmation, conflict, stale quote, and no-longer-eligible states. |
| SO-13 | Payment Verification Queue | Missing | None | Design queue rows, urgency, duplicate warning, filters, and empty/error states. |
| SO-14 | Payment Receipt Verification Detail | Missing | None | Design receipt zoom, expected-versus-submitted comparison, wallet verification warning, partial confirmation, and rejection reasons. |
| SO-15 | Cash Payment Confirmation | Missing | None | Design physical cash amounts, owner-only confirmation, partial/mismatch, and confirmation modal. |
| SO-16 | Payment Completion and Booking Activation | Missing | None | Design verified components, outstanding balance, disabled/enabled activation, and success/conflict outcomes. |
| SO-17 | Payment Rejection and Correction | Missing | None | Design reason, confirmed amount, outstanding amount, notes, and notification consequence. |
| SO-18 | Active Booking Detail | Missing | None | Design parcel/payment/COD/Deferred COD/audit content with contextual operational actions. |
| SO-19 | COD Settlement Confirmation | Missing | None | Design expected-versus-courier amount, funding source, mismatch warning, confirm/report/hold actions. |
| SO-20 | Mandatory Parcel Photo Capture | Missing | None | Design camera, flash, capture, retake, privacy guidance, permission errors, and anti-fraud policy states. |
| SO-21 | Parcel Receipt Review | Missing | None | Design photo, tracking, condition, time, COD settlement, notes, and final confirmation. |
| SO-22 | Delivery Issue Report | Missing | None | Design issue type, notes, evidence, submit, and submitted status. |
| SO-23 | Deferred COD Management | Missing | None | Design status tabs and exposure/outstanding/remaining coverage totals. |
| SO-24 | Deferred COD Detail | Missing | None | Design request, coverage snapshot, timestamps, method, fee, receipt, state, and all required decisions. |
| SO-25 | Pickup QR Scanner | Missing | None | Design permission, scanning, valid, expired, wrong store/state, used, reimbursement-blocked, and unavailable states. |
| SO-26 | Claim Verification Result | Missing | None | Design identity/parcel/payment/reimbursement/release eligibility with proceed, collect, reject, and report actions. |
| SO-27 | Parcel Release Confirmation | Missing | None | Design final four-point confirmation, release action, success, conflict, and unknown-server-result handling. |
| SO-28 | Transactions and Earnings | Missing | None | Design revenue versus handled/reimbursed funds separation, completed counts, filters, and empty/error states. |
| SO-29 | Transaction Detail | Missing | None | Design fee, COD, payment, receipt, Deferred COD, proof, claim, and audit detail. |
| SO-30 | Store Settings | Missing | None | Design all store, capacity, fee, payment, wallet, COD, mixed-payment, and Deferred COD settings with snapshot warnings. |
| SO-31 | Wallet Account Setup | Missing | None | Design provider, holder, number, QR, active state, replace confirmation, and pending-payment warning. |
| SO-32 | Parcel Credits and Purchase History | Missing / redesign spec | None | Replace subscription dates/renewal with balance, reserved/available credits, plans, purchases, proof status, and immutable ledger history. |
| SO-33 | Store Notification Center | Missing | None | Reuse the notification center with owner event filters and deep links. |
| SO-34 | Owner Profile, Help, and Logout | Missing | None | Design profile, password/security, document status, preferences, help/disputes, policies, logout, and deactivation constraints. |

## Administrator delivery boundary

Administrator delivery is REST API only. AD-01 through AD-15 are outside the current UI scope and must not be designed unless a future product decision explicitly authorizes a separate web client.

## Reusable component and modal inventory

| ID | Component | Status | Evidence / task |
| --- | --- | --- | --- |
| CMP-01 | Booking Status Timeline | Partial | Approval timeline and history timelines exist, but no reusable full-state component covers payment, receipt, claim, failure, and terminal states. |
| CMP-02 | Payment Breakdown Card | Partial | Existing cards mainly show the service fee. Build the complete COD, cash/digital split, conversion rate/fee, and total variants. |
| CMP-03 | Payment QR and Wallet Account Card | Missing | Design normal, enlarged QR, masked/copy number, provider, account holder, and unavailable states. |
| CMP-04 | Receipt Image Uploader | Missing | Design camera/gallery, preview, crop, replace, validation, progress, and failure states. |
| CMP-05 | Receipt Verification Badge | Missing | Design pending, verifying, approved, rejected, partial, expired, and refunded variants. |
| CMP-06 | Booking Accept Confirmation Modal | Missing | Design financial obligation, liquidity, capacity, snapshot, confirm, and conflict variants. |
| CMP-07 | Decline or Reject Reason Sheet | Missing | Design predefined reasons, notes, required validation, and destructive confirmation. |
| CMP-08 | Cancel Booking Confirmation | Partial | Current On-Demand cancel sheet has a reason and actions but does not clearly show refund/fee consequences. |
| CMP-09 | COD Cash-Conversion Fee Explanation | Missing | Design plain-language explanation and calculation example. |
| CMP-10 | Deferred COD Agreement Modal | Missing | Design coverage, reimbursement, fee, risk, restriction, acceptance, and cancellation behavior. |
| CMP-11 | QR Scanner and Result Overlay | Missing | A QR display screen exists, but no scanner or result overlay exists. |
| CMP-12 | Proof-of-Receipt Photo Viewer | Missing | Design authorized view, zoom, timestamp, privacy, loading, and unavailable states. |
| CMP-13 | Empty, Loading, Error, and Retry States | Missing | No systematic state set was found. Create it before expanding list/detail screens. |
| CMP-14 | Destructive or Financial Action Confirmation | Partial | The cancel sheet is one destructive example; payment, Deferred COD, receipt, and release variants are missing. |

## Notification event design checklist

All items below are **not designed**. Completing an item means the event has an in-app row/card treatment, push preview, title/body length behavior, timestamp/read state, and verified deep-link destination. Build the notification-center shell and shared event template first; do not create 50 unrelated layouts.

### Online Shopper events — 27

- [ ] `booking_submitted` → SH-19
- [ ] `booking_accepted` → SH-19
- [ ] `booking_declined` → SH-19
- [ ] `booking_response_expiring` → SH-18
- [ ] `booking_expired` → SH-19
- [ ] `payment_required` → SH-15
- [ ] `cash_payment_required` → SH-19
- [ ] `payment_receipt_submitted` → SH-16
- [ ] `payment_approved` → SH-19
- [ ] `payment_rejected` → SH-16
- [ ] `payment_deadline_reminder` → SH-15
- [ ] `booking_active` → SH-19
- [ ] `courier_redirect_reminder` → SH-17
- [ ] `scheduled_delivery_reminder` → SH-19
- [ ] `deferred_cod_approved` → SH-20
- [ ] `deferred_cod_rejected` → SH-20
- [ ] `deferred_cod_paid_by_store` → SH-20
- [ ] `deferred_cod_reimbursement_required` → SH-20
- [ ] `deferred_cod_reimbursed` → SH-20
- [ ] `parcel_received` → SH-21
- [ ] `pickup_qr_ready` → SH-22
- [ ] `pickup_qr_expiring` → SH-22
- [ ] `booking_completed` → SH-24
- [ ] `rating_reminder` → SH-25
- [ ] `booking_cancelled` → SH-19
- [ ] `refund_update` → SH-27
- [ ] `dispute_update` → SH-30

### Store Owner events — 23

- [ ] `application_submitted` → SO-06
- [ ] `application_approved` → SO-07, rewrite for parcel credits
- [ ] `application_rejected` → SO-06
- [ ] `application_resubmission_required` → SO-04
- [ ] `credit_purchase_submitted` → SO-32
- [ ] `credit_purchase_confirmed` → SO-32
- [ ] `credit_purchase_rejected` → SO-32
- [ ] `parcel_credits_low` → SO-32
- [ ] `new_booking_request` → SO-10
- [ ] `new_on_demand_request` → SO-10
- [ ] `request_response_reminder` → SO-10
- [ ] `payment_receipt_received` → SO-14
- [ ] `payment_resubmitted` → SO-14
- [ ] `cash_payment_pending` → SO-15
- [ ] `booking_activated` → SO-18
- [ ] `parcel_expected_today` → SO-18
- [ ] `deferred_cod_requested` → SO-24
- [ ] `deferred_cod_reimbursement_submitted` → SO-24
- [ ] `parcel_pickup_reminder` → SO-18
- [ ] `capacity_warning` → SO-08
- [ ] `booking_cancelled_by_shopper` → SO-18
- [ ] `dispute_opened` → SO-29
- [ ] `dispute_update` → SO-29

Administrator operational alerts are REST API data and are not UI notification designs in the current scope.

## Existing design problems to correct

### RED-01: Incorrect Pre-Scheduled copy and state

One integrated review frame says “Pre-Scheduled Booking” and “Active immediately after confirmation.” That is incorrect. Pre-Scheduled starts pending and requires owner acceptance. Nearby confirmation frames also display Walk-In-specific content and must not be used as Pre-Scheduled or On-Demand confirmations.

### RED-02: Duplicate frames without a canonical source — Resolved by UI-P0-02

Resolved on 2026-08-19. Seven identical top-level copies were removed. The surviving SH-04, SH-05, SH-10, SH-11, and SH-14 frames are requirement-prefixed and labeled as canonical, explicit variant, or superseded legacy. The two integrated Review frames were retained because they are distinct Walk-In-bulk and Pre-Scheduled-bulk states; the latter is explicitly tagged for the copy correction in UI-P0-03.

### RED-03: Wizard steps hide required financial decisions

The current flow compresses booking into four steps and often moves directly from parcel details to review. The service-fee payment selector is not a substitute for SH-07 COD Funding or SH-09 Payment Breakdown. Create explicit type-aware financial steps when COD, mixed funding, digital payment, conversion fees, or Deferred COD applies.

### RED-04: Navigation does not match the required information architecture

The Shopper bottom bar is icon-only and visually appears to prioritize Home, bookings/package, History, and Profile. The required navigation is Home, Bookings, Notifications, and Profile. Move History under Bookings or Profile, add Notifications, and label every destination consistently.

### RED-05: Store Owner-first accessibility is not represented

The design brief says to design for older Store Owners first, with 18 px default body text, labeled critical actions, large touch targets, and one task per screen. Brilliant has no Store Owner operational workflow, and many Shopper frames use 11–13 px body/caption text. Establish accessible tokens and validate all future Owner screens at 390×844 before duplicating them.

### RED-06: Splash and onboarding are conflated

The Splash frame contains onboarding copy and a “Get started” action. A true splash/session-restoration state should be passive and short-lived; onboarding/welcome should own the explanatory copy and call to action.

### RED-07: Store details omit important money and eligibility explanations

The expanded store sheet is visually strong but does not fully expose the COD Cash-Conversion Fee, maximum digital COD, parcel-size rules, booking terms, and machine-readable unavailable reasons. These directly affect whether a Shopper should proceed.

### RED-08: State coverage is mostly absent

Most screens show only a successful populated state. Empty, loading, offline, permission-denied, validation, rejected, expired, duplicate, conflict, server-unknown, and retry states must be designed as reusable variants, especially around money, QR verification, parcel receipt, and release.

## Prioritized, agent-ready task queue

Use these IDs when assigning work. A task is complete only when its named frames, required variants, and acceptance checks are present and reviewed.

### P0 — Correct the foundation before adding more screens

- [x] **UI-P0-01 — Resolve DEC-01 through DEC-05.** Resolved in the product/UI specifications and recorded in Brilliant as `UI-P0-01 / Foundation Decisions / Resolved` on 2026-08-16.
- [x] **UI-P0-02 — Canonicalize and de-duplicate the Brilliant file.** Completed in Brilliant on 2026-08-19: removed seven identical top-level copies, grouped the retained booking-type, parcel-count, and booking-review states, and requirement-prefixed the surviving canonical/variant frames. The Pre-Scheduled review variant is retained and tagged for UI-P0-03.
- [x] **UI-P0-03 — Fix Pre-Scheduled state/copy.** Completed in Brilliant on 2026-08-20: updated `SH-10 / Booking Review / Pre-Scheduled Bulk — Variant` to state that the request is sent to the store for approval, renamed the primary action to “Submit booking request,” and aligned its submission outcome with `SH-14 / Owner Decision Pending / Pre-Scheduled — Canonical`.
- [x] **UI-P0-04 — Establish accessible mobile tokens.** Completed in Brilliant on 2026-08-20: added `UI-P0-04 / Accessible Mobile Tokens / Canonical` and the `abotsari-accessible-mobile` design system with Plus Jakarta Sans (Manrope fallback), 16 px Shopper and 18 px Store Owner body styles, 48–56 px target guidance, high-contrast text, and labeled Pending/Active/Completed/Declined badges.
- [x] **UI-P0-05 — Rebuild Shopper navigation.** Completed in Brilliant on 2026-08-20: rebuilt canonical Shopper navigation on Home, Bookings, History, and Profile as labeled Home, Bookings, Alerts, and Profile destinations; History is now nested under Bookings.
- [x] **UI-P0-06 — Separate Splash from Welcome.** Completed in Brilliant on 2026-08-21: added canonical passive SYS-01 session-restoration outcomes (loading, session found, offline cached, maintenance, update-required, and no-session) and a separate SYS-02 welcome entry with Shopper, Store Owner, and login actions. The earlier mixed Splash and role-selection frames are marked superseded legacy.
- [x] **UI-P0-07 — Build CMP-13 reusable states.** Completed in Brilliant on 2026-08-21: added the canonical empty, skeleton/loading, inline-error, full-page-error, offline-cached, retry, and unknown-result state catalogue, including the no-duplicate safety treatment for financial and parcel actions.
- [x] **UI-P0-08 — Build the canonical type-aware booking wizard map.** Completed in Brilliant on 2026-08-21: added the canonical Walk-In, Pre-Scheduled, and On-Demand paths, explicit COD funding/payment-breakdown gates, and Deferred COD agreement rule; Pre-Scheduled remains pending until owner acceptance and On-Demand retains its 10-minute response window.

### P1 — Complete the Shopper core journey

- [ ] **UI-P1-01 — Finish discovery.** SH-01, SH-02, and SH-03 content, filters, availability reasons, and states.
- [ ] **UI-P1-02 — Finish parcel and schedule entry.** SH-05, SH-06, and every SH-08 type variant with validation.
- [ ] **UI-P1-03 — Design COD and payment decisions.** SH-07, SH-09, CMP-02, CMP-03, CMP-09, and CMP-10.
- [ ] **UI-P1-04 — Finish review and type-specific confirmation.** SH-10 and SH-11 for all three booking types.
- [ ] **UI-P1-05 — Design accepted payment and receipt verification.** SH-15, SH-16, CMP-04, and CMP-05.
- [ ] **UI-P1-06 — Design On-Demand urgency.** SH-17 and SH-18 with the canonical 10-minute response window.
- [ ] **UI-P1-07 — Design the full active booking tracker.** SH-19 and CMP-01 across every status and failure path.
- [ ] **UI-P1-08 — Design Deferred COD Shopper states.** SH-20 and agreement/payment/receipt variants.
- [ ] **UI-P1-09 — Finish pickup and claim.** SH-21, all SH-22 states, SH-23, and the existing SH-24 transition.
- [ ] **UI-P1-10 — Finish records and account support.** SH-26 through SH-30, including full transaction detail, notifications, settings, and dispute submission.

### P2 — Build the Store Owner application and operations

- [ ] **UI-P2-01 — Finish Owner entry and application.** SO-01 through SO-06 with private-document states.
- [ ] **UI-P2-02 — Design parcel-credit access.** Reconciled SO-07 and SO-32 plus proof submission and ledger history.
- [ ] **UI-P2-03 — Design Owner dashboard and request intake.** SO-08 through SO-10 and SO-12; SO-11 is retired.
- [ ] **UI-P2-04 — Design payment verification.** SO-13 through SO-17 and CMP-03 through CMP-07.
- [ ] **UI-P2-05 — Design custody receipt.** SO-18 through SO-22 and CMP-12/CMP-14 variants.
- [ ] **UI-P2-06 — Design Deferred COD operations.** SO-23 and SO-24.
- [ ] **UI-P2-07 — Design QR verification and release.** SO-25 through SO-27 and CMP-11/CMP-14, including backend-unknown safety states.
- [ ] **UI-P2-08 — Design Owner records and settings.** SO-28 through SO-34.

### P3 — Notifications

- [ ] **UI-P3-01 — Design the shared notification center shell.** Shopper and Owner tabs/filters, unread state, pagination, empty/loading/error, and mark-all-read.
- [ ] **UI-P3-02 — Create event-family templates.** Booking, payment, parcel, QR, Deferred COD, application/access, dispute, and security/alert families.
- [ ] **UI-P3-03 — Map and review all 50 mobile event definitions.** Verify title, message, variable overflow, icon, severity, actor, and deep link.
- [ ] **UI-P3-04 — Design push previews and permission education.** Include disabled permission and Open Settings paths.
- [ ] **UI-P3-05 — Reconcile UI event names with backend notification types.** Do not silently invent an event-name translation in the client.

### P4 — Future Administrator web client, outside current scope

- [ ] **UI-P4-01 — Obtain a new explicit product authorization before proposing any Administrator web-client inventory or design.**

## Definition of done for a Brilliant UI task

A design task may be checked off only when:

1. The canonical frame is named with its requirement ID, such as `SH-16 / Receipt Verification / Rejected`.
2. The normal, loading, empty, validation/error, offline, and relevant terminal states are present.
3. Copy matches the current booking/payment/parcel/Deferred COD state machine.
4. Financial amounts are visibly separated and never hide the COD Cash-Conversion Fee inside the service fee.
5. Irreversible financial, parcel-receipt, cancellation, and release actions have confirmation states.
6. Store Owner-critical controls use readable text, labels, and 48–56 px touch targets.
7. The design shows the authoritative next action and does not imply that a push notification, QR scan, wallet screenshot, or unknown server response proves completion.
8. Duplicate frames have been removed or marked as explicit variants of one canonical screen.
9. The completed frame is re-audited against this tracker and its status is updated from Missing/Partial/Redesign to Done.

## Recommended next assignment

Continue with **UI-P0-03 through UI-P0-08**. After those are resolved, assign **UI-P2-03 — Store Owner dashboard and request intake** and **UI-P2-05 — custody receipt** before producing more Shopper polish. Those tasks address the largest product-risk gap and honor the Store Owner-first design direction.
