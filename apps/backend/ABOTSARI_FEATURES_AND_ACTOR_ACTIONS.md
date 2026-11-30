# AbotSari Feature and Actor Action Specification

## Document Purpose

This document converts the AbotSari manuscript into a structured feature reference that an AI agent, developer, or analyst can scan reliably. It defines the application actors, modules, actions, responsibilities, workflow rules, system-generated behavior, and scope limitations.

## Source and Status

- Source: `AbotSari Final Manuscript w_AS.pdf`
- Formal module count: 12
- Primary application roles: Online Shopper/User, Sari-Sari Store Owner, Administrator
- Courier Rider: external stakeholder; not an application user in the current scope
- Status: initial requirements reference; decisions and state rules must be validated before implementation

## Product Summary

AbotSari connects online shoppers with nearby verified sari-sari stores that receive and temporarily hold parcels on the shopper's behalf. The system supports booking, parcel receipt, QR-based claiming, optional Deferred COD, notifications, store earnings, and administrative oversight.

## Actor Definitions

### Online Shopper/User

Creates a booking, selects a nearby store, monitors parcel status, claims the parcel using QR verification, and rates the store.

### Sari-Sari Store Owner

Registers and manages a store, receives and safeguards parcels, responds to bookings, verifies claims, manages optional Deferred COD, and tracks transactions and earnings.

### Administrator

Uses a protected administrative web interface to review stores, manage subscriptions and listings, monitor platform activity, view logs, and access analytics. Administrative capabilities are authorization-sensitive and should be reviewed before immediate development.

### Courier Rider

Delivers parcels to the selected store but does not directly use AbotSari in the current design. The shopper must manually inform the courier about an alternate delivery location.

## Module Inventory

| # | Module | User | Store Owner | Admin |
|---:|---|:---:|:---:|:---:|
| 1 | Account Management | Yes | Yes | Yes |
| 2 | Store Management | View limited information | Yes | Yes |
| 3 | Map and Store Discovery | Yes | No | No |
| 4 | Booking Management | Yes | Yes | No |
| 5 | Parcel Management | Claim-related actions | Yes | No |
| 6 | Deferred COD Management | Request/reimburse | Configure/manage | No |
| 7 | Subscription Management | No | Subscribe/view | Manage |
| 8 | Push Notification Management | Yes | Yes | Yes |
| 9 | Rating and Review Management | Rate/review/view | View | View |
| 10 | Transaction History Management | View | View/earnings | View as needed |
| 11 | Log Management | No | No | Yes |
| 12 | Analytics Management | No | No | Yes |

## 1. Account Management

### Online Shopper/User actions

- Register an account using name, email, mobile number, and password.
- Log in.
- View account details.
- Update account information.
- Receive account-related notifications.

### Store Owner actions

- Register an account.
- Log in.
- View account details.
- Update account information.
- Continue to store registration and document submission.

### Administrator actions

- Log in through the protected administrator interface.
- Maintain an authenticated administrative session.
- Access protected administrative modules only after authorization.

### Expected system behavior

- Validate required fields and email format.
- Prevent duplicate email registration.
- Hash passwords.
- Authenticate credentials.
- Restrict administrative functions to authorized administrators.

## 2. Store Management

### Store Owner actions

- Register a store.
- Submit store information.
- Submit required verification documents, including government-issued ID, store photo, and barangay clearance.
- View store profile.
- Update store settings.
- Configure accepted payment methods.
- Set operating hours.
- Set service fee.
- Set parcel capacity limit.
- Enable or disable Deferred COD.
- Set maximum Deferred COD coverage.
- View store application status and rejection remarks.

### Administrator actions - review before development

- Review pending store applications.
- Inspect submitted store information and verification documents.
- Approve a store application.
- Reject a store application.
- Add rejection remarks.
- Notify the applicant of the decision.

### Rules

- A store remains inactive while awaiting review.
- Only an approved store with an active subscription should be listed as a verified pickup point.
- A full-capacity store should be unavailable for new bookings.

## 3. Map and Store Discovery

### Online Shopper/User actions

- View the interactive store map.
- View nearby verified sari-sari stores.
- Select a store marker.
- View store information: name, photo, operating hours, accepted payment methods, service fee, capacity/availability, ratings, and reviews.
- View unavailable stores.
- Select an available store for booking.

### Expected system behavior

- Display only approved stores with active subscriptions.
- Display store markers based on location data.
- Show capacity-based availability.
- Hide stores whose subscriptions have lapsed or whose listings are deactivated.

## 4. Booking Management

### Common User actions

- Select a booking type.
- Enter parcel details manually.
- Select a store.
- Enter the expected delivery date or schedule.
- Review and submit a booking.
- View active bookings and booking details.
- View booking status.
- Cancel a booking when cancellation rules allow it.
- Receive booking confirmation, rejection, cancellation, and status notifications.

### Walk-In Booking

- Visit the store before delivery.
- Provide parcel details and expected delivery date.
- Pay the service fee in cash.
- Pay the COD amount in cash when applicable.
- Confirm the booking.

### Pre-Scheduled Booking

- Create a booking in advance through the app.
- Provide parcel details and delivery schedule.
- Select GCash, Maya, or cash at the store as the intended payment method.
- Submit the request for store-owner approval.
- Receive the store-owner decision.

### On-Demand Booking

- Create an urgent booking while away from home.
- Enter parcel information.
- Select a nearby available store.
- Pay the service fee through GCash or Maya when required.
- View the store response timer.
- Wait for the store owner to accept or decline.
- Inform the courier manually about the alternate delivery location.

### Store Owner actions

- Receive booking notifications.
- View pending, active, and completed bookings.
- View booking details.
- Accept a booking request.
- Decline a booking request.
- Provide or trigger a decline reason.
- Manage bookings according to store availability and capacity.
- Respond to urgent On-Demand Booking requests.

### Booking state concepts

- Pending/awaiting store decision.
- Accepted/confirmed.
- Declined.
- Cancelled.
- Awaiting parcel.
- Parcel received.
- Claimed and completed.

The exact state machine, valid transitions, response timeout, capacity reservation, and cancellation rules require confirmation before backend implementation.

## 5. Parcel Management

### Store Owner actions

- Prepare to receive a parcel.
- Log parcel receipt.
- Confirm courier delivery.
- Capture a parcel photo.
- Upload and retain timestamped proof of receipt.
- View parcel information.
- Update parcel status.
- Mark the parcel as received.
- Notify the user that the parcel is ready for pickup.
- Open the QR scanner.
- Scan and verify the user's claim QR code.
- Reject invalid, expired, mismatched, or already-used QR codes.
- Release the parcel after successful verification.
- Mark the parcel as claimed.
- Complete the booking.

### Online Shopper/User actions

- View parcel readiness.
- View parcel and booking status.
- Generate or display the unique claim QR code.
- Present the QR code to the store owner.
- Claim the parcel after successful verification.

### QR verification rules

- The QR code must be unique to the booking.
- The QR code should be time-limited.
- The scan must match the correct user, booking, and parcel.
- A used or expired QR code must not release a parcel.

## 6. Deferred COD Management

Deferred COD is optional and is generally associated with On-Demand Booking.

### Online Shopper/User actions

- Request Deferred COD.
- Check whether the request is supported by the selected store.
- Allow the store owner to advance the COD amount to the courier.
- Reimburse the store owner upon parcel pickup.
- Confirm or have the reimbursement recorded.

### Store Owner actions

- Enable or disable Deferred COD.
- Set the maximum COD coverage amount.
- Review Deferred COD requests.
- Check whether the requested COD amount is within the configured limit.
- Pay the COD amount to the courier on the user's behalf.
- Record the advanced COD amount.
- Receive reimbursement from the user.
- Mark the Deferred COD record as reimbursed.

### Limitations

- GCash and Maya payments occur outside the app.
- Payment confirmation is manual unless a payment integration is added later.
- The system records reimbursement but does not technically or legally enforce recovery of unpaid amounts.

## 7. Subscription Management

### Store Owner actions

- Subscribe to the AbotSari platform.
- View subscription status.
- View subscription expiration date.
- Renew a subscription.

### Administrator actions - review before development

- View all subscriptions.
- View active, lapsed, and grace-period subscriptions.
- Monitor expiration dates.
- Manage store subscriptions.
- Deactivate a store listing after subscription lapse.
- Hide inactive stores from the user map.
- Preserve existing booking access when a store is removed from discovery, subject to final policy.

### Rule

An active subscription is required for a store to remain visible as an available pickup point.

## 8. Push Notification Management

### All supported actors

- Receive push notifications.
- View notification history.

### User notification events

- Booking created.
- Booking accepted.
- Booking rejected.
- Booking cancelled or changed.
- Parcel received.
- Parcel ready for pickup.
- Parcel status changed.
- System-related events.

### Store Owner notification events

- New booking request.
- Booking cancellation or change.
- On-Demand Booking request.
- Parcel-related event.
- System alert.

### Administrator notification events

- System-level alerts and administrative events, to be defined.

## 9. Rating and Review Management

### Online Shopper/User actions

- Rate a store from 1 to 5 stars after a completed transaction.
- Submit an optional written review.
- View store ratings and reviews.

### Store Owner actions

- View ratings and reviews received.
- Monitor customer feedback.

### Administrator actions - review before development

- View store ratings and reviews.
- Monitor customer feedback.
- Decide whether moderation, editing, hiding, or dispute handling is required.

## 10. Transaction History Management

### Online Shopper/User actions

- View completed bookings.
- View previous stores used.
- View transaction dates.
- View amounts paid.
- View parcel and booking details.

### Store Owner actions

- View transaction history.
- View completed bookings.
- View service-fee transactions.
- View earnings summary.
- Filter or view earnings for a selected period.
- View Deferred COD records.
- Track reimbursements.

## 11. Log Management

### Administrator actions - review before development

- View platform logs.
- View system activity.
- Review recorded user, store-owner, and administrator actions.
- Monitor platform operation.

Logs should be protected from ordinary users and should record actor, action, target record, timestamp, and result where appropriate.

## 12. Analytics Management

### Administrator actions - review before development

- View total registered users.
- View total bookings.
- View bookings per month.
- View booking-type breakdown.
- View active stores.
- View platform statistics.
- Monitor overall platform usage.

## System-Generated Actions

- Validate account and booking data.
- Authenticate users and administrators.
- Apply role and authorization checks.
- Filter stores by approval, subscription, listing status, and capacity.
- Create and link booking, parcel, payment-reference, QR, notification, rating, review, and earnings records.
- Track booking and parcel status.
- Reserve or release store capacity according to finalized rules.
- Generate unique, time-limited claim QR codes.
- Validate QR ownership, booking match, parcel match, expiration, and prior use.
- Send notifications after defined events.
- Save proof-of-receipt metadata and photos.
- Record Deferred COD advances and reimbursements.
- Calculate or summarize transaction and earnings data.
- Record administrative activity logs.

## External or Out-of-Scope Actions

- The app does not connect directly to courier systems.
- The app does not automatically redirect a courier or change a third-party delivery address.
- The shopper must contact or inform the courier manually.
- Parcel details are entered manually; the app does not retrieve them automatically from Shopee, Lazada, TikTok Shop, or similar platforms.
- There is no built-in payment gateway in the documented scope.
- GCash and Maya transfers occur outside the app and are manually confirmed.
- Subscription billing automation is outside the current scope.
- In-app messaging between shoppers and store owners is outside the current scope.
- The system supports small and medium parcels within the store's capacity.
- Disputes, damaged parcels, missing parcels, force majeure, and failed reimbursement require explicit policy and implementation decisions.

## Authorization Requirements

The following must be protected by role-based authorization and, where appropriate, policy checks:

- Administrator login and every admin endpoint.
- Store application review, approval, rejection, and document access.
- Subscription and store-listing administration.
- Account or store deactivation.
- Platform logs and analytics.
- Store-owner access to only their own store, bookings, parcels, earnings, and documents.
- User access to only their own profile, bookings, parcels, QR codes, payments, and history.
- Parcel release only after valid QR verification and matching ownership.

## Open Decisions Before Backend Development

1. Final role and authentication architecture.
2. Exact booking and parcel status transitions.
3. QR generation timing, expiration, regeneration, and reuse rules.
4. Capacity calculation and reservation behavior.
5. Payment confirmation fields and proof requirements for cash, GCash, and Maya.
6. On-Demand response timeout and timeout result.
7. User behavior when a parcel is not claimed.
8. Store responsibility and dispute workflow for damaged or missing parcels.
9. Deferred COD repayment deadline and handling of unpaid balances.
10. Subscription billing method and grace-period rules.
11. Admin account deactivation, store suspension, and booking suspension rules.
12. Review moderation and dispute handling.
13. Complete notification event catalog.
14. Whether the courier will receive a future application role.

## AI Implementation Guidance

When using this document as context, an AI agent should:

1. Treat the feature list as an initial requirements baseline, not as a finalized database or API contract.
2. Preserve the separation between User, Store Owner, and Administrator permissions.
3. Mark administrator functionality as review-only until explicitly approved.
4. Never allow a client-side role value alone to authorize a protected action.
5. Model booking, parcel, payment, QR, notification, rating, review, subscription, and audit records as related but separately validated concerns.
6. Ask for clarification when an open decision affects data integrity, money, parcel release, or authorization.
7. Keep external courier actions and external wallet transfers explicitly manual unless integrations are later approved.
