import {
  linesIn,
  longestWord,
  measure,
  resolve,
  roles,
} from '../scripts/measure-text';
import tokens from '../src/theme/tokens.json';
import { WIDEST_TALLY_WORD } from '../src/features/store-owner/owner-home';
import {
  WIDEST_COUNT,
  WIDEST_TAB_LABEL,
} from '../src/features/store-owner/owner-bookings';
import { WIDEST_PARCEL_TAB } from '../src/features/store-owner/parcels/parcels';

// Budgets are the text width left after each container's chrome, computed from
// tokens.json. Screen widths: 360pt is the tight case (several breakpoints are
// `width < 360` / `width < 390` and strict), 390pt is the reference device.
const budget = {
  alertsFilterTab: 136, // NotificationCenter All/Unread @360: (328 after px-4, less the track's p-1) / 2, less the tab's px-3
  alertsHeading: 296, // NotificationCenter empty/error panel heading @360: less px-4 and the panel's p-4 (p-6 empty panel: 280)
  alertsChip: 228, // A row's "New" chip @360: less px-4, the row's p-4, the 24pt icon, gap-3, the chip's px-2 and the title's gap-2
  storeDetailTile: 130, // store-sheet detail(): (320-8)/2 - p-3 - border
  bookingOptionPill: 270, // store-sheet booking-type pill @360: sheetBody less the border, pl-1, the 24pt icon circle, gap-2 and pr-3
  paymentPill: 274, // store-sheet payment pill @360: sheetBody less the border, pl-2, the 16pt mark, gap-2 and pr-3
  parcelSizeTile: 114, // Choice tile inside BookingGroup @360
  choiceRow360: 196, // Choice booking row @360 after the w-6 icon column
  typeCard360: 212, // BookingTypeCard text column @360 after p-3
  typeCard390: 242, // ...and @390
  scheduleRow: 200, // parcel-details schedule Pressable
  confirmationTitle: 328, // booking-submitted on AppScreen @360 after px-4
  confirmationPill: 252, // ...inside the store card p-4, then the chip's px-3, 16pt icon and gap-1
  footerButton: 260, // AppButton @360 after px-4, the icon and both gap-2
  halfButton: 80, // ...and one of PayToCard's two-up compact buttons, after its px-3, its 20pt icon and the gap
  screenTitle: 268, // BookingPage title @360 after px-4, min-w-target, gap-3
  stepRow: 252, // StepRow title @360 after px-4, panel p-4, gap-3 and the 32pt circle
  guideStep: 244, // PaymentGuide step title @360 after px-4, panel p-4, gap-3 and the 24pt circle
  stepRowBadged: 197, // ...and again once the current step's NOW badge takes its share
  heroAmount: 296, // AmountHero money line @360 after px-4 and the panel's own p-4
  payToValue: 296, // PayToCard account number, same column
  providerTab: 132, // ProviderTabs: one of two tabs @360 after px-4, the track's p-1, gap-2 and the tab's own px-3
  evidenceChip: 144, // EvidenceStrip status chip label @390 after the card p-4, strip p-3, the mark, gap-2 and the chip's px-3
  timelineRow: 252, // BookingTimeline: the text column @360 inside the card p-4, after the 32pt node and gap-3
  detailRow: 296, // Line: the whole row inside a panel's p-4 @360, shared by its label and value
  stripRow: 272, // A parcel or evidence row @360: less px-4, the SectionCard's p-4 and the strip's p-3
  timelineRow320: 212, // ...the same timeline text column at 320pt, which is where a nested row has to hold
  alertButton: 232, // AlertToast's action @360 after the scrim's p-6, the card's p-6 and the button's px-4
  alertBody: 264, // ...the card's own text column, which may wrap
  fundingNotice: 244, // InlineNotice inside a COD BookingGroup @360, after px-4, p-4, p-3, the 20pt icon and gap-2
  noticeBody: 296, // Notice @360 after px-4 and the panel's own p-4
  disclosureSummary: 228, // A parcel Disclosure's summary @360: less px-4, the SectionCard's p-4, the Disclosure's px-4, the 24pt caret and gap-3
  sectionButton: 228, // An AppButton inside a SectionCard @360: footerButton less the card's own p-4
  claimHint: 304, // The claim screen's mint hint strip @360 after px-4 and its own px-3
  claimPanel: 280, // The released panel @360 after px-4 and the panel's p-6
  claimQrPlaceholder: 232, // The QR's loading square, sized min(width-88, 300) — 232 at the 320pt case
  heroPanelBody: 212, // BookingHero's status panel @360: less px-4, the hero's p-4, the panel's p-4, the 40pt disc and gap-3
  screenRow: 328, // A Line sitting straight on the screen column @360, after px-4 alone
  confirmationInfo: 264, // booking-submitted's Info body @360: less px-4, its p-4, the 20pt icon and gap-3
  reviewAmountRow: 296, // AmountRow inside a BookingGroup @360, after px-4 and the group's p-4
  screenNotice: 276, // InlineNotice on the screen column @360: less px-4, its p-3, the 20pt icon and gap-2
  countdownPill: 228, // CountdownPill's text column @360: less px-4, its p-4, the 56pt ring and gap-3
  lockedFeeRow: 204, // LockedCashFee's text column @360: less px-4, the BookingGroup's p-4, the row's p-3, a 24pt icon, a 20pt lock and both gap-3
  categoryField: 204, // the closed 'What's inside?' dropdown @360: groupBody less border-2, px-3, the 20pt icon and caret and two gap-3
  categoryRow: 206, // an open dropdown row @360: groupBody less the border, px-3, the 20pt icon and check and two gap-3
  dateField: 116, // an Expected arrival field @360: (296 - gap-3)/2, less px-3 and the border
  groupTitle: 264, // BookingGroup title @360: 296 less the 24pt icon and gap-2
  groupBody: 296, // BookingGroup description or a full-width control @360: less px-4 and the group's p-4
  groupButton: 264, // a ghost AppButton across a BookingGroup @360: groupBody less the button's px-4
  sheetBody: 320, // store sheet column @360: less the sheet's px-5
  // A weekly-hours row: sheetBody less the panel border and px-3, the gap-3, and the widest hours
  // value ("10:30 AM – 10:30 PM", about 140pt in semibold caption).
  weekDay: 142,
  codRow: 262, // a COD row in the store sheet @360: sheetBody less the border, px-3, the 20pt icon and gap-3
  reviewBody: 286, // the Reviews section @360: sheetBody less its border and px-4
  navSlot: 78, // one of four nav destinations @360: (360 - px-4 - the bar's px-2) / 4
  nearbyName: 156, // nearby ticket card text column: cardWidth 232 less px-3, the 40pt tile and gap-3
  welcomeCopy: 294, // layout.welcomeCopyMaxWidth, the centred welcome headline's measure
  authColumn: 328, // welcome/auth column @360: less the screen's px-4
  roleCardText: 202, // a role card's text @360: authColumn less the border, p-4, the 48pt icon, two gap-3 and the 20pt caret
  authDivider: 240, // the sign-in divider label @360: authColumn less two gap-3 and room for both rules
  storeCardText: 244, // StoreCard's text column @360: less px-4, the card's p-4, the 40pt icon tile and gap-3
  listCard: 294, // BookingCard's inner column @360: less px-4, the card's 1pt border either side and its p-4
  listChip: 250, // a StatusChip alone on its wrapped row in that column: listCard less the chip's px-3, 16pt icon and gap-1
  listIconRow: 274, // a footer fact or "View details" in that column: listCard less the 16pt icon and gap-1
  listButton: 234, // a quick action across the card @360: listCard less the button's px-4, 20pt icon and gap-2
  bookingsTab320: 54, // one of two segments @320: (288 - the track's p-1 - gap-1) / 2, less px-3, 16pt icon, gap-2 and the count chip with its gap
  filterPill: 254, // a history filter pill wrapped onto its own row @360: 328 less px-3, the border, two 16pt icons and two gap-2
  optionSheet: 328, // the filter sheet's title @360, after its px-4
  emptyPanel: 280, // the empty-state panel @360: less px-4 and the panel's p-6
  emptyButton: 248, // ...and a button across it, less the button's px-4
  sheetTitle: 268, // a decision sheet's title @360: 328 less the 48pt icon disc and gap-3
  sheetButton: 264, // a full-width sheet action @360: 328 less the button's px-4 and its 20pt icon gap
  trackerColumn: 60, // one of five tracker stages @360: 360 less px-4, the card's border and p-3, over 5
  trackerCaption: 190, // the tracker's sentence @360: 302 less gap-2 and the "All steps" toggle (~104pt)
  trackerToggle: 70, // the toggle's own label: its min-w-target less px-2, the 16pt caret and gap-1
  endedHeading: 256, // the ended-booking heading @360: less px-4, the card's p-4 and the panel's p-5
  endedFact: 272, // "Nothing was charged" @360: listCard-width row less the 16pt icon and gap-2
  navPage: 328, // a page title or full-width button on the Profile page @360, after px-4
  pillLabel: 66, // the widest filter-pill value: the one-row sum below holds with it
};

// The three History filter pills share one row at 360pt: 328pt, less the two gap-2. Each pill is
// px-2 either side, a 1pt border, the 16pt icon and gap-1; only the status pill adds a caret.
it('keeps the three history filter pills on one row at 360pt', () => {
  const pill = (text: string, caret = false) =>
    16 +
    2 +
    16 +
    4 +
    (caret ? 4 + 16 : 0) +
    Math.round(
      measure(text, ...resolve('font-jakarta-semibold text-metadata')),
    );
  const widest = (texts: string[], caret = false) =>
    Math.max(...texts.map((text) => pill(text, caret)));
  const row =
    widest(
      ['All statuses', 'Completed', 'Cancelled', 'Declined', 'Expired'],
      true,
    ) +
    widest(['Date', '7 days', '30 days', '90 days']) +
    widest(['Newest', 'Oldest']) +
    2 * 8;
  expect(row).toBeLessThanOrEqual(328);
});

// `Line`'s value is `font-jakarta-semibold text-body-shopper`: the token says 16/400 but the
// family class makes it 600, and SemiBold advances are wider. Measuring the role name alone
// under-measured every pair in this file by ~2%, so the classes are resolved instead.
const LINE_VALUE = 'font-jakarta-semibold text-body-shopper';
const lineValue = (text: string) => measure(text, ...resolve(LINE_VALUE));

const width = (text: string, role: keyof typeof roles) =>
  measure(text, roles[role][0], roles[role][1]);
const lines = (text: string, role: keyof typeof roles, fits: number) =>
  linesIn(text, roles[role][0], roles[role][1], fits);

const singleLine = [
  ['All', 'label', budget.alertsFilterTab],
  ['Unread', 'label', budget.alertsFilterTab],
  ['Turn on notifications', 'label', budget.footerButton],
  ['Mark all read', 'label', budget.footerButton],
  ['Show older notifications', 'label', budget.footerButton],
  ["Notifications didn't load", 'sectionTitle', budget.alertsHeading],
  ['No notifications yet', 'sectionTitle', budget.alertsHeading - 16],
  ['All caught up', 'sectionTitle', budget.alertsHeading - 16],
  ['Alerts', 'screenTitle', budget.screenTitle],
  ['06:00 - 21:00', 'caption', budget.storeDetailTile],
  ['Hours not provided', 'caption', budget.storeDetailTile],
  ['Closed today', 'caption', budget.storeDetailTile],
  ['From ₱25', 'caption', budget.storeDetailTile],
  ['Up to ₱1,500', 'caption', budget.storeDetailTile],
  ['Walk-In', 'metadata', budget.bookingOptionPill],
  ['Pre-Scheduled', 'metadata', budget.bookingOptionPill],
  ['On-Demand', 'metadata', budget.bookingOptionPill],
  ['Envelope', 'caption', budget.parcelSizeTile],
  ['Standard box', 'caption', budget.parcelSizeTile],
  ['Payable on delivery', 'caption', budget.choiceRow360],
  ['Parcel already paid for', 'caption', budget.choiceRow360],
  ['Cash on Delivery (COD)', 'label', budget.choiceRow360],
  ['Choose date and time', 'bodyShopper', budget.scheduleRow],
  ['Booking request sent', 'display', budget.confirmationTitle],
  // A walk-in sends nothing: it hands the shopper a QR to carry to the store.
  ['Booking QR ready', 'display', budget.confirmationTitle],
  // A screen title that wraps pushes the screen's own actions below the fold.
  ['Booking QR', 'screenTitle', budget.screenTitle],
  ['Payment required', 'screenTitle', budget.screenTitle],
  ['Pay at the store', 'screenTitle', budget.screenTitle],
  ['Upload receipt', 'screenTitle', budget.screenTitle],
  ['Waiting for the store', 'screenTitle', budget.screenTitle],
  // The payment amount must never wrap or shrink: it is the whole point of the screen.
  ['Cash due at the store', 'metadata', budget.heroAmount],
  ['Paying at the store', 'label', budget.noticeBody],
  ['Total to pay in cash', 'bodyShopper', budget.detailRow],
  ['₱12,345.00', 'moneyTabular', budget.heroAmount],
  ['₱888,888.88', 'moneyTabular', budget.heroAmount],
  ['+639171234567', 'bodyShopper', budget.payToValue],
  ['Open booking QR', 'label', budget.footerButton],
  ['View booking status', 'label', budget.footerButton],
  ['Copy store address', 'label', budget.footerButton],
  ['Choose another store', 'label', budget.footerButton],
  ['Back to my bookings', 'label', budget.footerButton],
  ['View pending booking', 'label', budget.footerButton],
  ['Cancel booking request', 'label', budget.footerButton],
  ["I've paid — upload receipt", 'label', budget.footerButton],
  ['Submit for verification', 'label', budget.footerButton],
  ['Resubmit receipt', 'label', budget.footerButton],
  // The action the footer offers while the rest of the step is still below the fold.
  ['See the rest of this step', 'label', budget.footerButton],
  // PayToCard's pair sit side by side, so each gets well under half the row — and the icon
  // inside the button takes its share too, which is what wrapped "Copy number" (92pt) onto a
  // second line. The accessible name carries the full phrase; only this is drawn.
  ['Copy', 'label', budget.halfButton],
  ['Show', 'label', budget.halfButton],
  ['Hide', 'label', budget.halfButton],
  // The pre-scheduled roadmap. Only the middle step carries the NOW badge, and it is also the
  // longest, so it is the one measured against the tighter column.
  // The walk-in confirmation's steps share that column. None carries the NOW badge.
  ['Show your booking QR at the store', 'label', budget.stepRow],
  ['The owner accepts it', 'label', budget.stepRow],
  ['Pay at the counter', 'label', budget.stepRow],
  ['Track it in your bookings', 'label', budget.stepRow],
  ['Request sent', 'label', budget.stepRow],
  ['Store reviews your request', 'label', budget.stepRowBadged],
  ['Pay online', 'label', budget.stepRow],
  // The confirmation chip carries the booking type alone: paired with the status it needed
  // 264pt of the 272 the card had, so any font scale above 1.0 wrapped the badge.
  ['Pre-Scheduled', 'metadata', budget.confirmationPill],
  ['On-Demand', 'metadata', budget.confirmationPill],
  ['Walk-In', 'metadata', budget.confirmationPill],
  // ...and the status it shows instead when the hero has not already said it.
  ['Waiting for store acceptance', 'metadata', budget.confirmationPill],
  ['Status unavailable', 'metadata', budget.confirmationPill],
  ['Valid for 23h 58m', 'metadata', budget.confirmationPill],
  ['Booking active', 'screenTitle', budget.screenTitle],
  // The parcel grid puts two labelled columns side by side from 390pt up, so its labels are
  // the tightest copy on the status screen.
  ['Parcel description', 'caption', budget.stripRow],
  ['Deferred — payable later', 'caption', budget.stripRow],
  ['Size unavailable', 'caption', budget.stripRow],
  // A badge that wraps stops reading as a badge, so every status the evidence strip can show
  // has to hold one line — including the neutral label an unrecognised status falls back to.
  ['For verification', 'caption', budget.evidenceChip],
  ['Cash outstanding', 'caption', budget.evidenceChip],
  ['Status unavailable', 'caption', budget.evidenceChip],
  ['Recorded', 'caption', budget.evidenceChip],
  // The booking timeline gives each milestone the card's full width, so both its label and its
  // Philippine-time stamp hold one line — the row this replaced ran its stamp off the screen.
  ['Request sent', 'label', budget.timelineRow],
  ['Store accepted', 'label', budget.timelineRow],
  ['Booking active', 'label', budget.timelineRow],
  ['Parcel 5 received', 'label', budget.timelineRow],
  ['Parcel 5 claimed', 'label', budget.timelineRow],
  ['Parcel 5 expired', 'label', budget.timelineRow],
  ['Parcel 5 COD paid by store', 'label', budget.timelineRow],
  ['COD paid by store', 'label', budget.timelineRow],
  ['Booking completed', 'label', budget.timelineRow],
  // The hero's own chip. It is the one badge that names the booking's status beside the store
  // name, and it was a hardcoded "Active" until a completed booking kept claiming to be running.
  ['Active', 'caption', budget.evidenceChip],
  ['Completed', 'caption', budget.evidenceChip],
  // The claim screen. Its title names the task rather than the record, because the shopper
  // arrives here holding a phone out to somebody.
  ['Claim your parcel', 'screenTitle', budget.screenTitle],
  ['Claim your parcels', 'screenTitle', budget.screenTitle],
  ['Parcel released', 'sectionTitle', budget.claimPanel],
  ['Parcels released', 'sectionTitle', budget.claimPanel],
  ['Loading your claim QR…', 'caption', budget.claimQrPlaceholder],
  ['Skip to next parcel', 'label', budget.footerButton],
  ['Replace this QR', 'label', budget.footerButton],
  ['Refresh booking status', 'label', budget.footerButton],
  ['5 of 5 done', 'metadata', budget.confirmationPill],
  // Claim actions. The per-parcel one sits under its own card; "claim all" sits under the last
  // of them, inside the Parcels card, so it has 32pt less to work with.
  ['Claim parcel 5', 'label', budget.footerButton],
  ['Claim all 5 parcels', 'label', budget.sectionButton],
  // Custody, in the shopper's words. Every one of these is a parcel Disclosure's summary, and a
  // summary that wraps pushes the claim button under it further down the card.
  ['Awaiting delivery', 'caption', budget.disclosureSummary],
  ['Held by the store', 'caption', budget.disclosureSummary],
  ['Released to you', 'caption', budget.disclosureSummary],
  ['Reservation expired', 'caption', budget.disclosureSummary],
  // Size moved out of the summary and into a row of its own inside the record.
  ['Parcel size', 'caption', budget.stripRow],
  // The parcel group's heading and its count share the row, so each gets half of it.
  ['Your parcels', 'label', budget.timelineRow / 2],
  ['5 of 5 received', 'caption', budget.timelineRow / 2],
  ['Sep 19, 2026, 4:30 PM PHT', 'caption', budget.timelineRow],
  ['Rejected', 'caption', budget.evidenceChip],
  ['Paid', 'caption', budget.evidenceChip],
  // A claimed parcel's receipt stamp, which sits nested inside the milestone row. The
  // two-column `Line` needed 282pt of that 252pt column and broke "Received" after the
  // seventh letter; `variant="compact"` stacks it and drops both halves to metadata, so
  // each holds its own line at the tight width.
  ['Received', 'metadata', budget.timelineRow320],
  ['Sep 19, 2026, 4:30 PM PHT', 'metadata', budget.timelineRow320],
  // The notice's own action. It closes the notice and lands on the control it named, so its
  // label has to survive the scrim's padding, the card's padding and the button's own.
  ['Take me there', 'label', budget.alertButton],
  ['Go to review', 'label', budget.alertButton],
  // On-Demand's roadmap now reads as a lifecycle, so its titles sit in the same 32pt-circle row
  // the other step lists use.
  ['Store answers your request', 'label', budget.stepRow],
  ['Pay the service fee online', 'label', budget.stepRow],
  // The deferred reimbursement's fee lines. `variant="compact"` stacks them, so each half gets
  // the whole row rather than what the other leaves.
  ['Cash-conversion fee', 'metadata', budget.detailRow],
  ['Deferred COD premium', 'metadata', budget.detailRow],
  ['GCash later', 'caption', budget.detailRow],
  // ...and the same charge on the review step, where it is an AmountRow label.
  ['Deferred COD premium', 'caption', budget.reviewAmountRow],
  // Each parcel's own fee on the review step, also an AmountRow label.
  ['Parcel fee', 'caption', budget.reviewAmountRow],
  // Parcel contents. The one-word categories hold a line; the rest are in `prose` below.
  ['Documents', 'label', budget.categoryRow],
  ['Clothing', 'label', budget.categoryRow],
  ['Electronics', 'label', budget.categoryRow],
  ['Health', 'label', budget.categoryRow],
  ['Other', 'label', budget.categoryRow],
  ["What's inside?", 'sectionTitle', budget.groupTitle],
  ['Expected arrival', 'sectionTitle', budget.groupTitle],
  ['From', 'label', budget.dateField],
  ['To', 'label', budget.dateField],
  ['Pick date', 'bodyShopper', budget.dateField],
  ['Sep 30, 2026', 'bodyShopper', budget.dateField],
  ['Use these dates for all parcels', 'label', budget.groupButton],
  // The review step stacks label over value, so each takes the group's whole width.
  ['Contents', 'caption', budget.groupBody],
  ['Not specified', 'bodyShopper', budget.groupBody],
  ['Dec 30, 2026 – Jan 2, 2027', 'bodyShopper', budget.groupBody],
  // Shopper nav: every label under its icon in a quarter of the bar.
  ['Home', 'metadata', budget.navSlot],
  ['Bookings', 'metadata', budget.navSlot],
  ['Alerts', 'metadata', budget.navSlot],
  ['Profile', 'metadata', budget.navSlot],
  // Store sheet.
  ['About this store', 'label', budget.sheetBody],
  ['Hours and fees', 'label', budget.sheetBody],
  // Discovery search panel headings (px-4 inside the overlay's 16pt sides @360).
  ['Stores', 'label', budget.sheetBody],
  ['Payments and COD', 'label', budget.sheetBody],
  ['Booking options', 'label', budget.sheetBody],
  ['Today', 'metadata', budget.storeDetailTile],
  ['Availability', 'metadata', budget.storeDetailTile],
  ['Small parcel', 'metadata', budget.storeDetailTile],
  ['Medium parcel', 'metadata', budget.storeDetailTile],
  ['Prepay COD online', 'label', budget.codRow],
  ['Split COD payment', 'label', budget.codRow],
  ['Deferred COD', 'label', budget.codRow],
  ['Not offered', 'caption', budget.codRow],
  ['Cash', 'metadata', budget.paymentPill],
  ['GCash', 'metadata', budget.paymentPill],
  ['Maya', 'metadata', budget.paymentPill],
  ['Receipt sent', 'caption', budget.providerTab],
  ['Still to pay', 'caption', budget.providerTab],
  ['Pay GCash balance', 'label', budget.alertButton],
  ['Choose a category', 'bodyShopper', budget.categoryField],
  ['Reviews', 'label', budget.reviewBody],
  ['Loading reviews', 'caption', budget.reviewBody],
  ['Reload reviews', 'label', budget.reviewBody],
  ['More reviews', 'label', budget.reviewBody],
  ['4.8 · 124 reviews', 'metadata', budget.reviewBody],
  ['No written review', 'caption', budget.reviewBody],
  // Nearby ticket card.
  ['4.8 · 12.5 km', 'metadata', budget.nearbyName],
  // Bookings list (SH-26). Chips are SemiBold 14, which is the label role.
  ['Pending', 'label', budget.listChip],
  ['Payment due', 'label', budget.listChip],
  ['Active', 'label', budget.listChip],
  ['Completed', 'label', budget.listChip],
  ['Cancelled', 'label', budget.listChip],
  ['Declined', 'label', budget.listChip],
  ['Expired', 'label', budget.listChip],
  ['Ready for pickup', 'label', budget.listChip],
  ['Status unavailable', 'label', budget.listChip],
  // The payment fact is "<method> · <status>"; the longest pairing is measured whole.
  ['GCash · Under review', 'caption', budget.listIconRow],
  ['Not paid', 'caption', budget.listIconRow],
  ['Under review', 'caption', budget.listIconRow],
  ['Cash due', 'caption', budget.listIconRow],
  ['Confirmed', 'caption', budget.listIconRow],
  ['12 of 12 received', 'caption', budget.listIconRow],
  ['Parcels unavailable', 'caption', budget.listIconRow],
  ['View details', 'label', budget.listIconRow],
  ['Show booking QR', 'label', budget.listButton],
  ['Continue to payment', 'label', budget.listButton],
  ['View payment status', 'label', budget.listButton],
  ['View cash payment', 'label', budget.listButton],
  ['Show claim QR', 'label', budget.listButton],
  ['Claim 12 parcels', 'label', budget.listButton],
  ['Cancel request', 'label', budget.listButton],
  ['Reload bookings', 'label', budget.footerButton],
  ['Active', 'label', budget.bookingsTab320],
  ['History', 'label', budget.bookingsTab320],
  ['All statuses', 'label', budget.filterPill],
  ['Any time', 'label', budget.filterPill],
  ['Last 7 days', 'label', budget.filterPill],
  ['Last 30 days', 'label', budget.filterPill],
  ['Last 90 days', 'label', budget.filterPill],
  ['Newest first', 'label', budget.filterPill],
  ['Oldest first', 'label', budget.filterPill],
  ['Show bookings', 'sectionTitle', budget.optionSheet],
  ['Booked within', 'sectionTitle', budget.optionSheet],
  ['Sort bookings', 'sectionTitle', budget.optionSheet],
  ['Past bookings', 'label', budget.listCard],
  ['No bookings in progress', 'label', budget.emptyPanel],
  ['No past bookings yet', 'label', budget.emptyPanel],
  ['No bookings match these filters', 'label', budget.emptyPanel],
  ['Clear filters', 'label', budget.emptyButton],
  // Tracker stage labels: five columns at 360pt.
  ['Booked', 'metadata', budget.trackerColumn],
  ['Accepted', 'metadata', budget.trackerColumn],
  ['Cancelled', 'metadata', budget.trackerColumn],
  ['Paid', 'metadata', budget.trackerColumn],
  ['Ready', 'metadata', budget.trackerColumn],
  ['Done', 'metadata', budget.trackerColumn],
  ['Declined', 'metadata', budget.trackerColumn],
  ['Expired', 'metadata', budget.trackerColumn],
  ['All steps', 'label', budget.trackerToggle],
  ['Hide', 'label', budget.trackerToggle],
  // History filter pill values (12pt SemiBold); the one-row sum is checked separately.
  ['All statuses', 'metadata', budget.pillLabel],
  ['Date', 'metadata', budget.pillLabel],
  ['7 days', 'metadata', budget.pillLabel],
  ['30 days', 'metadata', budget.pillLabel],
  ['90 days', 'metadata', budget.pillLabel],
  ['Newest', 'metadata', budget.pillLabel],
  ['Oldest', 'metadata', budget.pillLabel],
  // Decision sheet actions.
  ['Remove parcel', 'label', budget.sheetButton],
  ['Keep parcel', 'label', budget.sheetButton],
  ['Change type', 'label', budget.sheetButton],
  ['Keep current type', 'label', budget.sheetButton],
  ['Close request', 'label', budget.sheetButton],
  ['Keep checking', 'label', budget.sheetButton],
  ['Cancel booking', 'label', budget.sheetButton],
  ['Keep booking', 'label', budget.sheetButton],
  ['Keep request', 'label', budget.sheetButton],
  // Ended-booking card and its record.
  ['Find another store', 'label', budget.sectionButton],
  ['Book this store again', 'label', budget.sectionButton],
  ['Request details', 'label', budget.disclosureSummary],
  ['Reason from the store', 'caption', budget.endedFact],
  // Profile page.
  ['Profile', 'screenTitle', budget.navPage],
  ['Log out', 'label', budget.navPage],
  ['Online Shopper', 'label', budget.navPage],
  ['Service fee for each parcel', 'caption', budget.reviewAmountRow],
] as const;

// Copy that may take more than one line, listed against the narrowest container it appears in.
// These are not single-line budgets — they are here so the mid-word rule below covers them,
// which is the failure a line count cannot see.
const prose = [
  [
    'Choose how parcel 5’s COD will be funded.',
    'caption',
    budget.fundingNotice,
  ],
  [
    'Choose how parcel 5’s COD will be funded.',
    'bodyShopper',
    budget.alertBody,
  ],
  [
    'Choose how the store will receive your parcels.',
    'bodyShopper',
    budget.alertBody,
  ],
  ['Select one service-fee payment method.', 'bodyShopper', budget.alertBody],
  // On-Demand's roadmap descriptions, in the step row's text column.
  [
    'Contact your courier yourself to redirect the parcel.',
    'caption',
    budget.stepRow,
  ],
  ['It can accept or decline the request.', 'caption', budget.stepRow],
  [
    'GCash or Maya, since you are away from the store.',
    'caption',
    budget.stepRow,
  ],
  // Pre-Scheduled's payment step, in the same column.
  ['By e-wallet, once the store accepts.', 'caption', budget.stepRow],
  // The absolute deadline under the countdown, and the copy that replaces the countdown once the
  // window runs out. Both sit in the pill's text column.
  [
    'Response window ends Sep 22, 2026, 3:41 PM PHT',
    'caption',
    budget.countdownPill,
  ],
  [
    'The response window has closed. This page updates as soon as the store’s decision reaches us.',
    'caption',
    budget.countdownPill,
  ],
  // The Deferred-COD roadmap's step descriptions.
  ['Nothing to pay online once the store accepts.', 'caption', budget.stepRow],
  ['Service fee and COD together, at the counter.', 'caption', budget.stepRow],
  // The dead end when the store takes no cash but the booking would settle at the counter.
  [
    'This store does not take cash, so it cannot settle a Deferred COD booking at the counter. Fund the parcel online instead, or pick another store.',
    'caption',
    budget.fundingNotice,
  ],
  // Why the locked service fee is cash, beside the row that states it.
  [
    'Paid at the store when you claim, together with the COD amount.',
    'caption',
    budget.lockedFeeRow,
  ],
  // The service fee once every COD parcel is Deferred: a locked statement, not a choice.
  ['Cash', 'label', budget.lockedFeeRow],
  // The compact row naming the fee folded into a claim-settled booking's counter payment.
  ['Service fee', 'metadata', budget.timelineRow320],
  // The Deferred-COD roadmap on the confirmation, which replaces the online-payment step.
  ['Booking activates right away', 'label', budget.stepRow],
  ['Pay cash when you claim', 'label', budget.stepRow],
  // Why On-Demand has no method to offer at a cash-only store, in the group that would have
  // held the choices.
  [
    'This store takes cash only, so it cannot accept an On-Demand booking. Go back and choose Walk-In, or pick another store.',
    'caption',
    budget.fundingNotice,
  ],
  [
    'This store cannot fund a COD parcel for an On-Demand booking. Go back and choose Walk-In, or pick another store.',
    'caption',
    budget.fundingNotice,
  ],
  [
    'On-Demand is paid online. You are away from the store, so there is no cash to hand over before it activates.',
    'caption',
    budget.fundingNotice,
  ],
  // The multi-parcel fee panel on the parcel-count step.
  ['Each parcel is priced by its size.', 'caption', budget.reviewAmountRow],
  // Decision sheets: titles sit beside the 48pt icon disc and may wrap; the consequence has the
  // sheet's whole column.
  ['Cancel this booking?', 'sectionTitle', budget.sheetTitle],
  ['Cancel this booking request?', 'sectionTitle', budget.sheetTitle],
  ['Cancel this request?', 'sectionTitle', budget.sheetTitle],
  ['Close this request?', 'sectionTitle', budget.sheetTitle],
  ['Change booking type?', 'sectionTitle', budget.sheetTitle],
  ['Remove this parcel?', 'sectionTitle', budget.sheetTitle],
  [
    'The request will end. Any paid amount requiring a refund must be settled by the store owner.',
    'bodyShopper',
    budget.optionSheet,
  ],
  [
    'The request will end and the store will not see it. You can book the same store again.',
    'bodyShopper',
    budget.optionSheet,
  ],
  [
    'We’ll first check whether it went through. If it didn’t, it won’t go through later. Money you already sent stays with the account you sent it to.',
    'bodyShopper',
    budget.optionSheet,
  ],
  [
    'Its entered details will be lost and the quote will refresh.',
    'bodyShopper',
    budget.optionSheet,
  ],
  // The tracker's caption, beside its "All steps" toggle.
  ['The store declined your request', 'label', budget.trackerCaption],
  ['This booking was cancelled', 'label', budget.trackerCaption],
  ['This request expired', 'label', budget.trackerCaption],
  ['Its reason is below.', 'caption', budget.trackerCaption],
  ['Its details are below.', 'caption', budget.trackerCaption],
  ['It ended before it was completed.', 'caption', budget.trackerCaption],
  [
    'Show your claim QR, then pay the service fee and COD in cash.',
    'caption',
    budget.trackerCaption,
  ],
  [
    'You will see it here as soon as the store receives it.',
    'caption',
    budget.trackerCaption,
  ],
  // The ended-booking card.
  ['The store declined your request', 'sectionTitle', budget.endedHeading],
  ['This booking was cancelled', 'sectionTitle', budget.endedHeading],
  ['Nothing was charged for this request.', 'caption', budget.endedFact],
  ['Parcels, notes and payment records', 'caption', budget.disclosureSummary],
  // The premium's supporting line, under its amount on the review step.
  [
    '3.00% for the store paying the courier for you',
    'caption',
    budget.reviewAmountRow,
  ],
  // What Deferred COD actually commits the shopper to, in the funding choice's detail column.
  [
    'The store pays the courier for you. When you claim, you repay the amount plus a 3.00% premium, in cash or online. Shared booking limit: ₱2,500.00.',
    'caption',
    budget.choiceRow360,
  ],
  [
    'The store pays the courier for you. You repay the amount when you claim, in cash or online. Shared booking limit: ₱2,500.00.',
    'caption',
    budget.choiceRow360,
  ],
  [
    'This clears the payment and delivery choices the new booking type does not allow, so you can pick again. Your other parcel details stay saved.',
    'bodyShopper',
    budget.alertBody,
  ],
  // The hero's sentence. It is drawn for more than one status now, so each one is measured.
  ['Your booking is active.', 'bodyShopper', budget.heroPanelBody],
  ['Your booking is complete.', 'bodyShopper', budget.heroPanelBody],
  [
    'We can’t show this booking’s status yet.',
    'bodyShopper',
    budget.heroPanelBody,
  ],
  // The claim screen's prose: what the code is for, and every state it can be in instead.
  [
    'Show this to the store owner holding your parcel. They scan it to release it to you.',
    'caption',
    budget.claimHint,
  ],
  [
    'The store owner recorded the release. Your booking status has the full record.',
    'bodyShopper',
    budget.claimPanel,
  ],
  [
    'Loading this booking. Your claim QR shows up once it loads.',
    'bodyShopper',
    budget.noticeBody,
  ],
  [
    'This claim QR has expired. Tap Replace this QR for a new code, or refresh the booking status to check whether the parcel was already released.',
    'bodyShopper',
    budget.noticeBody,
  ],
  [
    'You’re offline. This is the last code you got, and it isn’t updating. Reconnect before you show it.',
    'bodyShopper',
    budget.noticeBody,
  ],
  // Said only for parcels the server reports as neither claimed nor claimable, so the release
  // panel above it never has to speak for an expired reservation.
  [
    '5 of these parcels can no longer be claimed. Your booking status says what happened to each one.',
    'bodyShopper',
    budget.noticeBody,
  ],
  // Multi-word categories may take a second line in their chip; their longest word may not break.
  ['Shoes & bags', 'label', budget.categoryRow],
  ['Beauty & care', 'label', budget.categoryRow],
  ['Home & kitchen', 'label', budget.categoryRow],
  ['Toys & books', 'label', budget.categoryRow],
  ['Food & drinks', 'label', budget.categoryRow],
  ['Helps the store handle and store it safely.', 'caption', budget.groupBody],
  [
    'The dates your courier gave, up to 14 days apart and within 30 days. The store holds your spot until a day after the last date.',
    'caption',
    budget.groupBody,
  ],
  ['Choose what is inside this parcel.', 'caption', budget.fundingNotice],
  ['Keep the window to 14 days or fewer.', 'caption', budget.fundingNotice],
  [
    'The latest date must be on or after the earliest.',
    'caption',
    budget.fundingNotice,
  ],
  [
    'Pay by GCash or Maya before delivery and the store pays your courier in cash. 2% fee. Up to ₱100,000 COD per booking.',
    'caption',
    budget.codRow,
  ],
  [
    'Pay part of the COD in cash at the store and the rest online.',
    'caption',
    budget.codRow,
  ],
  [
    'The store pays your courier and you repay it in cash at pickup, plus a 3% fee. Up to ₱1,500 per booking. On-Demand only.',
    'caption',
    budget.codRow,
  ],
  [
    'The owner accepts your request and confirms payment before activation. You arrange courier delivery.',
    'caption',
    budget.sheetBody,
  ],
  [
    'Could not load reviews. Check your connection and try again.',
    'caption',
    budget.reviewBody,
  ],
  [
    'No reviews yet. Shoppers can review a store after a completed booking.',
    'caption',
    budget.reviewBody,
  ],
  ['Aling Nena’s Store', 'label', budget.nearbyName],
  // Bookings list: the card's "now" line sits in a muted strip (listCard less p-3, 16pt icon, gap-2).
  ['Show your booking QR at the store to be accepted.', 'caption', 246],
  ['Waiting for the store. It answers within 1h 59m.', 'caption', 246],
  ['The store is holding 12 parcels for you.', 'caption', 246],
  [
    'Find a store near you to hold your next parcel.',
    'caption',
    budget.emptyPanel,
  ],
  [
    'Completed, cancelled and expired bookings will appear here.',
    'caption',
    budget.emptyPanel,
  ],
] as const;

// CountdownPill's label is `text-section-title`, which DESIGN_SYSTEM.md lets wrap — and at 18/600
// in a 228pt column these do wrap, over two lines. What must not happen is a mid-word break, and
// what must not grow is the line count: a three-line label pushes the footnote past the badge and
// the pill stops reading as one mark. Both windows share the column, and the longest shapes
// `remainingTime()` can produce are covered rather than a typical one.
describe('the countdown pill holds two lines at 360pt', () => {
  it.each([
    'Store answers within 9m 42s',
    'Store answers within 10m 00s',
    'Store answers within 1h 59m',
    'Waiting for the store’s decision',
    'Pay within 29m 58s',
    'Payment window closed',
    'Review in progress · timer paused',
  ] as const)('%s', (label) => {
    const word = longestWord(
      label,
      roles.sectionTitle[0],
      roles.sectionTitle[1],
    );
    expect({
      label,
      overflows: lines(label, 'sectionTitle', budget.countdownPill) > 2,
      breaksAWord: Math.round(word) > budget.countdownPill,
    }).toEqual({ label, overflows: false, breaksAWord: false });
  });
});

// The row under it cannot hold one line: a full Philippine-time stamp is 207pt on its own and
// would leave "Response deadline" 109pt. Line wraps each column inside itself, so the value takes
// a second right-aligned line and the label still clears its own longest word.
it('wraps the response deadline to no more than two lines at 360pt', () => {
  const stamp = 'Sep 19, 2026, 4:30 PM PHT';
  const labelSlot = budget.screenRow - 12 - lineValue(stamp);
  expect({
    label:
      Math.round(
        longestWord('Response deadline', ...resolve('type-caption')),
      ) <= labelSlot,
    value: Math.round(lineValue(stamp)) <= budget.screenRow,
  }).toEqual({ label: true, value: true });
});

describe('strings that must hold a single line', () => {
  it.each(singleLine)('%s fits %s in %ipt', (text, role, fits) => {
    expect({ text, width: Math.round(width(text, role)) <= fits }).toEqual({
      text,
      width: true,
    });
  });
});

// A word wider than its column is not a wrap. React Native breaks it mid-word — "Received"
// became "Receive" over "d" on a real phone — and `linesIn` still counts it as one line, so
// a line-count budget cannot see it. Every budgeted string is checked for it here.
describe('no string breaks mid-word inside its budget', () => {
  it.each([...singleLine, ...prose])('%s in %ipt', (text, role, fits) => {
    const word = longestWord(text, roles[role][0], roles[role][1]);
    expect({ text, fits: Math.round(word) <= fits }).toEqual({
      text,
      fits: true,
    });
  });
});

describe('booking type descriptions stay within two lines at 390pt', () => {
  it.each([
    'At the store? Show your booking QR, then pay at the counter.',
    'Book from anywhere, today or later. Pay online once accepted.',
    'Away? Ask the store to receive an urgent parcel.',
  ])('%s', (text) => {
    expect({ text, lines: lines(text, 'caption', budget.typeCard390) }).toEqual(
      {
        text,
        lines: 2,
      },
    );
  });
});

it('keeps the booking type descriptions off a fourth line at 360pt', () => {
  for (const text of [
    'At the store? Show your booking QR, then pay at the counter.',
    'Book from anywhere, today or later. Pay online once accepted.',
    'Away? Ask the store to receive an urgent parcel.',
  ])
    expect({
      text,
      within: lines(text, 'caption', budget.typeCard360) <= 3,
    }).toEqual({ text, within: true });
});

// The instructions are the last thing read before leaving for the wallet app, so the first
// step names the exact amount. That makes it the longest, and it is the one worth measuring.
it('keeps a payment instruction title off a fourth line at 360pt', () => {
  for (const text of [
    'Transfer ₱888,888.88 in your own GCash app',
    'Come back here and upload the receipt',
    'Keep the reference number',
    // CashAtStoreGuide draws its steps in the same gutter.
    'Hand the cash to the store owner',
    'The owner confirms it in their app',
  ])
    expect({
      text,
      within: lines(text, 'label', budget.guideStep) <= 3,
    }).toEqual({ text, within: true });
});

// Why the timeline's receipt line is `variant="compact"` and not a plain `Line`. Both numbers
// below are the defect that shipped: the pair needed more than the column had, so the label was
// left a slot narrower than its single word and broke after the seventh letter.
it('keeps the two-column Line out of the timeline row', () => {
  const stamp = 'Sep 19, 2026, 4:30 PM PHT';
  const pair = width('Received', 'caption') + 12 + lineValue(stamp);
  expect(Math.round(pair)).toBeGreaterThan(budget.timelineRow);
  const labelSlot = budget.timelineRow - 12 - lineValue(stamp);
  expect(longestWord('Received', ...roles.caption)).toBeGreaterThan(labelSlot);
});

// A label/value row is two columns, so the pair has to fit the row between them. A label that
// needs a second line beside a one-line value is the misalignment this layout replaced; the money
// rows are the ones that have to hold, because reading them against each other is the point.
describe('label and value share one row at 360pt', () => {
  it.each([
    ['Service fee', '₱888.88'],
    ['COD conversion fees', '₱888.88'],
    ['Required before activation', '₱8,888.88'],
    ['COD in cash', '₱1,200.00'],
    ['COD online', '₱1,200.00 - GCash'],
    ['Digital conversion', '2.00% - ₱24.00'],
    ['Parcel fee when you booked', '₱888.88'],
    ['Wallet', 'GCash'],
    ['Submitted', 'Sep 19, 2026, 4:30 PM PHT'],
    ['Expires', 'Sep 19, 2026, 4:30 PM PHT'],
  ] as const)('%s / %s', (label, value) => {
    // gap-3 between the two columns.
    const row = width(label, 'caption') + 12 + lineValue(value);
    expect({ label, fits: Math.round(row) <= budget.detailRow }).toEqual({
      label,
      fits: true,
    });
  });
});

// Why `useStackedRows` has a scale threshold of its own. Those pairs fit at 1.0 and nowhere
// above it: the widest of them spends 287 of the row's 296pt, so the first font-scale step the
// platform offers takes the label's slot below the width of its own word and React Native
// breaks it — "Submitted" rendered as "Submitte" over "d" on a real phone. The old threshold
// was largeFontScale, 1.3, which this proves is far too late to stack the row.
describe('the detail row runs out of width below the stacking threshold', () => {
  const row =
    width('Submitted', 'caption') + 12 + lineValue('Sep 19, 2026, 4:30 PM PHT');
  it('holds its line at 1.0', () => {
    expect(Math.round(row)).toBeLessThanOrEqual(budget.detailRow);
  });
  it('does not hold it once scaled to the stacking threshold', () => {
    expect(row * tokens.layout.rowStackFontScale).toBeGreaterThan(
      budget.detailRow,
    );
  });
  // At 1.0 the label has an 80pt slot for a 72pt word and is fine. Scaled, the value grows too,
  // and what is left over stops being wide enough for the label's single word — which is the
  // break itself, because neither column carries `numberOfLines` and only one of them is one
  // unbreakable word.
  it('leaves the label less than its own word once scaled', () => {
    const scale = tokens.layout.rowStackFontScale;
    const slot =
      budget.detailRow - lineValue('Sep 19, 2026, 4:30 PM PHT') * scale - 12;
    expect(longestWord('Submitted', ...roles.caption) * scale).toBeGreaterThan(
      slot,
    );
  });
});

// The same pairing one surface deeper: a parcel record and a payment attempt each sit on their
// own strip inside the Parcels / Payment evidence card, so their rows are 24pt narrower again.
describe('a parcel or evidence row holds its label and value at 360pt', () => {
  it.each([
    ['Courier', 'J&T Express'],
    ['Courier', 'Not provided'],
    ['Tracking number', 'Not provided'],
    ['Parcel payment', 'Cash on delivery'],
    ['Parcel payment', 'Prepaid'],
    ['COD amount', '₱1,200.00'],
    ['Parcel fee', '₱888.88'],
    ['Amount', '₱888.88'],
    ['Reference', 'Image proof submitted'],
    ['Reference', 'Not provided'],
  ] as const)('%s / %s', (label, value) => {
    const row = width(label, 'caption') + 12 + lineValue(value);
    expect({ label, value, fits: Math.round(row) <= budget.stripRow }).toEqual({
      label,
      value,
      fits: true,
    });
  });
});

// The one row that cannot: a full Philippine-time stamp is 207pt on its own, which would leave
// its label 53pt. Line wraps each column inside itself, so the value takes a second right-aligned
// line — against the four lines the old stacked grid spent on the same field.
it('wraps the delivery schedule to no more than two lines at 360pt', () => {
  const label = width('Delivery schedule', 'caption');
  expect(
    linesIn(
      'Sep 30, 2026, 2:34 PM PHT',
      ...resolve(LINE_VALUE),
      budget.stripRow - label - 12,
    ),
  ).toBeLessThanOrEqual(2);
});

// The store card's price line is bold body text in the card's text column. It wraps as one unit
// beside the booking-type pill, so it has to hold a line of its own at the widest plausible fee.
describe('the store card price holds one line at 360pt', () => {
  it('From ₱888.88 per parcel', () => {
    const style = resolve('font-jakarta-bold text-body-shopper');
    expect(
      Math.round(measure('From ₱888.88 per parcel', ...style)),
    ).toBeLessThanOrEqual(budget.storeCardText);
  });
});

// SemiBold draws wider than the role's own weight, so these are measured with the classes the
// components actually render.
describe('semibold labels hold their slot at 360pt', () => {
  it.each([
    ['Bookings', 'font-jakarta-semibold text-metadata', budget.navSlot],
    [
      'Pre-Scheduled',
      'font-jakarta-semibold text-metadata',
      budget.bookingOptionPill,
    ],
    [
      'On-Demand',
      'font-jakarta-semibold text-metadata',
      budget.bookingOptionPill,
    ],
    [
      'Hours not provided',
      'font-jakarta-semibold text-caption',
      budget.storeDetailTile,
    ],
    // Whole-hour spans hold one line; a half-hour span on both ends (140pt) wraps to a second.
    [
      '10 AM – 11 PM',
      'font-jakarta-semibold text-caption',
      budget.storeDetailTile,
    ],
    ['₱1,500', 'font-jakarta-semibold text-caption', budget.storeDetailTile],
    // Today's row in the weekly hours is the semibold one, so it is the widest.
    ['Mon – Sun · today', 'font-jakarta-semibold text-caption', budget.weekDay],
    ['10:30 AM – 10:30 PM', 'font-jakarta-semibold text-caption', 140],
  ] as const)('%s', (text, classes, fits) => {
    expect(Math.round(measure(text, ...resolve(classes)))).toBeLessThanOrEqual(
      fits,
    );
  });
});

// The widest window, across years, beside its label on the booking status card. Like the old
// delivery schedule it may take a second line in the value column, never a third.
it('wraps the expected arrival window to no more than two lines at 360pt', () => {
  const label = width('Expected arrival', 'caption');
  expect(
    linesIn(
      'Dec 30, 2026 – Jan 2, 2027',
      ...resolve(LINE_VALUE),
      budget.stripRow - label - 12,
    ),
  ).toBeLessThanOrEqual(2);
  expect(
    width('Contents', 'caption') + 12 + lineValue('Home & kitchen'),
  ).toBeLessThanOrEqual(budget.stripRow);
});

// Store Owner Home, measured through the classes each component renders (resolve()), at 360pt:
// a 328pt column after px-4. Each budget's derivation is written beside it.
const ownerTile = Math.floor((328 - 2 * 12) / 3) - 2 - 2 * 12; // a third of the column less gap-3s, then the border and p-3: 75
const ownerHome: [string, string, number, number][] = [
  // [text, classes, budget, most lines]
  ['AbotSari', 'font-jakarta-bold text-section-title', 220, 1], // 328 less the 48pt bell, gap-3, the 40pt mark and gap-2
  ['At your store', 'font-jakarta-bold text-section-title', 236, 1], // 328 less gap-3 and "View all" with its px-1, gap-1 and 16pt caret (80)
  ['View all', 'font-jakarta-bold text-caption', 80, 1],
  ['Store health', 'font-jakarta-bold text-section-title', 328, 1],
  ['Your store could not load', 'font-jakarta-bold text-section-title', 296, 1],
  ['Reload your store', 'type-label', 236, 1], // a button across the Problem panel: 296 less px-4, the 20pt icon and gap-2
  ['Reload figures', 'type-label', 260, 1], // budget.footerButton: a secondary button on the column
  ['Review requests', 'type-label', 264, 1], // a lead-card button: 328 less the card's p-4 and the button's px-4
  ['Review urgent request', 'type-label', 264, 1],
  ['Manage active parcels', 'type-label', 264, 1],
  ['Choose parcel credits', 'type-label', 264, 1],
  ['12 requests need you', 'font-jakarta-bold text-section-title', 264, 1], // a lead title: 328 less p-4, the 24pt icon and gap-2
  ['6m 42s to respond', 'font-jakarta-bold text-section-title', 264, 1],
  [
    'Top up to accept new parcels',
    'font-jakarta-bold text-section-title',
    264,
    1,
  ],
  ['1 parcel · Deferred COD requested', 'type-caption', 296, 1], // the urgent card's person block: 328 less p-4
  ['₱1,650.00 to advance', 'type-money-tabular', 296, 1],
  ['Payments to verify', 'font-jakarta-semibold text-caption', ownerTile, 2],
  ['Arriving parcels', 'font-jakarta-semibold text-caption', ownerTile, 2],
  ['Ready for pickup', 'font-jakarta-semibold text-caption', ownerTile, 2],
  ['Your parcel space', 'type-caption', 237, 1], // the space tile: 328 less the border, p-4, the 44pt count and gap-x-3
  ['free of 20', 'font-jakarta-semibold text-caption', 237, 1],
  ['Open for bookings', 'font-jakarta-semibold text-body-owner', 238, 1], // the sign: 328 less the border, px-4, the 12pt dot, the 20pt caret and two gap-3
  ['At full capacity', 'font-jakarta-semibold text-body-owner', 238, 1],
  ['Out of parcel credits', 'font-jakarta-semibold text-body-owner', 238, 1],
  ['New bookings paused', 'font-jakarta-semibold text-body-owner', 238, 1],
  ['Until 12:30 PM', 'type-caption', 238, 1],
  // A row with a value: 328 less the border, px-4, the 24pt icon, the 20pt caret, three gap-3 and "₱12,345.00" (104).
  ["This week's earnings", 'font-jakarta-semibold text-body-owner', 110, 2],
  ['This week · 12 completed parcels', 'type-caption', 110, 3],
  // A row without one: the same, less the value and its gap.
  [
    '6 parcel credits available',
    'font-jakarta-semibold text-body-owner',
    226,
    1,
  ],
  ['10 reserved for accepted parcels', 'type-caption', 226, 1],
  ['3 parcels · Ready for pickup', 'type-caption', 226, 1],
  ['No parcels are waiting for pickup.', 'type-body-owner', 294, 2], // inside Rows: 328 less the border and px-4
  ['Parcels waiting for pickup could not load.', 'type-caption', 328, 1],
  ['Loading parcels waiting for pickup.', 'type-caption', 328, 1],
  ['Could not load', 'type-caption', 110, 1], // the earnings row's detail slot
  ['Loading', 'type-caption', 110, 1],
  ['Magandang umaga, Maria Reyes.', 'type-screen-title', 328, 2],
  ['Wednesday, 30 September', 'type-caption', 328, 1],
  ['My store', 'type-screen-title', 328, 1], // the My store page title
  // One of five nav slots: (360 less the bar's px-2 either side) / 5 = 68.
  ['My store', 'font-jakarta-bold text-metadata', 68, 1],
  ['Bookings', 'type-metadata', 68, 1],
  ['Parcels', 'type-metadata', 68, 1],
  ['Scan', 'type-metadata', 68, 1],
  // The wordmark, as drawn: 328 less the 48pt bell, gap-3, the 40pt mark and gap-2.
  ['abot', 'font-jakarta-extrabold text-section-title', 220, 1],
  ['sari', 'font-jakarta-medium text-section-title', 220, 1],
  // Pickup hours editor: the column, then a day row inside the Panel (less the border and px-4).
  ["Set Monday's hours first.", 'type-caption', 328, 1],
  ['Closed all day', 'type-caption', 294, 1],
  ["Set Wednesday's opening and closing times.", 'type-caption', 294, 2],
  // A time button: half of 294 less the 16pt arrow and two gap-2 (131), less its border and px-3,
  // then the 20pt clock and gap-2 for the time itself.
  ['Set time', 'font-jakarta-semibold text-body-owner', 77, 1],
  ['12:30 PM', 'font-jakarta-semibold text-body-owner', 77, 1],
  ['Opens', 'type-caption', 105, 1],
  ['Closes', 'type-caption', 105, 1],
  ['Tap a time to change it.', 'type-caption', 296, 1], // FinePrint: 328 less the 20pt icon and gap-3
  // The copy confirmation: an InlineNotice, 328 less p-3, the 20pt icon and gap-2.
  [
    'Every day now opens 7:30 AM to 7:30 PM. Turn off the days you close.',
    'type-caption',
    276,
    2,
  ],
  // A payment card's text column: 328 less the 2pt edge and p-4 either side, the 32pt mark,
  // the native switch (about 52) and two gap-3.
  ['GCash', 'font-jakarta-bold text-body-owner', 184, 1],
  ['Shoppers send it to your GCash number.', 'type-caption', 184, 2],
  ['Shoppers pay at your counter.', 'type-caption', 184, 2],
  ['Shoppers send it to your Maya number.', 'type-caption', 184, 2],
  ['Remove Maya', 'type-label', 292, 1], // the ghost button across the card
  ['Add an e-wallet', 'font-jakarta-bold text-body-owner', 328, 1],
  // An add row: 328 less its border and p-3, the 24pt mark, the 20pt plus and two gap-3.
  ['GCash', 'font-jakarta-semibold text-label', 234, 1],
  ['Note for shoppers (optional)', 'type-label', 292, 1], // a field label across the card
  ['Enter your GCash number, or turn GCash off.', 'type-caption', 268, 2], // under the field, beside its error icon
  ['Ready for pickup', 'font-jakarta-bold text-metadata', 102, 1], // the at-store pill, within the row it shares
];

// Account access (auth.html, 2026-10-13) @360. The column is 328 (360 less px-4); the sign's
// lettering spans the bleed less its own px-4, also 328, or 268 beside verify's 48pt emblem and gap-3.
const auth = {
  column: 328,
  inlineSign: 268, // 328 less the 48pt compact emblem and gap-3
  button: 268, // AppButton: 328 less px-4 (32), the 20pt arrow and gap-2
  roleCardTitle: 236, // role card sign: 328 less p-4 (32), the 48pt medal and gap-3
  roleCardBody: 296, // role card body: 328 less px-4 (32)
  roleCardGo: 268, // its "Continue as" row: 296 less the 20pt arrow and gap-2
  welcomeLine: 276, // welcome actor line: 328 less px-1 (8), the 32pt chip and gap-3
  welcomeHeadline: 320, // 328 less px-1; 360 / 1.0 takes the narrow role
  sentNote: 288, // reset-sent note: 328 less mx-1 (8) and px-4 (32)
  notice: 276, // InlineNotice: 328 less p-3 (24), the 20pt icon and gap-2
  timerBox: 260, // verify's validity box: 328 less px-4 (32), the 24pt timer and gap-3
  beside: 156, // the resend prompt beside the 148pt "Resend code in 00:59" and its px-3
  besideSignIn: 268, // "Already have an account?" beside the 44pt "Sign in" link and its px-2
  tag: 120, // the Bukas tag grows to its word; no row shares it
};
const authPages: [string, string, number, number][] = [
  [
    'Your neighborhood, within reach.',
    'type-welcome-headline-narrow',
    auth.welcomeHeadline,
    2,
  ],
  [
    'Book a trusted sari-sari store near you to receive and hold your parcels.',
    'type-body-shopper',
    auth.welcomeLine,
    3,
  ],
  [
    'Hold parcels for your neighbors and earn from your store.',
    'type-body-shopper',
    auth.welcomeLine,
    3,
  ],
  ['Get started', 'type-label', auth.button, 1],
  ['Choose your role', 'font-jakarta-extrabold text-display', auth.column, 1],
  [
    'Select the experience that fits you best.',
    'type-body-shopper',
    auth.column,
    2,
  ],
  [
    'Shopper',
    'font-jakarta-extrabold text-screen-title',
    auth.roleCardTitle,
    1,
  ],
  [
    'Store owner',
    'font-jakarta-extrabold text-screen-title',
    auth.roleCardTitle,
    1,
  ],
  [
    'Find a nearby store to receive your parcels, then pick them up when it suits you.',
    'type-body-shopper',
    auth.roleCardBody,
    3,
  ],
  [
    'Continue as store owner',
    'font-jakarta-bold text-body-owner',
    auth.roleCardGo,
    1,
  ],
  [
    'Continue as shopper',
    'font-jakarta-bold text-body-owner',
    auth.roleCardGo,
    1,
  ],
  // Tall signs (display, ExtraBold) and their SemiBold 15 sub-lettering.
  [
    'Welcome back, shopper',
    'font-jakarta-extrabold text-display',
    auth.column,
    2,
  ],
  [
    'Welcome, store owner',
    'font-jakarta-extrabold text-display',
    auth.column,
    2,
  ],
  [
    'Let’s get you back in',
    'font-jakarta-extrabold text-display',
    auth.column,
    2,
  ],
  ['Check your email', 'font-jakarta-extrabold text-display', auth.column, 1],
  [
    'Choose a new password',
    'font-jakarta-extrabold text-display',
    auth.column,
    2,
  ],
  [
    'Sign in to your owner account.',
    'font-jakarta-semibold text-body-owner',
    auth.column,
    1,
  ],
  [
    'We’ll send a password reset link to your registered email.',
    'font-jakarta-semibold text-body-owner',
    auth.column,
    2,
  ],
  [
    'Follow the reset link to choose a new password.',
    'font-jakarta-semibold text-body-owner',
    auth.column,
    2,
  ],
  [
    'Opened from your password reset email.',
    'font-jakarta-semibold text-body-owner',
    auth.column,
    2,
  ],
  // Compact signs (auth-title, ExtraBold) and their caption sub-lettering.
  [
    'Create your store owner account',
    'font-jakarta-extrabold text-auth-title',
    auth.column,
    2,
  ],
  [
    'Create your owner account. You’ll set up your store next.',
    'type-caption',
    auth.column,
    2,
  ],
  [
    'Verify your email',
    'font-jakarta-extrabold text-auth-title',
    auth.inlineSign,
    1,
  ],
  [
    'Enter the six-digit code we sent to finish creating your owner account.',
    'type-caption',
    auth.inlineSign,
    3,
  ],
  [
    'Enter the six-digit code we sent to finish creating your pickup account.',
    'type-caption',
    auth.inlineSign,
    3,
  ],
  ['Bukas', 'font-jakarta-extrabold text-body-shopper', auth.tag, 1],
  // Sign in and sign up.
  ['Forgot password?', 'type-label', auth.column, 1],
  ['About you', 'font-jakarta-bold text-body-shopper', auth.column, 1],
  ['Sign-in details', 'font-jakarta-bold text-body-shopper', auth.column, 1],
  [
    'At least 8 characters, with letters and numbers.',
    'type-caption',
    auth.column,
    2,
  ],
  ['Already have an account?', 'type-caption', auth.besideSignIn, 1],
  ['New to AbotSari?', 'type-caption', 240, 1], // the divider: column less two gap-3 and room for both rules
  ['Want to partner with AbotSari?', 'type-caption', 240, 1],
  [
    'Your new password is saved. Sign in with it now.',
    'type-caption',
    auth.notice,
    2,
  ],
  // Verify.
  ['Enter all 6 digits to continue.', 'type-caption', auth.column, 1],
  ['Didn’t get it?', 'type-caption', auth.beside, 1],
  ['Resend code in 00:59', 'type-label', auth.column - auth.beside, 1],
  ['Request a new code to try again.', 'type-caption', auth.column, 1],
  ['Tap the code to type or paste it.', 'type-caption', auth.column, 1],
  ['Valid for 15 minutes', 'type-label', auth.timerBox, 1],
  [
    'For your security, you have up to five attempts.',
    'type-caption',
    auth.timerBox,
    2,
  ],
  [
    'Switch apps to check your email, then come back here. Signing out means you’ll need to sign in again.',
    'type-caption',
    auth.column,
    3,
  ],
  [
    'A new code was sent. Enter the new code from your email.',
    'type-caption',
    auth.notice,
    2,
  ],
  // Forgot, reset sent and reset.
  ['you@example.com', 'type-body-shopper', auth.column - 24, 1], // the field's px-3
  [
    'If this email has an account, we’ll send a reset link.',
    'type-caption',
    auth.column,
    2,
  ],
  ['Send reset link', 'type-label', auth.button, 1],
  ['Reset link requested', 'type-section-title', auth.sentNote, 1],
  [
    'If this email belongs to an account, a reset link is on its way.',
    'type-body-shopper',
    auth.sentNote,
    3,
  ],
  [
    'Can’t find it? Check your spam folder or request another link.',
    'type-caption',
    auth.sentNote,
    2,
  ],
  ['Back to sign in', 'type-label', auth.button, 1],
  ['Send another link', 'type-label', auth.column - 32, 1], // the outlined secondary has no arrow
  ['New password', 'type-label', auth.column, 1],
  ['Confirm new password', 'type-label', auth.column, 1],
  ['Save new password', 'type-label', auth.button, 1],
  ['Request a new link', 'type-label', auth.button, 1],
  ['This password reset token is invalid.', 'type-caption', auth.notice, 2],
  ['This password reset link is incomplete.', 'type-caption', auth.notice, 2],
  ['Request a new reset link to try again.', 'type-caption', auth.notice, 2],
  // After a try that never got an answer (InlineNotice detail).
  [
    'If your last try went through, this account already exists. Sign in with this email.',
    'type-caption',
    auth.notice,
    3,
  ],
  [
    'We don’t know yet if your new password was saved. Try again, or sign in with it.',
    'type-caption',
    auth.notice,
    3,
  ],
  [
    'If your last try went through, your new password is already saved. Sign in with it, or request a new link.',
    'type-caption',
    auth.notice,
    3,
  ],
  ['Go to sign in', 'type-label', auth.column - 32, 1], // the ghost button's px-4
];

describe('account access holds its strings at 360pt', () => {
  it.each(authPages)(
    '%s (%s) in %ipt, %i line(s)',
    (text, classes, fits, most) => {
      const [size, weight] = resolve(classes);
      expect({
        text,
        word: Math.round(longestWord(text, size, weight)) <= fits,
        lines: linesIn(text, size, weight, fits) <= most,
      }).toEqual({ text, word: true, lines: true });
    },
  );
});

// Tab pages ("Harap ng Tindahan", redesign/tab-pages.html), at 360pt: a 328pt column after px-4.
// Lead cards are 296 inside (px-4 each side); each budget's derivation is beside it.
const tabPages: [string, string, number, number][] = [
  // [text, classes, budget, most lines]
  ['Checking', 'type-metadata', 68, 1], // the loading door: min-w-24 less border-2 and px-3
  ['NEW', 'font-jakarta-extrabold type-metadata', 40, 1], // the order slip's tag: w-14 less the tag's px-1
  ['WAITING', 'font-jakarta-bold type-metadata', 72, 1], // the count medallion: h-20 less border-4
  ['Walang pila', 'font-jakarta-extrabold type-auth-title', 280, 1], // the hanging board: 328 less px-5 and border-4
  ['No one waiting', 'font-jakarta-bold type-metadata', 280, 1],
  ['Puno · Full', 'font-jakarta-extrabold type-tag-word', 280, 1], // the Stamp, drawn uppercase
  ['PUNO · FULL', 'font-jakarta-extrabold type-tag-word', 280, 1],
  ['HELD', 'font-jakarta-extrabold type-metadata', 36, 1], // a load card: w-10 less border-2
  ['UBOS', 'font-jakarta-extrabold type-tag-word', 120, 1],
  ['0 left', 'font-jakarta-bold type-metadata', 120, 1],
  ['APPROVED', 'font-jakarta-extrabold type-metadata', 136, 1], // the frame: w-44 less p-2 and the note's p-3
  // A setup area, two a row: (296 - gap-2) / 2, less px-3, the 20pt icon and gap-2.
  ['Opening hours', 'font-jakarta-bold type-caption', 92, 2],
  ['Parcel spaces', 'font-jakarta-bold type-caption', 92, 2],
  ['Payment methods', 'font-jakarta-bold type-caption', 92, 2],
  ['Service fees', 'font-jakarta-bold type-caption', 92, 2],
  ['New bookings are paused', 'font-jakarta-extrabold type-auth-title', 296, 2],
  // The keep-going line: 296 less the box's p-3, the 20pt icon and gap-2.
  [
    'You can still receive and release parcels from existing bookings.',
    'type-body-owner',
    240,
    3,
  ],
  ['to respond', 'type-caption', 228, 1], // beside the 56pt clock disc and gap-3
  [
    '12 requests are waiting for your answer',
    'font-jakarta-extrabold type-auth-title',
    296,
    2,
  ],
  [
    "You're out of parcel credits",
    'font-jakarta-extrabold type-auth-title',
    296,
    2,
  ],
  // Today at your counter: the head shares its row with the note, 328 less gap-2 and the note
  // (its 16pt icon, gap-1 and 97pt words); below 360 effective the note is hidden.
  [
    'Today at your counter',
    'font-jakarta-extrabold text-section-title',
    210,
    1,
  ],
  ['Updates by itself', 'font-jakarta-semibold type-metadata', 110, 1],
  // A bin: (328 less the cork's 4pt border and px-3, then two gap-2) / 3, less the front's px-1.
  ['Payments', 'font-jakarta-extrabold type-caption', 86, 1],
  ['to verify', 'type-metadata', 86, 1],
  ['for pickup', 'type-metadata', 86, 1],
  // The shelf card: 328 less the border and p-4, the 46pt count, gap-3, the 20pt caret and gap-3.
  ['spaces free', 'font-jakarta-extrabold type-card-title', 200, 1],
  ['of 20 in your store', 'type-caption', 200, 1],
  // Its waiting head: 326 less px-4, the 20pt icon, gap-2 and "View all" with its gap.
  ['Waiting for pickup', 'font-jakarta-extrabold type-card-title', 170, 1],
  ['3 parcels ready', 'font-jakarta-semibold type-caption', 150, 1],
  // A health ticket: (328 - gap-3) / 2, less px-3.
  ['₱12,345.00', 'font-jakarta-extrabold type-auth-title', 134, 1],
  ['earned in fees', 'font-jakarta-semibold type-caption', 134, 1],
  ['17 completed parcels', 'type-caption', 134, 2],
  ['10 reserved for accepted parcels', 'type-caption', 134, 3],
  ['Parcel credits', 'font-jakarta-bold type-caption', 110, 1], // less the 16pt icon and gap-2
  ['Pull down to retry', 'type-caption', 134, 2],
  // Bookings: the wallet hint (328 less the 20pt icon and gap-2), the payment card's right
  // column (328 less p-4, the 64pt proof and gap-3: 220).
  [
    'Check your wallet first. A payment screenshot is evidence. Confirm the actual transfer in your wallet app.',
    'type-caption',
    300,
    4,
  ],
  ['Checked', 'font-jakarta-extrabold type-tag-word', 200, 1],
  ['Reference submitted', 'font-jakarta-bold type-caption', 192, 1], // less the 20pt icon and gap-2
  ['Correction requested', 'font-jakarta-bold type-caption', 192, 1],
  ['Verify payment', 'font-jakarta-bold type-label', 180, 1],
  [
    'Courier window 29 Sep to 30 Sep',
    'font-jakarta-semibold type-caption',
    268,
    1,
  ],
  // Parcels: the stub (w-24, no side padding), the ticket's main column (328 less the stub and p-3).
  ['Pre-Scheduled', 'font-jakarta-bold type-metadata', 96, 1],
  ['All 3 at your store', 'font-jakarta-semibold type-caption', 180, 1],
  ['12 of 12 at your store', 'font-jakarta-semibold type-caption', 180, 1],
  ['earned', 'type-metadata', 100, 1],
  ['Not counted yet', 'type-metadata', 120, 1],
  ['+₱1,234.00', 'font-jakarta-extrabold type-card-title', 120, 1],
  ['All 12 claimed', 'font-jakarta-bold type-metadata', 160, 1],
  // The awning: 328 less the 48pt emblem, the 48pt bell and two gap-3.
  [
    'Magandang umaga, Maria Reyes.',
    'font-jakarta-extrabold type-auth-title',
    208,
    3,
  ], // a long name may take a third line
  [
    'Make room for your neighbors.',
    'font-jakarta-semibold type-caption',
    208,
    2,
  ],
  [
    'A quick check before the next step.',
    'font-jakarta-semibold type-caption',
    208,
    2,
  ],
  [
    'Every arrival. Every handover.',
    'font-jakarta-semibold type-caption',
    208,
    2,
  ],
  ['Parcel history', 'font-jakarta-extrabold type-auth-title', 208, 1],
  // --- Half 2: shopper Bookings, Alerts, both at 360pt ---
  // The awning's title column: 328 less the 48pt logo or back disc and gap-3; no bell here.
  ['Bookings', 'font-jakarta-extrabold type-auth-title', 268, 1],
  ['Alerts', 'font-jakarta-extrabold type-auth-title', 268, 1],
  ['Notifications', 'font-jakarta-extrabold type-auth-title', 268, 1],
  [
    'Your parcels, store by store.',
    'font-jakarta-semibold type-caption',
    268,
    1,
  ],
  ['Every pickup, kept.', 'font-jakarta-semibold type-caption', 268, 1],
  ['Updates from your stores.', 'font-jakarta-semibold type-caption', 268, 1],
  // The fee sticker and the receipt's fee column size to their words; 80 keeps them beside the name.
  ['service fee', 'font-jakarta-bold type-metadata', 80, 1],
  // A luggage tag's word: the line is the card's 326 less px-2, 310; tags sit .19 apart, 59pt.
  ['At store', 'font-jakarta-bold type-metadata', 56, 1],
  ['Claimed', 'font-jakarta-bold type-metadata', 56, 1],
  ['Not yet', 'font-jakarta-bold type-metadata', 56, 1],
  ['Expired', 'font-jakarta-bold type-metadata', 56, 1],
  ['more', 'font-jakarta-bold type-metadata', 56, 1],
  // The status tag beside two tags: from the second tag's edge (124) to 310 less right-3, less
  // the tag's px-3, the 16pt icon and gap-1.
  ['Ready for pickup', 'font-jakarta-extrabold type-caption', 142, 1],
  ['Payment due', 'font-jakarta-extrabold type-caption', 142, 1],
  ['Pending', 'font-jakarta-extrabold type-caption', 142, 1],
  ['Active', 'font-jakarta-extrabold type-caption', 142, 1],
  ['Status unavailable', 'font-jakarta-extrabold type-caption', 142, 1],
  // A receipt's stamp: 328 less px-4, the 44pt medal, the fee column (70) and two gap-3, less px-2.
  ['COMPLETED', 'font-jakarta-extrabold type-metadata', 142, 1],
  ['CANCELLED', 'font-jakarta-extrabold type-metadata', 142, 1],
  ['DECLINED', 'font-jakarta-extrabold type-metadata', 142, 1],
  ['STATUS UNAVAILABLE', 'font-jakarta-extrabold type-metadata', 142, 1],
  ["Bookings didn't load", 'font-jakarta-bold text-section-title', 296, 1],
  // Empty states: TabEmpty's full 328 column.
  [
    'No bookings in progress',
    'font-jakarta-extrabold text-section-title',
    328,
    1,
  ],
  ['No past bookings yet', 'font-jakarta-extrabold text-section-title', 328, 1],
  [
    'No bookings match these filters',
    'font-jakarta-extrabold text-section-title',
    328,
    2,
  ],
  ['No notifications yet', 'font-jakarta-extrabold text-section-title', 328, 1],
  ['All caught up', 'font-jakarta-extrabold text-section-title', 328, 1],
  // A note's meta line: 328 less px-4, the 48pt tile and gap-3 is 236; the time takes up to 125.
  ['BOOKING', 'font-jakarta-extrabold type-metadata', 100, 1],
  ['PAYMENT', 'font-jakarta-extrabold type-metadata', 100, 1],
  ['PARCEL', 'font-jakarta-extrabold type-metadata', 100, 1],
  ['CLAIM QR', 'font-jakarta-extrabold type-metadata', 100, 1],
  ['UPDATE', 'font-jakarta-extrabold type-metadata', 100, 1],
  // The note's footer: 296 less the arrow, gap-1 and the booking ref.
  ['Open booking', 'font-jakarta-bold type-label', 220, 1],
  ['#99999', 'type-metadata', 60, 1],
  ['Yesterday', 'font-jakarta-extrabold type-label', 200, 1],
  ['Earlier', 'font-jakarta-extrabold type-label', 200, 1],
];

describe('Tab pages hold their strings at 360pt', () => {
  it.each(tabPages)(
    '%s (%s) in %ipt, %i line(s)',
    (text, classes, fits, most) => {
      const [size, weight] = resolve(classes);
      expect({
        text,
        word: Math.round(longestWord(text, size, weight)) <= fits,
        lines: linesIn(text, size, weight, fits) <= most,
      }).toEqual({ text, word: true, lines: true });
    },
  );
});

describe('Store Owner Home holds its strings at 360pt', () => {
  it.each(ownerHome)(
    '%s (%s) in %ipt, %i line(s)',
    (text, classes, fits, most) => {
      const [size, weight] = resolve(classes);
      expect({
        text,
        word: Math.round(longestWord(text, size, weight)) <= fits,
        lines: linesIn(text, size, weight, fits) <= most,
      }).toEqual({ text, word: true, lines: true });
    },
  );
});

// The owner's own phone: 393pt at Large text (1.15). Home keeps the mock's arrangement there.
describe("Store Owner Home keeps the mock's layout at 393pt and Large text", () => {
  const scale = 1.15;
  const width = (text: string, classes: string) => {
    const [size, weight] = resolve(classes);
    return measure(text, size * scale, weight);
  };
  it('sizes WIDEST_TALLY_WORD from the widest tally label word', () => {
    const [size, weight] = resolve('font-jakarta-semibold text-caption');
    const widest = Math.max(
      ...['Payments to verify', 'Arriving parcels', 'Ready for pickup'].map(
        (label) => longestWord(label, size, weight),
      ),
    );
    expect(Math.ceil(widest)).toBe(WIDEST_TALLY_WORD);
  });
  it('fits the sign status and its hours on one line', () => {
    // 393 less the gutters, the border, px-4, the 12pt dot, the 20pt caret and two gap-3: 271.
    const sign = 393 - 2 * 16 - 2 - 2 * 16 - 12 - 20 - 2 * 12;
    expect(
      width('Open for bookings', 'font-jakarta-semibold text-body-owner') +
        12 +
        width('Until 7:30 PM', 'type-caption'),
    ).toBeLessThanOrEqual(sign);
  });
  it('fits two time buttons side by side in a day row', () => {
    // Half of 393 less the gutters, the Panel border and px-4, the 16pt arrow and two gap-2.
    const button = (393 - 2 * 16 - 2 - 2 * 16 - 16 - 2 * 8) / 2;
    // The time with its 20pt clock, gap-2 and the button's border and px-3.
    expect(
      width('12:30 PM', 'font-jakarta-semibold text-body-owner') +
        20 +
        8 +
        2 +
        2 * 12,
    ).toBeLessThanOrEqual(button);
  });
});

// Store registration (pre-approval Home, the wizard, approved and setup) at 360pt. The sheet over
// the map is full-bleed but re-applies px-4, so its column is the same 328pt as the screen's.
const reg = {
  footer: 260, // budget.footerButton: a primary with its arrow, after px-4 and the button's px-4, 20pt icon and gap-2
  plainFooter: 296, // a footer button without an icon: 328 less the button's px-4
  problem: 296, // the Problem panel's p-4
  panelRow: 258, // a Panel row: 328 less the borders, px-4, the 24pt icon and gap-3
  stepRow: 218, // a draft step row: 326 less px-4, the 32pt mark, the 20pt caret and two gap-3
  timeline: 250, // a timeline item: 326 less px-4, the 32pt mark and gap-3
  leadTitle: 264, // a LeadShell title: 328 less p-4, the 24pt icon and gap-2
  leadBody: 296, // a LeadShell body: 328 less p-4
  ticketText: 202, // the credit ticket: 328 less px-4, the "50" numeral (60), its pr-4 and dashed edge, and gap-4
  chip: 276, // the credit chip: 328 less px-3, the 20pt icon and gap-2
  docCard: 226, // a document card's text: 328 less the borders, p-3, the 64pt thumb and gap-3
  quiet: 91, // one of two quiet buttons: (302 - gap-2) / 2, less border-2, px-3, the 20pt icon and gap-2
  tile: 84, // one of two review tiles: (328 - gap-3) / 2, less the border, p-2, the 48pt photo and gap-2. docsPerRow() stacks them one a row (254) where the widest word stops fitting
  setupRow: 226, // a setup row: 326 less px-4, the 24pt icon, the 20pt caret and two gap-3
  stop: 109, // one of three route stops: 328 / 3
  wizardTitle: 272, // the wizard bar title: 328 less the 48pt back button and gap-2
};
const ownerRegistration: [string, string, number, number][] = [
  // [text, classes, budget, most lines]
  ['Register my store', 'type-label', reg.footer, 1],
  ['Continue application', 'type-label', reg.footer, 1],
  ['Continue to documents', 'type-label', reg.footer, 1],
  ['Review application', 'type-label', reg.footer, 1],
  ['Submit for review', 'type-label', reg.footer, 1],
  ['Set up my store', 'type-label', reg.footer, 1],
  ['Open my store', 'type-label', reg.footer, 1],
  ['Update application', 'type-label', reg.footer, 1],
  ['Save draft', 'type-label', reg.plainFooter, 1],
  ['Save and finish later', 'type-label', reg.plainFooter, 1],
  ['Back to Home', 'type-label', reg.plainFooter, 1],
  ['View submitted details', 'type-label', reg.plainFooter, 1],
  ['Finish store setup', 'type-label', 236, 1], // a lead-card button: 328 less p-4, px-4, the arrow and gap-2
  ['Try again', 'type-label', 250, 1], // a compact button across a document card
  [
    'Your application could not load',
    'font-jakarta-bold text-section-title',
    reg.problem,
    1,
  ],
  [
    "Your application status can't be shown",
    'font-jakarta-bold text-section-title',
    reg.problem,
    2,
  ],
  [
    'Your store settings could not load',
    'font-jakarta-bold text-section-title',
    reg.problem,
    1,
  ],
  ['What you’ll need', 'font-jakarta-bold text-section-title', 328, 1],
  [
    'Your store’s location',
    'font-jakarta-semibold text-body-owner',
    reg.panelRow,
    1,
  ],
  ['Document photos', 'font-jakarta-semibold text-body-owner', reg.panelRow, 1],
  ['Drop a pin where shoppers pick up.', 'type-caption', reg.panelRow, 1],
  [
    'Government-issued ID, storefront photo, barangay clearance, business permit.',
    'type-caption',
    reg.panelRow,
    3,
  ],
  ['Store details', 'font-jakarta-semibold text-body-owner', reg.stepRow, 1],
  [
    'Verification documents',
    'font-jakarta-semibold text-body-owner',
    reg.stepRow,
    1,
  ],
  ['Review & submit', 'font-jakarta-semibold text-body-owner', reg.stepRow, 1],
  [
    'Check your details first',
    'font-jakarta-bold type-caption',
    reg.stepRow,
    1,
  ],
  ['4 of 4 added', 'font-jakarta-bold type-caption', reg.stepRow, 1],
  [
    'Application submitted',
    'font-jakarta-semibold text-body-owner',
    reg.timeline,
    1,
  ],
  [
    'Review in progress',
    'font-jakarta-semibold text-body-owner',
    reg.timeline,
    1,
  ],
  [
    'Set up your store',
    'font-jakarta-semibold text-body-owner',
    reg.timeline,
    1,
  ],
  [
    'We’ll let you know when there’s an update.',
    'type-caption',
    reg.timeline,
    2,
  ],
  ['28 Sep, 10:30 AM', 'type-caption', reg.timeline, 1],
  [
    'Changes requested',
    'font-jakarta-bold text-section-title',
    reg.leadTitle,
    1,
  ],
  [
    'Application not approved',
    'font-jakarta-bold text-section-title',
    reg.leadTitle,
    1,
  ],
  [
    'Your store is approved',
    'font-jakarta-bold text-section-title',
    reg.leadTitle,
    1,
  ],
  [
    'Your store is verified',
    'font-jakarta-bold text-section-title',
    reg.leadTitle,
    1,
  ],
  [
    'You can update your application and send it for review again.',
    'type-body-owner',
    reg.leadBody,
    2,
  ],
  [
    'Your store stays unlisted while these details are corrected.',
    'type-body-owner',
    reg.leadBody,
    2,
  ],
  [
    'Set your hours, capacity, payments, and fees before accepting bookings.',
    'type-body-owner',
    reg.leadBody,
    3,
  ],
  ['Note from the review team', 'font-jakarta-bold text-caption', 266, 1], // 328 less the border, p-4, the 20pt icon and gap-2
  ['Rejected', 'font-jakarta-semibold text-caption', 182, 1], // a StatusChip in a document column: 226 less px-3, the 16pt icon and gap-1
  ['Added', 'font-jakarta-semibold text-caption', 182, 1],
  ['Approved', 'font-jakarta-semibold text-caption', 182, 1],
  ['50', 'type-credit-count', 100, 1], // two digits before the ticket text's column shrinks below its budget
  [
    'free parcel credits',
    'font-jakarta-bold text-section-title',
    reg.ticketText,
    1,
  ],
  [
    'welcome parcel credits',
    'font-jakarta-bold text-section-title',
    reg.ticketText,
    2,
  ],
  [
    'Granted once when your store is approved.',
    'type-caption',
    reg.ticketText,
    2,
  ],
  ['Granted once on store approval.', 'type-caption', reg.ticketText, 2],
  [
    '50 free parcel credits arrive with approval.',
    'font-jakarta-semibold text-caption',
    reg.chip,
    2,
  ],
  [
    'Government-issued ID',
    'font-jakarta-semibold text-body-owner',
    reg.docCard,
    1,
  ],
  ['Storefront photo', 'font-jakarta-semibold text-body-owner', reg.docCard, 1],
  [
    'Barangay clearance',
    'font-jakarta-semibold text-body-owner',
    reg.docCard,
    1,
  ],
  ['Business permit', 'font-jakarta-semibold text-body-owner', reg.docCard, 1],
  [
    'A valid ID showing your photo and full name.',
    'type-caption',
    reg.docCard,
    2,
  ],
  [
    'Show your store front so shoppers can find it.',
    'type-caption',
    reg.docCard,
    2,
  ],
  ['Take photo', 'font-jakarta-semibold text-caption', reg.quiet, 1],
  ['Choose from gallery', 'font-jakarta-semibold text-caption', reg.quiet, 2],
  ['Retake', 'font-jakarta-bold text-caption', 120, 1], // a bare action under the filename
  ['Remove', 'font-jakarta-bold text-caption', 120, 1],
  ['Uploading…', 'font-jakarta-semibold text-caption', 274, 1], // 302 less the spinner and gap-2
  [
    'Add 3 more photos to continue.',
    'font-jakarta-semibold text-caption',
    300,
    1,
  ], // the footer reason: 328 less the 20pt icon and gap-2
  ['Add every document photo first', 'type-caption', reg.stepRow, 1], // a locked step's reason
  ['Verification documents', 'font-jakarta-bold text-section-title', 256, 1], // the review group: 328 less gap-3 and the Edit link (60)
  ['Edit', 'font-jakarta-bold text-caption', 60, 1],
  ['No description added', 'type-caption', 262, 1], // the sign card: 326 less p-4, the 20pt icon and gap-3
  ['Add a description', 'font-jakarta-semibold text-body-owner', 202, 1], // the prompt: 294 less border-2, px-3, two 20pt icons and two gap-3
  [
    'Optional. What shoppers should know when they visit.',
    'type-caption',
    202,
    2,
  ],
  ['Government-issued ID', 'font-jakarta-semibold text-metadata', reg.tile, 2],
  ['Storefront photo', 'font-jakarta-semibold text-metadata', reg.tile, 2],
  ['Barangay clearance', 'font-jakarta-semibold text-metadata', reg.tile, 2],
  ['Business permit', 'font-jakarta-semibold text-metadata', reg.tile, 2],
  ['Missing', 'type-metadata', reg.tile, 1],
  ['Rejected', 'type-metadata', reg.tile, 1],
  [
    'Submitted 28 Sep, 10:30 AM. In review.',
    'font-jakarta-bold text-caption',
    266,
    2,
  ], // the stamp: 326 less px-4, the 20pt icon and gap-2
  ['Pickup hours', 'font-jakarta-semibold text-body-owner', reg.setupRow, 1],
  ['Parcel capacity', 'font-jakarta-semibold text-body-owner', reg.setupRow, 1],
  ['Payment methods', 'font-jakarta-semibold text-body-owner', reg.setupRow, 1],
  ['Parcel fees', 'font-jakarta-semibold text-body-owner', reg.setupRow, 1],
  ['COD options', 'font-jakarta-semibold text-body-owner', reg.setupRow, 1],
  ['Deferred COD, Prepay online', 'type-caption', reg.setupRow, 2],
  ['COD options', 'font-jakarta-bold text-section-title', reg.wizardTitle, 1],
  ['COD options', 'type-screen-title', 328, 1],
  // A COD card's text column, as a payment card's: 184 beside the 32pt mark and the switch.
  ['Deferred COD', 'font-jakarta-bold text-body-owner', 184, 1],
  ['Prepay COD online', 'font-jakarta-bold text-body-owner', 184, 1],
  [
    'You pay the courier; an On-Demand shopper repays you at pickup.',
    'type-caption',
    184,
    4,
  ],
  [
    'Shoppers send the COD amount to your e-wallet before the parcel arrives.',
    'type-caption',
    184,
    4,
  ],
  // Inside an open card: 328 less the 2pt edges and p-4 = 292; a toggle's text beside the switch
  // (about 52) and gap-3 = 228; a field's input less its border and px-3 = 266.
  ['Charge a conversion fee', 'font-jakarta-semibold text-body-owner', 228, 1],
  ['Allow split COD payment', 'font-jakarta-semibold text-body-owner', 228, 1],
  ['Part online, the rest in cash at your counter.', 'type-caption', 228, 2],
  ['Most you will advance per parcel (₱)', 'type-label', 292, 2],
  ['Deferred COD premium (%)', 'type-label', 292, 1],
  ['Largest COD a shopper can prepay (₱)', 'type-label', 292, 2],
  ['Conversion fee (%)', 'type-label', 292, 1],
  ['e.g. 1000', 'type-body-shopper', 266, 1],
  ['e.g. 3', 'type-body-shopper', 266, 1],
  ['e.g. 5000', 'type-body-shopper', 266, 1],
  ['e.g. 2', 'type-body-shopper', 266, 1],
  // The second button under a changes-requested note: the sheet's 328 column.
  ['Edit store details', 'type-label', reg.plainFooter, 1],
  ['Small ₱200.00, Medium ₱200.00', 'type-caption', reg.setupRow, 2],
  ['Cash, GCash, Maya', 'type-caption', reg.setupRow, 1],
  ['12:30 PM to 11:30 PM', 'type-caption', reg.setupRow, 1],
  // The locate pill floats right-4 on the 360pt full-bleed map, keeping 16pt clear on its left:
  // 360 less right-4, that 16, the pill's px-4, the 20pt icon and gap-2.
  ['Use my current location', 'font-jakarta-bold text-caption', 268, 1],
  ['Finding your location…', 'font-jakarta-bold text-caption', 268, 1],
  // The details map's chip, the same pill with a pin icon.
  ['Change pin', 'font-jakarta-bold text-caption', 268, 1],
  ['Pin on map', 'font-jakarta-bold text-caption', 268, 1],
  // The full-screen pin map: its confirm button, and the place line (328 less the icon and gap-2).
  ['Confirm store location', 'type-label', reg.plainFooter, 1],
  ['Pin your store', 'type-label', reg.plainFooter, 1],
  [
    'Near Sambag I, Cebu City, Central Visayas, Philippines',
    'font-jakarta-semibold text-body-owner',
    300,
    3,
  ],
  [
    'Move the map until the pin sits on your store.',
    'font-jakarta-semibold text-body-owner',
    300,
    3,
  ],
  // Details placeholders. A field's input: 328 less the border and px-3 = 302; one of the two
  // side-by-side fields: (328 - gap-3) / 2 less the border and px-3 = 132. Multiline may wrap.
  ['e.g. Sambag I', 'type-body-shopper', 132, 1],
  ['e.g. Cebu City', 'type-body-shopper', 132, 1],
  ['e.g. Aling Maria’s Sari-Sari', 'type-body-shopper', 302, 1],
  ['e.g. 123 Rizal St., beside the barangay hall', 'type-body-shopper', 302, 2],
  ['e.g. Open early, near the jeepney stop', 'type-body-shopper', 302, 2],
  ['Withdraw application', 'type-label', reg.plainFooter, 1],
  [
    'Save your pickup hours to open your store.',
    'font-jakarta-semibold text-caption',
    328,
    1,
  ], // the setup footer hint: the footer's 328 column
  // Setup editors. Panel rows: 328 less the borders and px-4 = 294; a field inside one: 294 less
  // the border and px-3 = 268; one of the two time fields: (294 - gap-3) / 2 less those = 115.
  ['Save', 'type-label', reg.plainFooter, 1],
  ["Use Monday's hours every day", 'type-label', reg.plainFooter, 1],
  ['Wednesday', 'font-jakarta-semibold text-body-owner', 212, 1], // a day row: 294 less gap-3 and the 70pt "Open" checkbox
  ['Closed', 'type-caption', 294, 1],
  ['08:00', 'type-body-shopper', 115, 1],
  ['20:00', 'type-body-shopper', 115, 1],
  ['Opens', 'type-label', 141, 1],
  ['Closes', 'type-label', 141, 1],
  ['Total parcel spaces', 'type-label', 328, 1],
  ['e.g. 10', 'type-body-shopper', 302, 1],
  ['Small parcel fee (₱)', 'type-label', 328, 1],
  ['Medium parcel fee (₱)', 'type-label', 328, 1],
  ['e.g. 15.00', 'type-body-shopper', 302, 1],
  ['e.g. 25.00', 'type-body-shopper', 302, 1],
  ['Accept GCash', 'type-caption', 236, 1], // a checkbox in a panel row: 268 less the 24pt box and gap-2
  ['GCash number', 'type-label', 294, 1],
  ['Instructions (optional)', 'type-label', 294, 1],
  ['e.g. 0917 123 4567', 'type-body-shopper', 268, 1],
  ['e.g. Send a screenshot after paying.', 'type-body-shopper', 268, 2],
  [
    'Payment methods',
    'font-jakarta-bold text-section-title',
    reg.wizardTitle,
    1,
  ],
  [
    'Parcel capacity',
    'font-jakarta-bold text-section-title',
    reg.wizardTitle,
    1,
  ],
  ['Payment methods', 'type-screen-title', 328, 1],
  ['Parcel capacity', 'type-screen-title', 328, 1],
  ['Barangay', 'type-label', 158, 1], // one of two fields side by side: (328 - gap-3) / 2
  ['City', 'type-label', 158, 1],
  ['Description (optional)', 'type-label', 328, 1],
  ['Details', 'font-jakarta-bold text-caption', reg.stop, 1],
  ['Documents', 'font-jakarta-bold text-caption', reg.stop, 1],
  ['Review', 'font-jakarta-bold text-caption', reg.stop, 1],
  [
    'Register your store',
    'font-jakarta-bold text-section-title',
    reg.wizardTitle,
    1,
  ],
  [
    'Store approved',
    'font-jakarta-bold text-section-title',
    reg.wizardTitle,
    1,
  ],
  ['Store setup', 'font-jakarta-bold text-section-title', reg.wizardTitle, 1],
  ['Needs attention', 'font-jakarta-bold text-caption', 304, 1], // the map label pill: 328 less px-3
  ['Your neighborhood pickup point starts here.', 'type-screen-title', 328, 2],
  ['Welcome to the neighborhood network.', 'type-screen-title', 328, 2],
  ['Your application needs attention.', 'type-screen-title', 328, 2],
  ['Your submitted application', 'type-screen-title', 328, 1],
  ['A few details, then you’re ready.', 'type-screen-title', 328, 2],
  [
    'Pin set near Sambag I, Cebu City, Central Visayas, Philippines. Tap the map to move it.',
    'font-jakarta-semibold text-caption',
    276,
    3,
  ], // the pin banner: 328 less px-3, the 20pt icon and gap-2
];

describe('Store Owner registration holds its strings at 360pt', () => {
  it.each(ownerRegistration)(
    '%s (%s) in %ipt, %i line(s)',
    (text, classes, fits, most) => {
      const [size, weight] = resolve(classes);
      expect({
        text,
        word: Math.round(longestWord(text, size, weight)) <= fits,
        lines: linesIn(text, size, weight, fits) <= most,
      }).toEqual({ text, word: true, lines: true });
    },
  );
});

// Store registration round 2 ("Pagtayo ng Tindahan", redesign/store-registration.html), at 360pt:
// a 328pt column after px-4. Each budget's derivation is beside it.
const registrationRound2: [string, string, number, number][] = [
  // [text, classes, budget, most lines]
  // The wizard sign: 360 less px-4, the 48pt back disc, gap-3, the placeholder's px-2 and border-2.
  ['Your store', 'font-jakarta-bold type-auth-title', 248, 1],
  ['Tindahan ni Aling Nena', 'font-jakarta-extrabold type-auth-title', 280, 2],
  // The stoop: 328 less the door sign (96 + mr-2) and gap-3.
  ['Not registered yet', 'font-jakarta-bold type-card-title', 212, 1],
  ['Not open yet', 'font-jakarta-bold type-card-title', 212, 1],
  ['Your store', 'type-metadata', 212, 1],
  // Lead headlines and bodies: the lead card's 296.
  [
    'Your neighbourhood pickup point starts here.',
    'font-jakarta-extrabold type-auth-title',
    296,
    3,
  ],
  [
    'Pick up where you left off.',
    'font-jakarta-extrabold type-auth-title',
    296,
    2,
  ],
  [
    'Your store is under review.',
    'font-jakarta-extrabold type-auth-title',
    296,
    2,
  ],
  [
    'Your store application is saved as a draft. Add 2 more photos, then send it for review.',
    'type-body-owner',
    296,
    4,
  ],
  [
    'Submitted 28 Sep, 10:30 AM. We’ll let you know when there’s an update.',
    'type-body-owner',
    296,
    3,
  ],
  ['OF 4', 'font-jakarta-extrabold type-metadata', 48, 1],
  // The credit ticket: 328 less the 108pt fan and px-4 either side.
  [
    '5 free parcel credits',
    'font-jakarta-extrabold type-section-title',
    188,
    2,
  ],
  [
    'Granted once when your store is approved. Each one covers a parcel you accept.',
    'type-caption',
    188,
    5,
  ],
  ['5 × 1 PARCEL', 'font-jakarta-extrabold type-metadata', 104, 1],
  ['Regalo', 'font-jakarta-extrabold type-metadata', 120, 1],
  // The credit line: 328 less pl-2/pr-3, the 34pt card and gap-3.
  [
    '5 free parcel credits arrive with approval.',
    'font-jakarta-semibold type-caption',
    262,
    2,
  ],
  // The turn band: 328 less pl-2/pr-4, the 40pt disc, gap-3 and the border.
  [
    'Retake 1 photo, then send it again',
    'font-jakarta-extrabold text-card-title',
    250,
    2,
  ],
  [
    'Fix your application, then send it again',
    'font-jakarta-extrabold text-card-title',
    250,
    2,
  ],
  [
    'Your application was not approved',
    'font-jakarta-extrabold text-card-title',
    250,
    2,
  ],
  [
    'Retake the barangay clearance',
    'font-jakarta-extrabold text-card-title',
    250,
    2,
  ],
  [
    'Your turn · Changes requested',
    'font-jakarta-semibold type-caption',
    250,
    1,
  ],
  ['Not approved · 12 Oct', 'font-jakarta-semibold type-caption', 250, 1],
  // The taped slip: 328 less mx-2, px-4, the 16pt note and gap-2.
  [
    'Note from the review team · 12 Oct',
    'font-jakarta-semibold type-caption',
    256,
    1,
  ],
  [
    'You can fix what the team found and send it again.',
    'type-body-owner',
    328,
    2,
  ],
  // A document card: 328 less p-3, the border, the 64pt photo and gap-3; its line less the 20pt icon.
  ['Government-issued ID', 'font-jakarta-extrabold type-card-title', 226, 2],
  ['Uploading photo…', 'font-jakarta-semibold type-caption', 198, 1],
  [
    'Choose a JPG, PNG or WebP photo no larger than 5 MB.',
    'font-jakarta-semibold type-caption',
    198,
    3,
  ],
  ['2 of 4 photos added', 'font-jakarta-extrabold type-section-title', 226, 1],
  ['All 4 photos added', 'font-jakarta-extrabold type-section-title', 226, 1],
  // Two compact buttons a row: (296 - gap-2) / 2, less the button's px-3, 20pt icon and gap.
  ['Take photo', 'type-label', 104, 1],
  ['Retake photo', 'type-label', 104, 1],
  ['Choose from gallery', 'type-label', 104, 2],
  // The details map: inset-3 either side, the button's px-4, the 20pt icon and gap-2.
  ['Use my current location', 'font-jakarta-bold type-caption', 244, 1],
  [
    'Or tap the map where your store is.',
    'font-jakarta-semibold type-caption',
    300,
    1,
  ],
  [
    'Needs a connection. Nothing has been sent.',
    'font-jakarta-semibold type-caption',
    328,
    2,
  ],
  // Field hints: 296 for a whole-width input, (328 - gap-3) / 2 less px-4 for a half one.
  ['e.g. Lahug', 'type-body-owner', 126, 1],
  ['e.g. Tindahan ni Rosa', 'type-body-owner', 296, 1],
  ['House number and street', 'type-body-owner', 296, 1],
  ['Landmarks, the gate colour, when to ring', 'type-body-owner', 296, 2],
  ['This goes on your sign. Watch the awning.', 'type-caption', 296, 2],
  // The pin picker's pill: 328 less px-3, the 16pt pin and gap-2.
  [
    'Move the map until the pin sits on your store.',
    'font-jakarta-bold type-caption',
    280,
    2,
  ],
  ['Set pin here', 'type-label', 260, 1],
  // The storefront preview: the awning less pl-4/pr-3, the 48pt disc and gap-3; the note less ml-8, mr-4, px-4.
  [
    'Brgy. San Roque, Quezon City',
    'font-jakarta-semibold type-caption',
    249,
    2,
  ],
  ['What shoppers read', 'font-jakarta-bold type-metadata', 248, 1],
  ['Documents · 4 of 4', 'font-jakarta-extrabold type-card-title', 208, 1],
  ['Only the AbotSari review team sees these photos.', 'type-caption', 264, 2],
  [
    'Submitted 28 Sep, 10:30 AM. In review.',
    'font-jakarta-bold type-caption',
    268,
    2,
  ],
  [
    'Your application cannot be submitted until you reconnect.',
    'font-jakarta-semibold type-caption',
    328,
    2,
  ],
  [
    'Withdrawing moves it back to a draft so you can change it.',
    'type-caption',
    328,
    2,
  ],
  // Approved: the Regalo card's 176 less px-4; the verified box less px-4, the 44pt seal and gap-3.
  ['Granted on approval', 'font-jakarta-extrabold type-metadata', 136, 1],
  ['parcel credits', 'font-jakarta-bold type-caption', 144, 1],
  [
    '5 welcome parcel credits added',
    'font-jakarta-extrabold type-section-title',
    328,
    2,
  ],
  [
    'Welcome to the neighbourhood network.',
    'font-jakarta-extrabold type-screen-title',
    328,
    2,
  ],
  [
    'Set your hours, capacity, payments, and fees before accepting bookings.',
    'type-body-owner',
    240,
    4,
  ],
  ['Approved · 12 Oct', 'font-jakarta-semibold type-caption', 248, 1],
  // The setup placard: 328 less border-2 and px-4; a row less pl-4/pr-3, the 40pt tile and two gap-3.
  ['Bago magbukas', 'font-jakarta-extrabold type-section-title', 292, 1],
  ['Before you open', 'font-jakarta-semibold type-metadata', 292, 1],
  ['Needed to open', 'font-jakarta-extrabold type-metadata', 104, 1],
  ['Pickup hours', 'font-jakarta-bold type-card-title', 120, 2],
  ['Small ₱20, Medium ₱35', 'type-caption', 120, 2],
  [
    'Opening your store needs a connection.',
    'font-jakarta-semibold type-caption',
    328,
    1,
  ],
  // Setup pages: the stage line (328); the Paalala note less mx-1, the border, px-4, the 24pt icon and gap-3.
  [
    'Shoppers can pay you 2 ways',
    'font-jakarta-extrabold type-auth-title',
    328,
    2,
  ],
  [
    'You offer both COD services',
    'font-jakarta-extrabold type-auth-title',
    328,
    2,
  ],
  [
    'Shoppers pay from ₱20 a parcel',
    'font-jakarta-extrabold type-auth-title',
    328,
    2,
  ],
  ['Open 6 days a week', 'font-jakarta-extrabold type-auth-title', 328, 1],
  ['Shoppers pay COD to the courier themselves', 'type-body-owner', 328, 2],
  [
    'Fix 2 things before saving',
    'font-jakarta-extrabold type-card-title',
    248,
    2,
  ],
  [
    'Your settings may not have saved',
    'font-jakarta-extrabold type-card-title',
    248,
    2,
  ],
  ['Check your connection, then press Save again.', 'type-caption', 248, 2],
  ['Show me', 'font-jakarta-bold type-caption', 200, 1],
  ['Save payment methods', 'type-label', 260, 1],
  ['Save COD options', 'type-label', 260, 1],
  // Hours: the big door (its 192 less px-6); a day row less the border, pl-4/pr-2, the 48pt day, gap-2
  // and the 80pt switch; one chip once they stack (less pl-14, the dash and gaps, and its px-2).
  ['SARADO', 'font-jakarta-extrabold type-tally-count', 280, 1],
  ['Today · 10:30 AM – 10:30 PM', 'font-jakarta-bold type-caption', 280, 1],
  ['Bukas kami', 'font-jakarta-extrabold type-section-title', 292, 1],
  [
    'Shoppers see these hours on your store page',
    'font-jakarta-semibold type-metadata',
    292,
    2,
  ],
  ['Closed all day', 'font-jakarta-semibold type-caption', 156, 1],
  ['SARADO', 'font-jakarta-extrabold type-metadata', 56, 1],
  ['12:30 PM', 'font-jakarta-bold type-caption', 97, 1],
  ['Set time', 'font-jakarta-semibold type-caption', 97, 1],
  ['Wed', 'font-jakarta-extrabold type-card-title', 48, 1],
  // Capacity: the hanging tag less px-2; the card less px-4.
  ['SPACES', 'font-jakarta-extrabold type-metadata', 60, 1],
  ['+ 82 more spaces', 'font-jakarta-extrabold type-caption', 240, 1],
  [
    'Count only the space you can keep safe and dry. Between 1 and 100.',
    'type-caption',
    294,
    3,
  ],
  // Payments: the door glass (328 less mx-3, p-3, the border and px-3); a counter sign (its 256 less px-4).
  ['BAYAD DITO', 'font-jakarta-extrabold type-auth-title', 252, 1],
  ['We accept', 'font-jakarta-bold type-metadata', 252, 1],
  [
    'No way to pay yet. Shoppers can’t book you.',
    'font-jakarta-semibold type-caption',
    252,
    2,
  ],
  ['Bayad dito sa tindahan', 'font-jakarta-extrabold type-body-owner', 224, 1],
  ['Add your number below', 'font-jakarta-bold type-body-owner', 224, 1],
  ['0917 123 4567', 'font-jakarta-extrabold type-verification-code', 224, 1],
  ['Send to this number', 'font-jakarta-semibold type-metadata', 170, 1],
  // A switch row: 328 less px-4, the 52pt switch and gap-3.
  ['Accept GCash', 'font-jakarta-extrabold type-card-title', 232, 1],
  ['Offer Prepay COD online', 'font-jakarta-extrabold type-card-title', 232, 1],
  ['Shoppers send it to your GCash number.', 'type-caption', 232, 2],
  // Fees: one tag of two on the cork board (348 less px-4 and gap-4, halved, less px-2).
  ['Medium parcel', 'font-jakarta-extrabold type-tag-word', 134, 1],
  ['Allowed: ₱15.00 to ₱50.00', 'font-jakarta-semibold type-metadata', 134, 2],
  ['How your price reads on the map', 'type-metadata', 182, 2],
  ['Open payment methods', 'font-jakarta-bold type-caption', 296, 1],
  // COD: a drawer compartment ((328 - mx-3 - p-3 - gap-2) / 2 less px-2), a route node (60), a step line.
  ['Deferred COD', 'font-jakarta-extrabold type-metadata', 120, 1],
  ['Prepay online', 'font-jakarta-extrabold type-metadata', 120, 1],
  ['KAHA', 'font-jakarta-extrabold type-metadata', 60, 1],
  ['ABONO', 'font-jakarta-extrabold type-metadata', 120, 1],
  ['PADALA', 'font-jakarta-extrabold type-metadata', 120, 1],
  ['Courier', 'font-jakarta-bold type-metadata', 60, 1],
  ['Shopper', 'font-jakarta-bold type-metadata', 60, 1],
  [
    'The shopper sends the COD to your e-wallet before it arrives.',
    'font-jakarta-semibold type-caption',
    268,
    3,
  ],
];

describe('Store registration round 2 holds its strings at 360pt', () => {
  it.each(registrationRound2)(
    '%s (%s) in %ipt, %i line(s)',
    (text, classes, fits, most) => {
      const [size, weight] = resolve(classes);
      expect({
        text,
        word: Math.round(longestWord(text, size, weight)) <= fits,
        lines: linesIn(text, size, weight, fits) <= most,
      }).toEqual({ text, word: true, lines: true });
    },
  );
});

// The owner nav at its tightest: one of five slots at 320pt is (320 - the bar's px-2 either side) / 5 = 60,
// and Scan keeps its label at 200% text, where its 12pt role draws at 24pt in a 68pt slot at 360.
it('holds the owner nav labels at 320pt, and Scan at 200% text', () => {
  const slot320 = Math.floor((320 - 2 * 8) / 5);
  for (const [text, classes] of [
    ['Home', 'type-metadata'],
    ['Bookings', 'type-metadata'],
    ['Parcels', 'type-metadata'],
    ['My store', 'font-jakarta-bold text-metadata'],
  ])
    expect({
      text,
      fits: Math.round(measure(text, ...resolve(classes))) <= slot320,
    }).toEqual({
      text,
      fits: true,
    });
  const [size, weight] = resolve('type-metadata');
  expect(Math.round(measure('Scan', size * 2, weight))).toBeLessThanOrEqual(68);
});

// The label that broke as "Booking / s" on a phone at Large text: a nav label is one line that
// shrinks to `minimumFontScale` 0.8 (owner-nav.tsx), so at 115% and 130% it must fit the 68pt
// slot at 360 once shrunk, bold as the active tab draws it.
it.each([1.15, 1.3])(
  'fits every active owner nav label in its 360pt slot at %sx text',
  (scale) => {
    const [size, weight] = resolve('font-jakarta-bold text-metadata');
    for (const text of ['Home', 'Bookings', 'Parcels', 'My store'])
      expect({
        text,
        fits: Math.round(measure(text, size * scale * 0.8, weight)) <= 68,
      }).toEqual({ text, fits: true });
  },
);

// Store Owner scan flow at 360pt: the page column is 328 (360 less px-4 either side).
const scan = {
  centred: 328, // CentredResult's title and body take the whole column
  head: 248, // ResultHead: 328 less the 64pt disc and gap-4
  card: 294, // a white card's inside: 328 less the borders and p-4 (or px-4)
  note: 262, // NoteCard: card less the 20pt icon and gap-3
  custody: 266, // CustodyLine: card less the 20pt icon and gap-2
  reason: 268, // a blocking reason: 328 less the panel's p-4, the 20pt icon and gap-2
  tick: 258, // a TickRow: card less the 24pt box and gap-3
  tickHead: 266, // the TickCard header: card less the 20pt icon and gap-2
  stage: 98, // one of the tracker's three stops: card / 3
  step: 250, // a permission step: card less the 32pt numeral and gap-3
  hubTitle: 236, // a hub door's title: card less the 48pt icon disc and gap-3
  hubButton: 208, // a hub door's scan button: card less the button's px-4, the QR icon, the arrow and two gap-2
  hubPlain: 234, // ...and its secondary: card less the button's px-4, the QR icon and gap-2
  camTitle: 272, // the camera bar: 328 less the 48pt back button and gap-2
  chip: 264, // the type chip: 328 less the chip's px-4, the 16pt icon and two gap-2, both words sharing it
  hint: 296, // the hint chip: 328 less its px-4
  checking: 210, // the Checking card inside the 270pt frame: less px-4, the spinner and gap-2
  backButton: 190, // "Back to scan options" beside Light: 328 less Light (~94) and gap-3, then its px-4
  pill: 110, // a pill's word in a parcel row, after its px-2, 16pt icon and gap-1
};
type Fit = [string, string, number, number];
const all = (texts: string[], classes: string, fits: number): Fit[] =>
  texts.map((t) => [t, classes, fits, 1]);
const ownerScan: Fit[] = [
  // Bar titles
  ...all(
    [
      'Pickup verified',
      'Confirm the handover',
      'Handover complete',
      'Release not confirmed',
      'Not ready to release',
      'Check expired',
      'Release refused',
      'Scan again',
      'Scanner unavailable',
      'Camera access needed',
      'Reconnect to scan',
      'Scan not checked',
      'Too many scans',
      'That code can’t be verified',
      'Booking QR can’t be used',
      'Walk-In request',
      'Walk-In request found',
      'Review Walk-In booking',
      'Decline Walk-In request',
      'Confirm Walk-In payment',
      'Walk-In booking active',
      'Result not confirmed',
      'Scan the booking QR',
      'Waiting for your decision',
      'Parcel 3 verified',
      'Parcel 3 handed over',
    ],
    'font-jakarta-bold text-section-title',
    reg.wizardTitle,
  ),
  // Footer actions: with an arrow or icon (reg.footer), or plain (reg.plainFooter)
  ...all(
    [
      'Scan again',
      'Scan pickup QR',
      'Scan pickup QR again',
      'Scan booking QR',
      'Scan next parcel',
      'Reload booking',
      'Refresh status',
      'Continue to handover',
      'Release verified parcel',
      'Confirm parcel release',
      'Releasing parcel…',
      'Review Walk-In booking',
      'Accept booking',
      'Accepting booking…',
      'Confirm cash & activate',
      'Confirming cash…',
      'Declining request…',
      'Decline request',
      'Open phone settings',
      'Try again',
      'Back to scan options',
    ],
    'type-label',
    reg.footer,
  ),
  ...all(
    [
      'Back to Home',
      'Back to verification',
      'Try scanning again',
      'Keep the request',
    ],
    'type-label',
    reg.plainFooter,
  ),
  ...all(
    [
      'Tick both checks above to confirm the release.',
      'Tick the check above to confirm the cash.',
      'Reconnect to release this parcel.',
    ],
    'type-caption',
    328,
  ),
  // Centred results
  ['This check is no longer open', 'type-auth-title', scan.centred, 2],
  ['This booking could not load', 'type-auth-title', scan.centred, 2],
  ['This check has expired', 'type-auth-title', scan.centred, 1],
  ['This parcel can’t be released', 'type-auth-title', scan.centred, 2],
  ['We don’t know yet if it was released', 'type-auth-title', scan.centred, 2],
  ['We don’t know yet if it went through', 'type-auth-title', scan.centred, 2],
  ['Let’s try a fresh code', 'type-auth-title', scan.centred, 1],
  ['Install the latest app to scan', 'type-auth-title', scan.centred, 2],
  ['We couldn’t reach AbotSari', 'type-auth-title', scan.centred, 1],
  ['No connection right now', 'type-auth-title', scan.centred, 1],
  ['AbotSari couldn’t check this code', 'type-auth-title', scan.centred, 2],
  ['Let AbotSari see the QR', 'type-auth-title', scan.centred, 1],
  ['Give it a moment', 'type-auth-title', scan.centred, 1],
  ['That booking QR is no longer valid', 'type-auth-title', scan.centred, 2],
  ['Scan the booking QR again', 'type-auth-title', scan.centred, 1],
  ['Booking Declined', 'type-auth-title', scan.centred, 1],
  [
    'Keep the parcel at your store. The QR and payment can only be checked online.',
    'type-body-owner',
    scan.centred,
    3,
  ],
  [
    'A verification lasts two minutes. Scan the shopper’s pickup QR again to release the parcel.',
    'type-body-owner',
    scan.centred,
    3,
  ],
  [
    'The connection dropped before AbotSari answered. Keep the parcel and refresh its status before doing anything else.',
    'type-body-owner',
    scan.centred,
    3,
  ],
  [
    'AbotSari allows 30 scans a minute. You can scan again in 60 seconds.',
    'type-body-owner',
    scan.centred,
    2,
  ],
  // Result heads
  ['This parcel is ready', 'type-auth-title', scan.head, 1],
  ['One parcel ready to hand over', 'type-auth-title', scan.head, 2],
  ['Verified, but not releasable yet', 'type-auth-title', scan.head, 2],
  ['Another parcel, safely claimed', 'type-auth-title', scan.head, 2],
  ['5 parcels, safely claimed', 'type-auth-title', scan.head, 2],
  ['4 down, 1 to go', 'type-auth-title', scan.head, 1],
  ['Ready to review', 'type-auth-title', scan.head, 1],
  ['This booking is active', 'type-auth-title', scan.head, 1],
  [
    'The QR is valid and nothing is left to pay for this parcel.',
    'type-body-owner',
    scan.head,
    3,
  ],
  [
    'The other 4 parcels need their own pickup scans.',
    'type-body-owner',
    scan.head,
    2,
  ],
  [
    'This booking QR opens a request. It does not release a parcel.',
    'type-body-owner',
    scan.head,
    3,
  ],
  // Hub
  ['A good handover starts here.', 'type-auth-title', 328, 1],
  ['Choose the QR the shopper is showing.', 'type-caption', 328, 1],
  [
    'Release a parcel',
    'font-jakarta-extrabold text-section-title',
    scan.hubTitle,
    1,
  ],
  [
    'Take a Walk-In booking',
    'font-jakarta-extrabold text-section-title',
    scan.hubTitle,
    1,
  ],
  [
    'Verify the shopper’s pickup QR before handing it over.',
    'type-body-owner',
    scan.card,
    2,
  ],
  [
    'Open a new request, then review its details and payment.',
    'type-body-owner',
    scan.card,
    2,
  ],
  ['Scan pickup QR', 'type-label', scan.hubButton, 1],
  ['Scan booking QR', 'type-label', scan.hubPlain, 1],
  ['One scan. One parcel.', 'font-jakarta-bold text-caption', scan.note, 1],
  // Notes, custody lines and reasons
  ['Check the code type', 'font-jakarta-bold text-caption', scan.note, 1],
  [
    'Continue one parcel at a time',
    'font-jakarta-bold text-caption',
    scan.note,
    1,
  ],
  ...all(
    [
      'No parcel has been released.',
      'No booking has been accepted.',
      'Nothing was checked or released.',
    ],
    'font-jakarta-bold text-caption',
    scan.custody,
  ),
  [
    'Money is still owed on this booking, such as a fee or COD.',
    'type-caption',
    scan.reason,
    2,
  ],
  [
    'The shopper has not yet paid back the COD your store covered.',
    'type-caption',
    scan.reason,
    2,
  ],
  [
    'A payment adjustment on this parcel is still open.',
    'type-caption',
    scan.reason,
    2,
  ],
  // Reasons are prose in a list that grows downward; each may take a second line.
  ...[
    'The COD paid to the courier is not settled yet.',
    'A refund to the shopper is still open.',
    'A payment dispute on this booking is open.',
    'The service fee is not confirmed yet.',
  ].map((t): Fit => [t, 'type-caption', scan.reason, 2]),
  [
    'AbotSari has no record of this release. The parcel is still held at your store. You can confirm again.',
    'type-caption',
    budget.screenNotice,
    3,
  ],
  // Camera
  ['Scan pickup QR', 'type-section-title', scan.camTitle, 1],
  ['Scan booking QR', 'type-section-title', scan.camTitle, 1],
  [
    'Ask the shopper to show their current code.',
    'type-caption',
    scan.camTitle,
    2,
  ],
  ['Pickup QR', 'font-jakarta-bold text-caption', scan.chip, 1],
  ['Opens a Walk-In request', 'type-caption', scan.chip, 1],
  [
    'Keep the QR inside the frame',
    'font-jakarta-bold text-caption',
    scan.hint,
    1,
  ],
  [
    'Checking with AbotSari…',
    'font-jakarta-bold text-caption',
    scan.checking,
    1,
  ],
  [
    'A booking QR opens a request. You’ll review and accept it before payment.',
    'type-caption',
    328,
    2,
  ],
  ['Back to scan options', 'type-label', scan.backButton, 1],
  ['Light', 'type-label', 60, 1],
  ['Open app settings', 'font-jakarta-bold text-caption', scan.step, 1],
  ['Allow camera access', 'font-jakarta-bold text-caption', scan.step, 1],
  ['Find AbotSari in your phone settings.', 'type-caption', scan.step, 1],
  // The Who card, its slip and pills
  ['Tracking', 'font-jakarta-semibold text-metadata', scan.card, 1],
  ['JT1043001234567', 'font-jakarta-bold text-screen-title', scan.card, 1],
  ['Parcel 5 of 5', 'type-caption', 160, 1],
  ...all(
    ['Received', 'Scan required', 'Verified', 'Claimed', 'Awaiting arrival'],
    'font-jakarta-bold text-metadata',
    scan.pill,
  ),
  [
    'Claimed 4 of 5 · 1 still at your store',
    'font-jakarta-semibold text-caption',
    scan.card,
    1,
  ],
  // Confirm card and Walk-In
  [
    'You’re handing over one parcel',
    'font-jakarta-bold text-caption',
    scan.tickHead,
    1,
  ],
  [
    'Shopper is here: Paolo L.',
    'font-jakarta-bold text-body-owner',
    scan.tick,
    1,
  ],
  [
    'Label matches JT1043001',
    'font-jakarta-bold text-body-owner',
    scan.tick,
    1,
  ],
  [
    'I received the ₱125.00 parcel fee.',
    'font-jakarta-bold text-body-owner',
    scan.tick,
    2,
  ],
  ...all(
    ['Review', 'Payment', 'Active'],
    'font-jakarta-bold text-metadata',
    scan.stage,
  ),
  [
    'Collect the ₱125.00 parcel fee in cash.',
    'font-jakarta-bold text-body-owner',
    scan.card,
    2,
  ],
  [
    'Review the request, then accept it.',
    'font-jakarta-bold text-body-owner',
    scan.card,
    1,
  ],
  ['Parcel fee due', 'font-jakarta-semibold text-caption', scan.card, 1],
  ['Cash at your store.', 'type-caption', scan.card, 1],
  ['Collect within 29m 59s', 'font-jakarta-semibold text-caption', 250, 1], // the due chip: card less its px-3, the 16pt icon and gap-1
  ['Reason for the shopper', 'type-label', 328, 1],
  ['This parcel is not on the booking', 'type-auth-title', scan.centred, 2],
  ['Status unavailable', 'font-jakarta-bold text-metadata', scan.pill, 1],
  [
    'Waiting for the payment to be confirmed.',
    'font-jakarta-bold text-body-owner',
    scan.card,
    2,
  ],
  [
    'This booking didn’t refresh. What you see may be out of date.',
    'type-caption',
    budget.screenNotice,
    3,
  ],
];

describe('Store Owner scan flow holds its strings at 360pt', () => {
  it.each(ownerScan)(
    '%s (%s) in %ipt, %i line(s)',
    (text, classes, fits, most) => {
      const [size, weight] = resolve(classes);
      expect({
        text,
        word: Math.round(longestWord(text, size, weight)) <= fits,
        lines: linesIn(text, size, weight, fits) <= most,
      }).toEqual({ text, word: true, lines: true });
    },
  );
});

// A fact row keeps label and value side by side, so the pair shares the card's 294 less gap-3.
it('holds the scan fact rows side by side at 360pt', () => {
  const pair = (label: string, value: string) =>
    measure(label, ...resolve('type-caption')) +
    measure(value, ...resolve('font-jakarta-bold text-caption'));
  for (const [label, value] of [
    ['Accepting reserves', '5 spaces and 5 credits'],
    ['Parcel spaces freed', '5'],
    ['Booking status', 'Waiting for your decision'],
    ['Receipt saved', 'Sep 28, 11:30 AM'],
    ['Parcel fee', '₱125.00'],
    ['COD', '₱12,500.00'],
  ] as const)
    expect({
      label,
      fits: Math.round(pair(label, value)) <= 294 - 12,
    }).toEqual({ label, fits: true });
});

// The owner's own phone: 393pt at Large text (1.15). Every chrome width above is fixed, so the
// column grows by 393 - 360 = 33pt while the text grows by 15%.
describe('Store Owner scan flow holds its strings at 393pt and Large text', () => {
  it.each(ownerScan)(
    '%s (%s) in %ipt + 33, %i line(s)',
    (text, classes, fits, most) => {
      const [size, weight] = resolve(classes);
      const large = size * 1.15;
      expect({
        text,
        word: Math.round(longestWord(text, large, weight)) <= fits + 33,
        lines: linesIn(text, large, weight, fits + 33) <= most,
      }).toEqual({ text, word: true, lines: true });
    },
  );
});

// Store Owner Bookings at 360pt: the 328pt column after px-4. A card's inner column is 328 less
// its 1pt border either side and p-4: 294.
const so = {
  column: 328,
  card: 294,
  cardButton: 234, // an AppButton across the card: 294 less the button's px-4 and a 20pt icon or arrow with gap-2
  plainCardButton: 262, // ...without an icon
  band: 266, // the reply band: 328 less the border, px-4, the 20pt clock and gap-2
  ledgerLabel: 146, // a ledger label beside its value: 294 less gap-3 and the widest featured value, ₱650.00 (about 136 with headroom)
  foot: 266, // a proof card's foot: 294 less gap-2 and the 20pt caret
  waitFoot: 238, // a waiting card's foot: 294 less the 20pt clock and caret and two gap-2
  pill: 258, // a pill's word alone on its wrapped row: 294 less px-2, the 16pt glyph and gap-1
  notice: 270, // the wallet notice: 328 less the border, p-3, the 20pt shield and gap-3
  leadBody: 260, // an inline LeadShell column: 328 less p-4, the 24pt icon and gap-3
  leadButton: 228, // a button in that column, less the button's px-4
  problem: 296, // the Problem panel's p-4
  problemButton: 236, // a button across it, less px-4 and the 20pt icon with gap-2
  columnButton: 268, // a button on the column with a 20pt icon: 328 less px-4, the icon and gap-2
};
const ownerBookings: [string, string, number, number][] = [
  ['Bookings', 'type-screen-title', so.column, 1],
  ['Make room for your neighbors.', 'type-caption', so.column, 1],
  ['A quick check before the next step.', 'type-caption', so.column, 1],
  ['A little breathing room.', 'type-caption', so.column, 1],
  ['Requests', 'font-jakarta-extrabold text-body-owner', WIDEST_TAB_LABEL, 1],
  ['Payments', 'font-jakarta-extrabold text-body-owner', WIDEST_TAB_LABEL, 1],
  [
    'On-Demand requests need your decision first.',
    'font-jakarta-bold text-caption',
    300,
    2,
  ], // 328 less the 20pt bolt and gap-2
  ['Reply in 59m 59s', 'font-jakarta-extrabold text-section-title', so.band, 1],
  [
    'Reply by Sep 28, 10:42 AM',
    'font-jakarta-extrabold text-section-title',
    so.band,
    1,
  ],
  [
    'Reply window closed',
    'font-jakarta-extrabold text-section-title',
    so.band,
    1,
  ],
  ['Juan S.', 'font-jakarta-extrabold text-section-title', so.card, 1],
  ['#1042', 'type-caption', so.card, 1],
  ['Requested advance', 'font-jakarta-bold text-body-owner', so.ledgerLabel, 2],
  ['Parcel fees', 'type-caption', so.ledgerLabel, 1],
  ['1 small · J&T Express', 'font-jakarta-semibold text-caption', 190, 1], // beside "Parcel" (about 46) and gap-3
  ['Includes ₱650.00 COD funding.', 'type-caption', 220, 1], // beside the GCash chip and gap-2
  ["Review Juan's request", 'type-label', so.cardButton, 1],
  ['Review request', 'type-label', so.plainCardButton, 1],
  ['Scan booking QR', 'type-label', so.cardButton, 1],
  [
    'Check your wallet first',
    'font-jakarta-bold text-body-owner',
    so.notice,
    1,
  ],
  [
    'A payment screenshot is evidence. Confirm the actual transfer in your wallet app.',
    'type-caption',
    so.notice,
    3,
  ],
  ['Ready to verify', 'font-jakarta-bold text-section-title', so.column, 1],
  ['Waiting for shopper', 'font-jakarta-bold text-section-title', so.column, 1],
  ['Reference submitted', 'font-jakarta-bold text-metadata', so.pill, 1],
  ['Proof submitted', 'font-jakarta-bold text-metadata', so.pill, 1],
  ['Cash at counter', 'font-jakarta-bold text-metadata', so.pill, 1],
  ['No proof yet', 'font-jakarta-bold text-metadata', so.pill, 1],
  ['3 parcels', 'font-jakarta-bold text-metadata', so.pill, 1],
  ['GCash', 'font-jakarta-extrabold text-metadata', so.pill, 1],
  ['#1046 · 3 parcels', 'type-caption', 130, 1], // beside the amount: 294 less gap-3 and "₱12,345.00" in money-tabular (about 152)
  ['Expected', 'font-jakarta-semibold text-metadata', 152, 1],
  ['Verify payment', 'font-jakarta-extrabold text-body-owner', so.foot, 1],
  [
    'Payment deadline Sep 28, 10:42 AM',
    'font-jakarta-semibold text-caption',
    so.waitFoot,
    2,
  ],
  ['No payment deadline', 'font-jakarta-semibold text-caption', so.waitFoot, 1],
  [
    'No requests right now',
    'font-jakarta-bold text-section-title',
    so.leadBody,
    1,
  ],
  [
    'All payments checked',
    'font-jakarta-bold text-section-title',
    so.leadBody,
    1,
  ],
  [
    'New booking requests will appear here. Your store is ready for the next one.',
    'type-body-owner',
    so.leadBody,
    3,
  ],
  [
    'Accepted bookings will appear here while payment is still due.',
    'type-body-owner',
    so.leadBody,
    3,
  ],
  ['Go to Home', 'type-label', so.leadButton, 1],
  [
    "Bookings didn't load",
    'font-jakarta-bold text-section-title',
    so.problem,
    1,
  ],
  ['Check your connection, then try again.', 'type-body-owner', so.problem, 2],
  ['Try again', 'type-label', so.problemButton, 1],
  ['Show more bookings', 'type-label', so.columnButton, 1],
  ['Retry', 'type-label', so.columnButton, 1],
  [
    "Couldn't refresh payments. Showing what loaded at 10:42 AM.",
    'type-caption',
    276,
    2,
  ], // budget.screenNotice
  ['Confirming payments needs a connection.', 'type-caption', 264, 2], // OfflineNotice: 328 less p-4, the 24pt icon and gap-3
  ['Accepting and verifying need a connection.', 'type-caption', 264, 2],
  // A ready card's owed lines: the card column less its px-4 either side.
  ['Cash ₱12,345.00 still due', 'font-jakarta-semibold text-caption', 262, 1],
  [
    'Payment deadline Sep 28, 10:42 AM',
    'font-jakarta-semibold text-caption',
    262,
    1,
  ],
  [
    "More bookings didn't load. Press Show more to try again.",
    'type-caption',
    276,
    2,
  ], // budget.screenNotice
];

describe('Store Owner Bookings holds its strings at 360pt', () => {
  it.each(ownerBookings)(
    '%s (%s) in %ipt, %i line(s)',
    (text, classes, fits, most) => {
      const [size, weight] = resolve(classes);
      expect({
        text,
        word: Math.round(longestWord(text, size, weight)) <= fits,
        lines: linesIn(text, size, weight, fits) <= most,
      }).toEqual({ text, word: true, lines: true });
    },
  );
});

// The owner's phone: 393pt at Large text (1.15). The chrome is fixed, so every column grows by 33pt
// while the text grows by 15%. The two tab labels are the exception: toggleLayout() sizes their slot.
describe('Store Owner Bookings holds its strings at 393pt and Large text', () => {
  it.each(
    ownerBookings.filter(
      ([text]) => text !== 'Requests' && text !== 'Payments',
    ),
  )('%s (%s) in %ipt + 33, %i line(s)', (text, classes, fits, most) => {
    const [size, weight] = resolve(classes);
    const large = size * 1.15;
    expect({
      text,
      word: Math.round(longestWord(text, large, weight)) <= fits + 33,
      lines: linesIn(text, large, weight, fits + 33) <= most,
    }).toEqual({ text, word: true, lines: true });
  });
  it('sizes the toggle from the widest tab label and a two-digit count', () => {
    const [size, weight] = resolve('font-jakarta-extrabold text-body-owner');
    expect(Math.ceil(measure('Payments', size, weight))).toBeLessThanOrEqual(
      WIDEST_TAB_LABEL,
    );
    const [digits, digitWeight] = resolve(
      'font-jakarta-extrabold text-metadata',
    );
    expect(Math.ceil(measure('88', digits, digitWeight))).toBeLessThanOrEqual(
      WIDEST_COUNT,
    );
  });
});

// Store Owner booking flow (redesign/booking-flow.html) at 360pt. The page column is 328 (360 less
// px-4 either side); a bordered card's inner column is 294 (less the 1pt border and p-4 each side).
const flow = {
  bar: 272, // WizardBar title: 328 less the 48pt back target and gap-2
  card: 294, // inside a bordered card's px-4 / p-4
  rowLabel: 177, // a money Row's label: card less gap-3 and the widest amount, "₱12,345.00" in ExtraBold section-title (105)
  groupLabel: 270, // a CommitCard group label: card less the 16pt icon and gap-2
  callout: 264, // Callout: 328 less p-4, the 20pt icon and gap-3
  steps: 250, // a Steps item: card less the 32pt number and gap-3
  stepsLast: 236, // the danger Steps item: steps less its own p-3 band
  tick: 258, // a Gate's TickRow: 328 less the border, px-4, the 24pt box and gap-3
  button: 240, // an owner AppButton with an icon and arrow: 328 less px-4 either side, the 20pt icon and arrow and two gap-2
  outcome: 286, // the Outcome record's centred words: 328 less the border and px-5
  ticketLabel: 140, // an Outcome ticket row's label, beside its value
  facts: 180, // a Facts row's value beside its label ("Parcel credits", about 95) and gap-3 at 360
  banner: 264, // LookBanner / Stale: 328 less p-4, the 20pt icon and gap-3
  amountLabel: 200, // the label over a big amount, beside its chip or tag (about 80)
  matchHead: 200, // the match card's sand header, beside the wallet chip (about 70) and gap-2
  portion: 162, // a mixed portion row: card less the wallet chip (about 70), gap-3, the caret and gap-3
  chip: 262, // a reason chip: column less its px-4 either side
  field: 328, // a FormField label on the column
};
const bookingFlow: [string, string, number, number][] = [
  // Titles
  ['Booking', 'font-jakarta-bold text-section-title', flow.bar, 1],
  ['Review booking', 'font-jakarta-bold text-section-title', flow.bar, 1],
  [
    'Review Walk-In booking',
    'font-jakarta-bold text-section-title',
    flow.bar,
    1,
  ],
  ['Scan the booking QR', 'font-jakarta-bold text-section-title', flow.bar, 1],
  ['More credits needed', 'font-jakarta-bold text-section-title', flow.bar, 1],
  ['More space needed', 'font-jakarta-bold text-section-title', flow.bar, 1],
  ['Request expired', 'font-jakarta-bold text-section-title', flow.bar, 1],
  ['Request declined', 'font-jakarta-bold text-section-title', flow.bar, 1],
  ['Booking cancelled', 'font-jakarta-bold text-section-title', flow.bar, 1],
  ['Accept this booking?', 'font-jakarta-bold text-section-title', flow.bar, 1],
  ['Decline request', 'font-jakarta-bold text-section-title', flow.bar, 1],
  ['Waiting for payment', 'font-jakarta-bold text-section-title', flow.bar, 1],
  ['Booking is active', 'font-jakarta-bold text-section-title', flow.bar, 1],
  ['Payment still due', 'font-jakarta-bold text-section-title', flow.bar, 1],
  [
    'Two payments to check',
    'font-jakarta-bold text-section-title',
    flow.bar,
    1,
  ],
  ['Correction requested', 'font-jakarta-bold text-section-title', flow.bar, 1],
  [
    'Confirm Walk-In payment',
    'font-jakarta-bold text-section-title',
    flow.bar,
    1,
  ],
  ['Confirm the cash', 'font-jakarta-bold text-section-title', flow.bar, 1],
  ['Verify payment', 'font-jakarta-bold text-section-title', flow.bar, 1],
  [
    'Wrong recipient account',
    'font-jakarta-bold text-section-title',
    flow.bar,
    1,
  ],
  ['Confirm receipt?', 'font-jakarta-bold text-section-title', flow.bar, 1],
  ['Request a correction', 'font-jakarta-bold text-section-title', flow.bar, 1],
  // Actions
  ['Accept booking', 'type-label', flow.button, 1],
  ['Accept 3-parcel booking', 'type-label', flow.button, 1],
  ['Accepting booking…', 'type-label', flow.button, 1],
  ['Decline with a reason', 'type-label', flow.button, 1],
  ['Decline this request', 'type-label', flow.button, 1],
  ['Decline booking', 'type-label', flow.button, 1],
  ['Declining booking…', 'type-label', flow.button, 1],
  ['Confirm acceptance', 'type-label', flow.button, 1],
  ['Keep reviewing', 'type-label', flow.button, 1],
  ['Go to My store', 'type-label', flow.button, 1],
  ['Back to bookings', 'type-label', flow.button, 1],
  ['Back to payments', 'type-label', flow.button, 1],
  ['Back to requests', 'type-label', flow.button, 1],
  ['Review payments', 'type-label', flow.button, 1],
  ['Review submitted proof', 'type-label', flow.button, 1],
  ['Refresh booking', 'type-label', flow.button, 1],
  ['Confirm cash & activate', 'type-label', flow.button, 1],
  ['Confirm cash received', 'type-label', flow.button, 1],
  ['Confirming cash…', 'type-label', flow.button, 1],
  ['Confirm wallet receipt', 'type-label', flow.button, 1],
  ['Request corrected proof', 'type-label', flow.button, 1],
  ['Not in my GCash?', 'type-label', flow.button, 1],
  ['Confirm & activate booking', 'type-label', flow.button, 1],
  ['Confirm this payment', 'type-label', flow.button, 1],
  ['Confirming payment…', 'type-label', flow.button, 1],
  ['Back to proof', 'type-label', flow.button, 1],
  ['Send correction request', 'type-label', flow.button, 1],
  ['Reject and cancel booking', 'type-label', flow.button, 1],
  ['Cancel', 'type-label', flow.button, 1],
  ['Scan booking QR', 'type-label', flow.button, 1],
  ['Holds 3 spaces and 3 credits.', 'type-caption', flow.field, 1],
  // Reply clock: label and compact timer share a row; the hero timer has the row to itself.
  ['Reply in', 'font-jakarta-extrabold text-body-owner', 120, 1],
  ['59m 59s', 'font-jakarta-extrabold text-screen-title', 140, 1],
  [
    'By Sep 28, 10:42 AM PHT',
    'font-jakarta-extrabold text-screen-title',
    296,
    2,
  ],
  ['59m 59s', 'font-jakarta-extrabold text-credit-count', 296, 1],
  ['On-Demand requests need your decision first.', 'type-body-owner', 296, 2],
  // Who card and parcel rows
  ['Juan S.', 'font-jakarta-extrabold text-section-title', 170, 1], // beside the 48pt avatar, gap-3 and the type chip
  ['#1042 · 3 parcels', 'type-caption', 234, 1],
  ['Tap a parcel for its details.', 'type-caption', flow.card, 1],
  ['J&T Express', 'font-jakarta-bold text-body-owner', 206, 1], // card less the 40pt tile, the caret and two gap-3
  ['Medium · Beauty & care', 'type-caption', 206, 1],
  ['₱650.00, Ella funds it by GCash', 'font-jakarta-bold text-caption', 160, 2], // a fact value beside its label inside the canvas well
  ['None, prepaid', 'font-jakarta-bold text-caption', 160, 1],
  ['Sep 30 – Oct 1, 2026', 'font-jakarta-bold text-caption', 160, 1],
  // The commitment card
  ['If you accept', 'font-jakarta-bold text-section-title', flow.card, 1],
  [
    'What you’re agreeing to',
    'font-jakarta-bold text-section-title',
    flow.card,
    1,
  ],
  ['Due at pickup', 'font-jakarta-bold text-section-title', flow.card, 1],
  ['Holds now', 'font-jakarta-bold text-caption', flow.groupLabel, 1],
  ['You pay out', 'font-jakarta-bold text-caption', flow.groupLabel, 1],
  [
    'You collect at pickup',
    'font-jakarta-bold text-caption',
    flow.groupLabel,
    1,
  ],
  [
    'You collect at your counter',
    'font-jakarta-bold text-caption',
    flow.groupLabel,
    1,
  ],
  [
    'You collect before arrival',
    'font-jakarta-bold text-caption',
    flow.groupLabel,
    1,
  ],
  ['3 parcel spaces', 'font-jakarta-bold text-caption', 230, 1], // a hold chip: card less its px-3, icon and gap-2
  ['Cash advance to the courier', 'type-body-owner', flow.rowLabel, 2],
  ['Cash advance at delivery', 'type-body-owner', flow.rowLabel, 1],
  ['Cash reimbursement', 'type-body-owner', flow.rowLabel, 1],
  ['Payment before arrival', 'type-body-owner', flow.rowLabel, 1],
  ['COD in cash', 'type-body-owner', flow.rowLabel, 1],
  ['Or ₱682.50 if repaid digitally', 'type-caption', flow.rowLabel, 2],
  ['Already paid by Mia', 'type-caption', flow.rowLabel, 1],
  ['At today’s rates, fixed when you accept', 'type-caption', flow.rowLabel, 2],
  ['Total payment', 'font-jakarta-bold text-body-owner', flow.rowLabel - 24, 1], // nested Ledger: less its own px-4
  ['Conversion, 2%', 'type-body-owner', flow.rowLabel - 24, 1],
  [
    '₱12,345.00',
    'font-jakarta-extrabold text-section-title',
    flow.card - 120,
    1,
  ],
  // Callouts and steps
  [
    'You decide each advance',
    'font-jakarta-bold text-body-owner',
    flow.callout,
    1,
  ],
  [
    'Only accept if your store has enough cash, space, and credits.',
    'type-caption',
    flow.callout,
    2,
  ],
  ['Who pays, and when', 'font-jakarta-bold text-section-title', flow.card, 1],
  ['When you accept', 'font-jakarta-bold text-body-owner', flow.steps, 1],
  [
    'When the parcel arrives',
    'font-jakarta-bold text-body-owner',
    flow.steps,
    1,
  ],
  ['Before Juan picks up', 'font-jakarta-bold text-body-owner', flow.steps, 1],
  [
    'Juan pays the ₱25.00 fee and repays ₱669.50 in cash.',
    'type-caption',
    flow.steps,
    2,
  ],
  [
    'Space and credits are separate',
    'font-jakarta-bold text-body-owner',
    flow.callout,
    2,
  ],
  [
    'A top-up stays pending until its payment is reviewed.',
    'type-caption',
    flow.callout,
    2,
  ],
  ['You’re 2 credits short', 'type-screen-title', 296, 1],
  [
    'This booking needs 3 available credits. Your store has 1.',
    'type-body-owner',
    296,
    2,
  ],
  ['1 available, 3 needed', 'font-jakarta-bold text-caption', flow.facts, 1],
  ['Make room for Juan', 'font-jakarta-bold text-body-owner', flow.callout, 1],
  [
    'The parcel comes next',
    'font-jakarta-bold text-body-owner',
    flow.callout,
    1,
  ],
  [
    'The parcel is received only after arrival, a saved photo, and your confirmation.',
    'type-caption',
    flow.callout,
    3,
  ],
  [
    'No reservation will be made',
    'font-jakarta-bold text-body-owner',
    flow.callout,
    1,
  ],
  [
    'Scan the booking QR to decline',
    'font-jakarta-bold text-body-owner',
    flow.callout,
    2,
  ],
  [
    'Nothing to verify yet',
    'font-jakarta-bold text-body-owner',
    flow.callout,
    1,
  ],
  [
    'When the courier arrives',
    'font-jakarta-bold text-body-owner',
    flow.callout,
    1,
  ],
  [
    'Only confirmed amounts count',
    'font-jakarta-bold text-body-owner',
    flow.callout,
    1,
  ],
  [
    'Both portions are required',
    'font-jakarta-bold text-body-owner',
    flow.callout,
    1,
  ],
  [
    'Keep the booking inactive',
    'font-jakarta-bold text-body-owner',
    flow.callout,
    1,
  ],
  [
    'Juan’s booking is active',
    'font-jakarta-bold text-body-owner',
    flow.callout,
    1,
  ],
  [
    'A screenshot alone isn’t confirmation',
    'font-jakarta-bold text-body-owner',
    flow.callout,
    2,
  ],
  ['No screenshot sent', 'font-jakarta-bold text-body-owner', flow.callout, 1],
  [
    'Payment needs a correction',
    'font-jakarta-bold text-body-owner',
    flow.callout,
    1,
  ],
  [
    'Sending this cancels the booking',
    'font-jakarta-bold text-body-owner',
    flow.callout,
    2,
  ],
  [
    'Cash can’t be confirmed now',
    'font-jakarta-bold text-body-owner',
    flow.callout,
    1,
  ],
  ['Ready for arrivals', 'font-jakarta-bold text-body-owner', flow.callout, 1],
  // The active-booking hero: section title beside its 20pt icon and gap-3, like a Callout.
  [
    'Ready for arrivals',
    'font-jakarta-bold text-section-title',
    flow.callout,
    1,
  ],
  [
    'Booking completed',
    'font-jakarta-bold text-section-title',
    flow.callout,
    1,
  ],
  ['Confirmed payment', 'font-jakarta-bold text-section-title', flow.field, 1],
  ['Confirmed total', 'font-jakarta-bold text-body-owner', flow.rowLabel, 1],
  ['Conversion fee', 'type-body-owner', flow.rowLabel, 1],
  ['COD advance', 'type-body-owner', flow.rowLabel, 1],
  ['Other charges', 'type-body-owner', flow.rowLabel, 1],
  ['Not active yet', 'font-jakarta-bold text-body-owner', flow.callout, 1],
  ['What happens next', 'font-jakarta-bold text-section-title', flow.card, 1],
  ['After you send it', 'font-jakarta-bold text-section-title', flow.card, 1],
  [
    'Request a corrected proof',
    'font-jakarta-bold text-body-owner',
    flow.steps,
    1,
  ],
  ['Check it the same way', 'font-jakarta-bold text-body-owner', flow.steps, 1],
  [
    'This was already the corrected proof',
    'font-jakarta-bold text-body-owner',
    flow.steps,
    2,
  ],
  ['One correction window', 'font-jakarta-bold text-body-owner', flow.steps, 1],
  [
    'If it’s wrong again',
    'font-jakarta-bold text-body-owner',
    flow.stepsLast,
    1,
  ],
  [
    'This is the last chance',
    'font-jakarta-bold text-body-owner',
    flow.stepsLast,
    1,
  ],
  [
    'If the corrected proof is also wrong, rejecting it cancels the booking.',
    'type-caption',
    flow.stepsLast,
    3,
  ],
  // Outcome records
  ['The response window ended', 'type-screen-title', flow.outcome, 2],
  ['Request closed', 'type-screen-title', flow.outcome, 1],
  ['The payment window closed', 'type-screen-title', flow.outcome, 2],
  ['The corrected proof was rejected', 'type-screen-title', flow.outcome, 2],
  ['This booking was cancelled', 'type-screen-title', flow.outcome, 2],
  [
    'Reserved spaces and unused credit reservations have been released.',
    'type-body-owner',
    flow.outcome,
    3,
  ],
  ['Space or credit held', 'type-caption', flow.ticketLabel, 2],
  ['3 spaces released', 'type-caption', flow.ticketLabel, 1],
  ['Credit reservations released', 'font-jakarta-bold text-caption', 140, 2],
  ['Evidence is kept', 'type-caption', flow.ticketLabel, 1],
  ['This booking can’t be shown here', 'type-auth-title', flow.outcome, 2],
  // Amount panels and ledgers
  [
    'Expected in your GCash',
    'font-jakarta-semibold text-caption',
    flow.amountLabel,
    1,
  ],
  [
    'Remaining amount',
    'font-jakarta-semibold text-caption',
    flow.amountLabel,
    1,
  ],
  ['Cash still due', 'font-jakarta-semibold text-caption', 296, 1],
  ['Still due · Not active', 'font-jakarta-semibold text-caption', 296, 1],
  ['Correction deadline', 'font-jakarta-semibold text-caption', 296, 1],
  ['Sep 28, 10:57 AM', 'font-jakarta-extrabold text-tally-count', 296, 2],
  ['₱12,345.00', 'font-jakarta-extrabold text-tally-count', 296, 1],
  ['Not active yet', 'font-jakarta-bold text-metadata', 120, 1],
  ['One correction window, opened by your rejection.', 'type-caption', 296, 2],
  [
    'Waiting for corrected proof',
    'font-jakarta-bold text-section-title',
    296,
    1,
  ],
  ['Confirmed payment', 'type-caption', flow.card, 1], // a flex-wrap row: the amount wraps under it when they cannot share
  ['Reserved parcel spaces', 'type-caption', 200, 1],
  ['Confirmed so far', 'type-body-owner', flow.rowLabel, 1],
  ['Expected total', 'font-jakarta-bold text-body-owner', flow.rowLabel, 1],
  ['Total expected', 'font-jakarta-bold text-body-owner', flow.rowLabel, 1],
  ['Total expected', 'type-caption', 160, 1],
  ['Cash, still due', 'type-body-owner', flow.rowLabel, 1],
  ['GCash, confirmed', 'type-body-owner', flow.rowLabel, 1],
  ['Still due after this', 'type-body-owner', flow.rowLabel, 1],
  ['Parcels becoming active', 'type-body-owner', flow.rowLabel, 1],
  ['What this covers', 'font-jakarta-bold text-section-title', flow.field, 1],
  ['Wallet portion confirmed', 'font-jakarta-bold text-body-owner', 250, 1], // the ink tick note: less p-4, the 24pt box and gap-3
  ['Awaiting verification', 'type-caption', flow.portion, 1],
  ['Awaiting receipt', 'type-caption', flow.portion, 1],
  // Proof review
  [
    'Payment deadline paused while you review',
    'font-jakarta-semibold text-caption',
    268,
    2,
  ], // less px-4, the icon and gap-2
  [
    'Open GCash. Match all three.',
    'font-jakarta-extrabold text-body-owner',
    flow.matchHead,
    2,
  ],
  ['Expected amount', 'type-caption', flow.card, 1],
  ['Exact amount', 'font-jakarta-bold text-metadata', 120, 1],
  ['Short by ₱38.00', 'font-jakarta-bold text-metadata', 120, 1],
  ['₱12,345.00', 'font-jakarta-extrabold text-display', 170, 1], // beside the exact/short tag
  ['No reference sent', 'font-jakarta-bold text-body-owner', 190, 1],
  ['Sent to', 'type-caption', flow.card, 1],
  [
    'GCash •••• 4821',
    'font-jakarta-extrabold text-section-title',
    flow.card,
    1,
  ],
  ['Your GCash receiving account', 'type-caption', flow.card, 1],
  ['Ella’s screenshot', 'font-jakarta-bold text-body-owner', 234, 1],
  ['Tap to view it full screen and compare.', 'type-caption', 234, 2],
  [
    'Couldn’t load the screenshot. Match the amount and reference in your wallet app, or refresh later.',
    'type-caption',
    276,
    3,
  ],
  ['I matched this transfer in my GCash app.', 'type-body-owner', flow.tick, 2],
  ['Tick the box after checking GCash.', 'type-caption', flow.field, 1],
  ['Did ₱738.00 reach your GCash?', 'type-display', flow.field, 2],
  ['No matching transfer', 'font-jakarta-bold text-caption', 140, 2],
  // Forms
  ['Reason for declining', 'type-label', flow.field, 1],
  ['What needs correcting?', 'type-label', flow.field, 1],
  ['Cash you received', 'type-label', flow.field, 1],
  ['Not enough space', 'font-jakarta-semibold text-caption', flow.chip, 1],
  ['Unable to advance COD', 'font-jakarta-semibold text-caption', flow.chip, 1],
  [
    'Reference doesn’t match',
    'font-jakarta-semibold text-caption',
    flow.chip,
    1,
  ],
  [
    'Wrong recipient account',
    'font-jakarta-semibold text-caption',
    flow.chip,
    1,
  ],
  ['I received the full ₱12,345.00 in cash.', 'type-body-owner', flow.tick, 2],
  ['I counted the cash I received.', 'type-body-owner', flow.tick, 1],
  // Conditions
  [
    'Checking what happened',
    'font-jakarta-bold text-body-owner',
    flow.banner,
    1,
  ],
  [
    'This booking can’t be accepted',
    'font-jakarta-bold text-body-owner',
    flow.banner,
    1,
  ],
  [
    'This request was already decided',
    'font-jakarta-bold text-body-owner',
    flow.banner,
    1,
  ],
  [
    'This payment can’t be confirmed',
    'font-jakarta-bold text-body-owner',
    flow.banner,
    1,
  ],
  [
    'This proof can’t be returned',
    'font-jakarta-bold text-body-owner',
    flow.banner,
    1,
  ],
  [
    'Couldn’t refresh this booking',
    'font-jakarta-bold text-body-owner',
    flow.banner,
    1,
  ],
  [
    'AbotSari has no record of it. Nothing changed, so you can try again.',
    'type-caption',
    276,
    2,
  ],
  // The discard-reason DecisionSheet: its title and message in the sheet's text column (budget.alertBody).
  ['Discard your reason?', 'type-auth-title', 264, 1],
  [
    'What you typed is not sent. Nothing changes on this booking.',
    'type-body-owner',
    264,
    3,
  ],
  // The second-rejection DecisionSheet's message: budget.alertBody, the sheet's text column.
  [
    'This is the corrected proof. Rejecting it cancels the booking and releases its reserved spaces.',
    'type-body-owner',
    264,
    4,
  ],
];

describe('Store Owner booking flow holds its strings at 360pt', () => {
  it.each(bookingFlow)(
    '%s (%s) in %ipt, %i line(s)',
    (text, classes, fits, most) => {
      const [size, weight] = resolve(classes);
      expect({
        text,
        word: Math.round(longestWord(text, size, weight)) <= fits,
        lines: linesIn(text, size, weight, fits) <= most,
      }).toEqual({ text, word: true, lines: true });
    },
  );
});

// The owner's phone, 393pt at Large text (1.15): every column grows by 33pt while the text grows 15%.
describe('Store Owner booking flow holds its strings at 393pt and Large text', () => {
  it.each(bookingFlow)(
    '%s (%s) in %ipt + 33, %i line(s)',
    (text, classes, fits, most) => {
      const [size, weight] = resolve(classes);
      const large = size * 1.15;
      expect({
        text,
        word: Math.round(longestWord(text, large, weight)) <= fits + 33,
        lines: linesIn(text, large, weight, fits + 33) <= most,
      }).toEqual({ text, word: true, lines: true });
    },
  );
});

// Store Owner booking journey (redesign/owner-journey.html, "Likod ng Tindahan") at 360pt. The page
// column is 328 (360 less px-4 either side). Each budget is the column less the kit's own chrome.
const oj = {
  sign: 200, // the sign's name and sub-line: 360 less px-4 either side, the 48pt back disc, the 56pt cap ring and two gap-3
  turn: 234, // the turn band's words: 328 less its 1pt border either side, pl-2, pr-4, the 56pt countdown ring and gap-3
  page: 328, // a heading or line on the page column
  resiboTitle: 252, // a resibo head: 328 less px-4 either side, the 32pt mark and gap-3
  group: 272, // a resibo group label: 328 less px-4 either side, the 16pt icon and gap-2
  fee: 178, // a fee line's label beside its leader (8) and the widest amount, "₱12,345.00" ExtraBold section-title (~110)
  tag: 292, // an owed tag's label: 328 less its 2pt border either side and px-4 either side
  tagHalf: 122, // an owed tag in the two-tag row: (328 less gap-3) / 2, less its border and px-4 either side
  slip: 280, // a taped slip: 328 less mx-2 and px-4 either side
  steps: 284, // a step's words: 328 less the 32pt node and gap-3
  card: 292, // a meter or the still-due card: 328 less a 2pt border and p-4 either side
  callout: 264, // Callout, as flow.callout
  clip: 266, // the clipboard head: 328 less its border, px-4 either side, the 20pt icon and gap-2
  matchHead: 144, // the match slip's title: 328 less px-4 either side, the 48pt tile, the time chip (~80) and two gap-3
  matchRow: 252, // a match row's words: 328 less px-4 either side, the 32pt node and gap-3
  matchFoot: 272, // the match slip's foot: 328 less px-4 either side, the 16pt icon and gap-2
  dashed: 276, // the dashed "No screenshot sent" frame: 328 less its 2pt border and px-6 either side
  crate: 294, // the crate's hint: 328 less its border and px-4 either side
  shelf: 288, // the shelf's head: 328 less the 4pt frame and px-4 either side
  stamp: 150, // a rubber stamp's word, uppercase, pressed in a card's corner
};
const ownerJourney: [string, string, number, number][] = [
  // The sign and the turn band
  ['Juan S.', 'font-jakarta-extrabold text-auth-title', oj.sign, 1],
  [
    '#1046 · Pre-Scheduled · 3 parcels',
    'font-jakarta-semibold text-caption',
    oj.sign,
    2,
  ],
  ['Back', 'font-jakarta-bold text-label', 48, 1],
  ['Reply in 12m 30s', 'font-jakarta-extrabold text-card-title', oj.turn, 1],
  ['24m 18s left to pay', 'font-jakarta-extrabold text-card-title', oj.turn, 1],
  ['Can’t accept yet', 'font-jakarta-extrabold text-card-title', oj.turn, 1],
  ['Reply window ended', 'font-jakarta-extrabold text-card-title', oj.turn, 1],
  ['You said no', 'font-jakarta-extrabold text-card-title', oj.turn, 1],
  ['Two payments', 'font-jakarta-extrabold text-card-title', oj.turn, 1],
  ['Accept request', 'font-jakarta-extrabold text-card-title', oj.turn, 1],
  ['Deadline paused', 'font-jakarta-extrabold text-card-title', oj.turn, 1],
  ['Check the proof', 'font-jakarta-extrabold text-card-title', oj.turn, 1],
  ['Not in your account', 'font-jakarta-extrabold text-card-title', oj.turn, 1],
  ['All 3 on the way', 'font-jakarta-extrabold text-card-title', oj.turn, 1],
  ['Courier’s turn', 'font-jakarta-semibold text-caption', oj.turn, 1],
  [
    'While you check the proof',
    'font-jakarta-semibold text-caption',
    oj.turn,
    1,
  ],
  // Headings and the record
  [
    'You’re agreeing to this',
    'font-jakarta-bold text-screen-title',
    oj.page,
    1,
  ],
  [
    'Waiting for Ella’s payment',
    'font-jakarta-bold text-screen-title',
    oj.page,
    2,
  ],
  ['No space or credit was reserved.', 'text-body-owner', oj.page, 1],
  [
    'Declining closes this request. Nothing is held.',
    'text-caption',
    oj.slip,
    2,
  ],
  ['What’s next', 'font-jakarta-bold text-section-title', oj.page, 1],
  [
    'The shopper can make another request',
    'font-jakarta-bold text-body-owner',
    oj.steps,
    2,
  ],
  [
    'Nothing to undo on your side',
    'font-jakarta-bold text-body-owner',
    oj.steps,
    1,
  ],
  [
    'Receive each parcel with a photo',
    'font-jakarta-bold text-body-owner',
    oj.steps,
    2,
  ],
  ['Parcel spaces', 'font-jakarta-extrabold text-card-title', oj.card, 1],
  ['Settled at pickup', 'font-jakarta-bold text-body-owner', oj.callout, 1],
  ['One more chance', 'font-jakarta-bold text-body-owner', oj.callout, 1],
  // Resibo heads, groups and lines
  [
    'Confirming this payment',
    'font-jakarta-extrabold text-tag-word',
    oj.resiboTitle,
    1,
  ],
  ['Into your account', 'font-jakarta-extrabold text-caption', oj.group, 1],
  ['It covers', 'font-jakarta-extrabold text-caption', oj.group, 1],
  ['Then it starts', 'font-jakarta-extrabold text-caption', oj.group, 1],
  [
    'You pay out at delivery',
    'font-jakarta-extrabold text-caption',
    oj.group,
    1,
  ],
  [
    'Cash advance to the courier',
    'font-jakarta-semibold text-caption',
    oj.fee,
    2,
  ],
  // Owed tags
  ['Still expecting', 'font-jakarta-bold text-caption', oj.tag, 1],
  ['Cash part', 'font-jakarta-bold text-caption', oj.tagHalf, 1],
  ['GCash part', 'font-jakarta-bold text-caption', oj.tagHalf, 1],
  // Proof: the match slip and the polaroid
  [
    'Find it in your GCash',
    'font-jakarta-extrabold text-card-title',
    oj.matchHead,
    2,
  ],
  [
    'Find the transfer by the screenshot below.',
    'text-metadata',
    oj.matchRow,
    2,
  ],
  ['Match all three before you confirm', 'text-caption', oj.matchFoot, 1],
  [
    'Match the amount and reference in your wallet app.',
    'text-caption',
    oj.dashed,
    2,
  ],
  ['Returning this proof', 'font-jakarta-bold text-caption', oj.card, 1],
  // Stamps are drawn uppercase.
  [
    'Returning'.toUpperCase(),
    'font-jakarta-extrabold text-tag-word',
    oj.stamp,
    1,
  ],
  [
    'Returned'.toUpperCase(),
    'font-jakarta-extrabold text-tag-word',
    oj.stamp,
    1,
  ],
  [
    'Confirmed'.toUpperCase(),
    'font-jakarta-extrabold text-metadata',
    oj.stamp,
    1,
  ],
  // The crate and the shelf
  ['Tap a box for its details.', 'text-caption', oj.crate, 1],
  ['Your shelf', 'font-jakarta-extrabold text-section-title', oj.shelf, 1],
  ['3 of 3 still here', 'font-jakarta-semibold text-caption', oj.shelf, 1],
  // Half 2: the parcel side. A claimed shelf tag: the 60pt slot less px-2 either side.
  ['11:30', 'font-jakarta-extrabold text-metadata', 44, 1],
  // The turn band on parcel pages
  ...[
    'Both on the way',
    'Parcel 3 coming',
    '12 still coming',
    'Ready for pickup',
    '2 to hand over',
    'Booking completed',
    '1m 59s left on this scan',
    'This scan has expired',
    'Hand over after checking',
    'Receive parcel 3',
    'Check this delivery',
    'Collect ₱12,345.00 in cash',
    'Not ready to release',
    'Release not confirmed',
    'Parcel not on this booking',
  ].map(
    (t) =>
      [t, 'font-jakarta-extrabold text-card-title', oj.turn, 1] as [
        string,
        string,
        number,
        number,
      ],
  ),
  [
    'Ella’s turn · All 3 at your store',
    'font-jakarta-semibold text-caption',
    oj.turn,
    1,
  ],
  [
    'Courier’s turn · Space held until Sep 28, 3:00 PM',
    'font-jakarta-semibold text-caption',
    oj.turn,
    2,
  ],
  [
    'Your turn · then scan again',
    'font-jakarta-semibold text-caption',
    oj.turn,
    1,
  ],
  // The parcel box: 328 less its 2pt border and px-4 either side (292); the stencil beside the
  // widest pill ("Awaiting arrival", ~120) and gap-2.
  ['PARCEL 3 OF 3', 'font-jakarta-extrabold text-metadata', 164, 1],
  // The waybill head: 292 less px-3 either side, the 20pt truck, two gap-2 and "Expected" (~60).
  ['Shopee Xpress', 'font-jakarta-extrabold text-card-title', 172, 1],
  ['SP1046001', 'font-jakarta-extrabold text-verification-code', 200, 1],
  ['No tracking number', 'font-jakarta-semibold text-caption', 248, 1],
  // A waybill cell: half of 292 less px-3 either side; COD and the window take the full row.
  ['Category', 'text-metadata', 122, 1],
  ['Documents', 'font-jakarta-bold text-caption', 122, 2],
  ['₱12,345.00, you pay the courier', 'font-jakarta-bold text-caption', 268, 1],
  // The courier-cash line: 292 less px-3 either side, the 20pt coin and gap-2.
  [
    'Have ₱12,345.00 ready for the courier',
    'font-jakarta-semibold text-caption',
    240,
    2,
  ],
  // The box's foot: 324 less px-4 either side, two 20pt glyphs and two gap-3.
  ['View parcel 3 receipt', 'font-jakarta-extrabold text-body-owner', 228, 1],
  ['Receive parcel 3', 'font-jakarta-extrabold text-body-owner', 228, 1],
  // The claim ticket: 328 less its 2pt border and px-4 either side (292). Its head leaves pr-20 for
  // the stamp, less the 46pt cap and gap-3; a row is 292 less the 44pt box and gap-3.
  ['Paolo L.', 'font-jakarta-extrabold text-auth-title', 154, 1],
  ['#1046 · Pre-Scheduled · 3 parcels', 'text-caption', 154, 2],
  ['SP1046001', 'font-jakarta-extrabold text-display', 236, 1],
  ['Parcel 3 of 3 · Shopee Xpress', 'text-caption', 236, 1],
  ['Receipt photo saved Sep 28, 9:14 AM', 'text-caption', 236, 2],
  // The facts row: (328 less two gap-2) / 3, less a 1pt border and p-2 either side.
  ...['11:30 AM', '2 of 3', 'Completed'].map(
    (t) =>
      [t, 'font-jakarta-extrabold text-body-owner', 86, 1] as [
        string,
        string,
        number,
        number,
      ],
  ),
  ...['Last released', 'Spaces freed', 'Credits left'].map(
    (t) => [t, 'text-metadata', 86, 1] as [string, string, number, number],
  ),
  // The hand-over hero
  ['Hand parcel 3 over now', 'font-jakarta-bold text-display', oj.page, 2],
  ['All 12 handed over', 'font-jakarta-bold text-display', oj.page, 1],
  // The camera chip: 328 less pl-2 and pr-4, the 28pt QR disc and gap-2.
  [
    'Booking QR · Opens a Walk-In request',
    'font-jakarta-bold text-caption',
    268,
    1,
  ],
  ['Pickup QR · Verifies one parcel', 'font-jakarta-bold text-caption', 268, 1],
  // A pinned photo: the 212 stall width less p-3 either side.
  ['Photo comes next', 'font-jakarta-bold text-caption', 188, 1],
  ['After the courier payment is recorded.', 'text-metadata', 188, 2],
  ['The parcel with its label showing', 'text-metadata', 188, 2],
  ['Replacing this photo', 'font-jakarta-bold text-metadata', 260, 1],
  // Half 2 headings, notices and buttons on the page column
  ['Your earnings', 'font-jakarta-extrabold text-tag-word', oj.resiboTitle, 1],
  [
    'Due at the counter',
    'font-jakarta-extrabold text-tag-word',
    oj.resiboTitle,
    1,
  ],
  ['Paid from your drawer', 'font-jakarta-extrabold text-caption', oj.group, 1],
  ['You collect', 'font-jakarta-extrabold text-caption', oj.group, 1],
  ['Paid at', 'font-jakarta-semibold text-caption', oj.fee, 1],
  ['Receipt photo', 'font-jakarta-bold text-body-owner', 236, 1],
  ['How to allow it', 'font-jakarta-bold text-section-title', oj.page, 1],
  ['The photo didn’t upload', 'font-jakarta-bold text-auth-title', oj.page, 1],
  ...['Keep the label in the frame', 'No parcel has been released'].map(
    (t) =>
      [t, 'font-jakarta-bold text-body-owner', oj.callout, 2] as [
        string,
        string,
        number,
        number,
      ],
  ),
  [
    'Replacing swaps the receipt evidence for this parcel.',
    'font-jakarta-semibold text-caption',
    oj.card,
    2,
  ],
  [
    'The pickup QR is valid, but this parcel can’t leave your store until this is settled:',
    'text-caption',
    oj.card,
    3,
  ],
  // Buttons: the page column less the button's px-6 either side and a 24pt glyph with gap-2
  ...[
    'View earnings record',
    'Try the photo again',
    'Keep this photo',
    'Mark parcel received',
    'Remove photo',
    'Scan another QR',
  ].map((t) => [t, 'text-label', 248, 1] as [string, string, number, number]),
];

describe('Store Owner booking journey holds its strings at 360pt', () => {
  it.each(ownerJourney)(
    '%s (%s) in %ipt, %i line(s)',
    (text, classes, fits, most) => {
      const [size, weight] = resolve(classes);
      expect({
        text,
        word: Math.round(longestWord(text, size, weight)) <= fits,
        lines: linesIn(text, size, weight, fits) <= most,
      }).toEqual({ text, word: true, lines: true });
    },
  );
});

describe('Store Owner booking journey holds its strings at 393pt and Large text', () => {
  it.each(ownerJourney)(
    '%s (%s) in %ipt + 33, %i line(s)',
    (text, classes, fits, most) => {
      const [size, weight] = resolve(classes);
      const large = size * 1.15;
      expect({
        text,
        word: Math.round(longestWord(text, large, weight)) <= fits + 33,
        lines: linesIn(text, large, weight, fits + 33) <= most,
      }).toEqual({ text, word: true, lines: true });
    },
  );
});

// Store Owner Parcels page and parcel flow (redesign/parcels.html, parcel-flow.html) at 360pt.
// The page column is 328 (360 less px-4 either side); a bordered card's inner column is 294.
const pc = {
  bar: 272, // WizardBar title: 328 less the 48pt back target and gap-2
  button: 240, // an owner AppButton with an icon and arrow, as flow.button
  cardButton: 234, // a sand AppButton inside a card: 294 less px-4 either side, the 20pt icon and gap-2
  page: 328, // a heading, line or centred result on the page column
  card: 294, // inside a bordered card's p-4
  tally: 100, // a tally label: half the column less gap-x-6, the 16pt swatch, the count (~20) and two gap-2
  foot: 230, // a list card's foot: card less the 20pt icon, the 20pt caret and two gap-3
  payFoot: 151, // ...the Hold foot also carries ₱650.00 (67) and gap-3
  pill: 120, // the Completed pill beside "Earned ₱88.00" (103) and the caret on the history foot
  step: 266, // a parcel card's next-step row: card less the 20pt caret and gap-2
  well: 238, // a line in an Owner Panel well beside its 20pt icon: card less p-3 either side and gap-3
  noteHead: 246, // a note's caption row in its well: card less p-3 either side, the 16pt icon and gap-2
  sheetTitle: 276, // the note sheet's title: 328 less the 40pt avatar and gap-3
  band: 159, // a band label beside its value ("Sep 28, 12:00 PM", ExtraBold 127) and gap-2
  photoHead: 224, // the photo well's title beside "Required" (62) and gap-2
  dashed: 244, // the dashed "Take a photo" target: card less its border and p-6
  payHead: 234, // the pay card's head: card less the 48pt disc and gap-3
  tick: 224, // a tick row inside the pay card: card less the border, px-4, the 24pt box and gap-3
  tickRow: 258, // a TickRow on the page, as flow.tick
  tickHead: 266, // a TickCard header: 328 less the border, px-4, the 20pt icon and gap-2
  banner: 264, // LookBanner: 328 less p-4, the 20pt icon and gap-3
  notice: 276, // an InlineNotice on the page column
  result: 248, // ResultHead's text column: 328 less the 64pt disc and gap-4
  outcome: 286, // the Outcome record's centred words, as flow.outcome
  noteCard: 262, // a NoteCard: 328 less the border, p-4, the 20pt icon and gap-3
  record: 185, // a record row: card less the 32pt disc, gap-3, the time (53) and gap-3
  earn: 186, // "Total earned fees" beside ₱88.00 in display ExtraBold (~100) and gap-2
  chip: 262, // a reason chip: column less its px-4 either side
  heldNote: 264, // the photo screen's tint note: 328 less p-4, the 20pt icon and gap-3
  disclosure: 262, // the photo disclosure row: 328 less the border, px-4, the 20pt caret and gap-3
  factHalf: 135, // a two-up fact value: half the card less the pr-3
  stubLabel: 204, // the stub's "Courier payment" beside the Recorded stamp (~90)
  photoCaption: 154, // "Photo attached" beside the compact Retake button (~140)
  factLabel: 140, // a Facts row's label beside its value
};
const parcelsText: [string, string, number, number][] = [
  // Parcels page
  ['Parcels', 'type-screen-title', pc.page, 1],
  ['Parcel history', 'type-screen-title', pc.page, 1],
  ['Every arrival. Every handover.', 'type-caption', pc.page, 1],
  ['Ready for the next delivery.', 'type-caption', pc.page, 1],
  ['A record of completed handovers.', 'type-caption', pc.page, 1],
  [
    'In progress',
    'font-jakarta-extrabold text-body-owner',
    WIDEST_PARCEL_TAB,
    1,
  ],
  ['History', 'font-jakarta-extrabold text-body-owner', WIDEST_PARCEL_TAB, 1],
  ['at your store', 'type-caption', pc.tally, 1],
  ['still arriving', 'type-caption', pc.tally, 1],
  ['Ready for pickup', 'font-jakarta-extrabold text-section-title', pc.page, 1],
  ['Awaiting arrival', 'font-jakarta-extrabold text-section-title', pc.page, 1],
  ['#1043 · 3 parcels', 'type-caption', pc.card, 1],
  ['#1034 · 1 medium parcel', 'type-caption', pc.card, 1],
  ['3 of 3 received', 'font-jakarta-bold text-caption', pc.card, 1],
  ['J&T Express, SPX, Ninja Van', 'type-caption', pc.foot, 2],
  ['Parcel 3 still to arrive, Ninja Van', 'type-caption', pc.foot, 2],
  ['Received Sep 28, 9:14 AM', 'type-caption', pc.foot, 1],
  [
    'You pay the courier for parcel 2',
    'font-jakarta-semibold text-caption',
    pc.payFoot,
    2,
  ],
  ['Completed', 'font-jakarta-bold text-metadata', pc.pill, 1],
  ['Earned ₱88.00', 'type-caption', pc.foot, 1],
  ['No older handovers', 'type-caption', pc.page, 1],
  [
    'No parcels here yet',
    'font-jakarta-extrabold text-section-title',
    pc.page,
    1,
  ],
  [
    'Active bookings appear here once their required payment is confirmed.',
    'type-body-owner',
    pc.page,
    2,
  ],
  ['Review bookings', 'type-label', pc.button, 1],
  [
    'No completed handovers yet',
    'font-jakarta-extrabold text-section-title',
    pc.page,
    1,
  ],
  [
    'A booking appears here once every parcel in it has been claimed.',
    'type-body-owner',
    pc.page,
    2,
  ],
  [
    "Couldn't refresh parcels. Showing what loaded at 9:41 AM.",
    'type-caption',
    pc.notice,
    2,
  ],
  ['Receiving and releasing need a connection.', 'type-caption', pc.notice, 2],
  ["Parcels didn't load", 'font-jakarta-bold text-section-title', pc.card, 1],
  ["History didn't load", 'font-jakarta-bold text-section-title', pc.card, 1],
  ['Show older', 'type-label', pc.button, 1],
  // Flow titles
  ['Incoming parcels', 'font-jakarta-bold text-section-title', pc.bar, 1],
  ['Completed booking', 'font-jakarta-bold text-section-title', pc.bar, 1],
  ['Before you scan', 'font-jakarta-bold text-section-title', pc.bar, 1],
  ['Receive a parcel', 'font-jakarta-bold text-section-title', pc.bar, 1],
  ['Confirm parcel receipt', 'font-jakarta-bold text-section-title', pc.bar, 1],
  ['Parcel received', 'font-jakarta-bold text-section-title', pc.bar, 1],
  [
    'Photo couldn’t be saved',
    'font-jakarta-bold text-section-title',
    pc.bar,
    1,
  ],
  ['Received parcel', 'font-jakarta-bold text-section-title', pc.bar, 1],
  ['Check this delivery', 'font-jakarta-bold text-section-title', pc.bar, 1],
  ['Issue saved', 'font-jakarta-bold text-section-title', pc.bar, 1],
  // Actions
  ['Receive a parcel', 'type-label', pc.button, 1],
  ['Scan a parcel pickup QR', 'type-label', pc.button, 1],
  ['Scan pickup QR', 'type-label', pc.button, 1],
  ['View received parcels', 'type-label', pc.button, 1],
  ['Mark parcel as received', 'type-label', pc.button, 1],
  ['Back to booking', 'type-label', pc.button, 1],
  ['Back to history', 'type-label', pc.button, 1],
  ['Back to parcels', 'type-label', pc.button, 1],
  ['View handover history', 'type-label', pc.button, 1],
  ['View parcels', 'type-label', pc.button, 1],
  ['View booking record', 'type-label', pc.button, 1],
  ['Open booking', 'type-label', pc.button, 1],
  ['Retry parcel photo', 'type-label', pc.button, 1],
  ['Choose from gallery', 'type-label', pc.button, 1],
  ['Return to parcel', 'type-label', pc.button, 1],
  ['Record courier payment', 'type-label', pc.cardButton, 1],
  ['Save new photo', 'type-label', pc.cardButton, 1],
  ['Retake or replace photo', 'type-label', pc.cardButton, 1],
  ['Take new photo', 'type-label', pc.cardButton, 1],
  ['Retake', 'type-label', pc.cardButton, 1],
  ['Close', 'type-label', pc.button, 1],
  // Who card, band, shelf and notes
  ['Space held until', 'font-jakarta-bold text-caption', pc.band, 1],
  ['Courier window', 'font-jakarta-bold text-caption', pc.band, 1],
  ['Last parcel received', 'font-jakarta-bold text-caption', pc.band, 1],
  ['Sep 28, 12:00 PM', 'font-jakarta-extrabold text-body-owner', pc.card, 1],
  ['as of 9:41 AM', 'type-metadata', pc.card, 1],
  ['Urgent instructions', 'font-jakarta-bold text-caption', pc.noteHead, 1],
  ['Booking note', 'font-jakarta-bold text-caption', pc.noteHead, 1],
  ['Parcel note', 'font-jakarta-bold text-caption', pc.noteHead, 1],
  ['from Mia', 'type-caption', pc.noteHead, 1],
  ['Read full note', 'font-jakarta-bold text-caption', pc.noteHead, 1],
  ['No parcel note from Ana', 'type-caption', pc.noteHead, 1],
  ['No booking note from Ana', 'type-caption', pc.noteHead, 1],
  [
    'Urgent instructions from Mia T.',
    'font-jakarta-bold text-body-owner',
    pc.sheetTitle,
    2,
  ],
  ['#1045, applies to every parcel', 'type-caption', pc.sheetTitle, 1],
  // Parcel cards
  ['Parcels', 'font-jakarta-extrabold text-section-title', pc.page, 1],
  ['2 still to arrive', 'type-caption', pc.page, 1],
  ['All at your store', 'type-caption', pc.page, 1],
  ['Parcel 2', 'font-jakarta-extrabold text-body-owner', pc.card, 1],
  ['SP1045002', 'font-jakarta-extrabold text-auth-title', pc.card, 1],
  [
    'Clothing & accessories',
    'font-jakarta-bold text-body-owner',
    pc.factHalf,
    2,
  ],
  [
    '₱650.00, you pay the courier',
    'font-jakarta-bold text-body-owner',
    pc.card,
    1,
  ],
  ['₱650.00, courier paid', 'font-jakarta-bold text-body-owner', pc.card, 1],
  ['None, prepaid', 'font-jakarta-bold text-body-owner', pc.factHalf, 1],
  [
    'Have ₱650.00 ready for the courier',
    'font-jakarta-bold text-body-owner',
    pc.well,
    2,
  ],
  ['Funded by Mia, by GCash.', 'type-caption', pc.well, 1],
  ['At your store since Sep 27, 3:10 PM', 'type-caption', pc.card, 1],
  [
    'Delivery issue reported Sep 28, 12:00 PM',
    'font-jakarta-semibold text-caption',
    pc.card - 24,
    2,
  ],
  ['Receive parcel 2', 'font-jakarta-extrabold text-body-owner', pc.step, 1],
  [
    'View parcel 2 receipt',
    'font-jakarta-extrabold text-body-owner',
    pc.step,
    1,
  ],
  [
    'The fee is collected at pickup',
    'font-jakarta-bold text-caption',
    pc.noteCard,
    1,
  ],
  [
    'Each parcel has its own pickup QR',
    'font-jakarta-bold text-caption',
    pc.noteCard,
    1,
  ],
  [
    'Scan each received parcel’s own QR',
    'font-jakarta-bold text-caption',
    pc.noteCard,
    1,
  ],
  [
    'Verify before handing over',
    'font-jakarta-bold text-caption',
    pc.noteCard,
    1,
  ],
  ['This booking has no parcels at your store', 'type-auth-title', pc.page, 2],
  // Receive, COD and the photo
  [
    'Pay the Shopee Xpress courier first',
    'font-jakarta-extrabold text-body-owner',
    pc.payHead,
    2,
  ],
  ['Cash from your drawer, before you receive', 'type-caption', pc.payHead, 2],
  ['Courier COD amount', 'type-caption', pc.card, 1],
  ['Amount you paid the courier', 'type-label', pc.card, 1],
  ['Enter what you actually handed over.', 'type-caption', pc.card, 1],
  ['I paid ₱650.00 to the courier.', 'type-body-owner', pc.tick, 2],
  ['Enter the amount and tick the check.', 'type-caption', pc.card, 1],
  [
    'Record the courier payment and add the photo first.',
    'type-caption',
    pc.page,
    2,
  ],
  ['Add the receipt photo first.', 'type-caption', pc.page, 1],
  ['Tick the check after matching the label.', 'type-caption', pc.page, 1],
  ['Courier payment', 'font-jakarta-bold text-caption', pc.stubLabel, 1],
  ['Recorded', 'font-jakarta-bold text-metadata', pc.card, 1],
  ['Cash from your drawer, paid before receipt', 'type-caption', pc.card, 2],
  ['Paid to', 'type-caption', pc.factLabel, 1],
  ['Funded by', 'type-caption', pc.factLabel, 1],
  [
    'Parcel receipt photo',
    'font-jakarta-bold text-body-owner',
    pc.photoHead,
    1,
  ],
  ['Required', 'font-jakarta-semibold text-caption', pc.card, 1],
  ['Take a photo', 'font-jakarta-bold text-body-owner', pc.dashed, 1],
  ['Show the label and the whole box', 'type-caption', pc.dashed, 1],
  [
    'Replacing this photo. The new one is saved with the receipt.',
    'font-jakarta-semibold text-caption',
    pc.card - 24,
    2,
  ],
  ['Photo attached', 'font-jakarta-semibold text-caption', pc.photoCaption, 1],
  ['Previous photo', 'font-jakarta-semibold text-caption', pc.photoCaption, 1],
  [
    'Before you mark it received',
    'font-jakarta-bold text-caption',
    pc.tickHead,
    1,
  ],
  ['The parcel label matches this booking.', 'type-body-owner', pc.tickRow, 2],
  [
    'This parcel can’t be received',
    'font-jakarta-bold text-body-owner',
    pc.banner,
    1,
  ],
  [
    'Courier payment wasn’t recorded',
    'font-jakarta-bold text-body-owner',
    pc.banner,
    1,
  ],
  [
    'The photo wasn’t replaced',
    'font-jakarta-bold text-body-owner',
    pc.banner,
    1,
  ],
  [
    'AbotSari couldn’t confirm the new photo. Sending it again is safe: it is saved once.',
    'type-caption',
    pc.notice,
    3,
  ],
  ['Safely at your store', 'type-auth-title', pc.result, 1],
  ['Receipt is still pending', 'type-auth-title', pc.result, 2],
  ['Parcel 2 is already received', 'type-auth-title', pc.page, 2],
  ['Parcel 2 can’t be received', 'type-auth-title', pc.page, 2],
  [
    'AbotSari no longer shows it as arriving. Nothing was received on this screen.',
    'type-body-owner',
    pc.page,
    3,
  ],
  ['This parcel isn’t on this booking', 'type-auth-title', pc.page, 2],
  ['Booking progress', 'type-caption', pc.factLabel, 1],
  ['Parcel credits left', 'type-caption', pc.factLabel, 1],
  // The pickup heads-up and the completed record
  ['Parcel 3 hasn’t arrived', 'type-auth-title', pc.result, 1],
  [
    'The 2 received parcels can still be picked up.',
    'type-body-owner',
    pc.result,
    2,
  ],
  ['3 parcels claimed', 'type-auth-title', pc.result, 1],
  ['Booking record', 'font-jakarta-bold text-section-title', pc.card, 1],
  ['Booking accepted', 'font-jakarta-bold text-body-owner', pc.record, 1],
  ['Payment confirmed', 'font-jakarta-bold text-body-owner', pc.record, 1],
  ['Courier paid', 'font-jakarta-bold text-body-owner', pc.record, 1],
  ['Parcel 2, QR verified', 'font-jakarta-bold text-body-owner', pc.record, 1],
  ['Booking completed', 'font-jakarta-bold text-body-owner', pc.record, 1],
  ['Receipt photo saved', 'type-caption', pc.record, 1],
  ['Handed over to the shopper', 'type-caption', pc.record, 2],
  ['Total earned fees', 'font-jakarta-bold text-body-owner', pc.earn, 1],
  ['Parcel fees', 'type-caption', pc.factLabel, 1],
  ['Conversion fee', 'type-caption', pc.factLabel, 1],
  [
    '₱650.00 COD amount passed to the courier. It isn’t part of your earnings.',
    'type-caption',
    pc.card - 24,
    3,
  ],
  // The received parcel's photo
  ['At your store', 'font-jakarta-bold text-body-owner', pc.heldNote, 1],
  ['Receipt evidence', 'type-caption', pc.disclosure, 1],
  ['View parcel photo', 'font-jakarta-bold text-body-owner', pc.disclosure, 1],
  ['Hide parcel photo', 'font-jakarta-bold text-body-owner', pc.disclosure, 1],
  ['Saved with this parcel.', 'type-caption', pc.card, 1],
  ['The new photo is saved with the receipt.', 'type-caption', pc.notice, 2],
  [
    'Replacing changes the receipt evidence on record.',
    'font-jakarta-semibold text-caption',
    pc.card,
    2,
  ],
  // The scan's release refusal for a reason it does not name
  [
    'A payment on this booking still blocks the release.',
    'type-caption',
    pc.banner,
    2,
  ],
];

describe('Store Owner parcels hold their strings at 360pt', () => {
  it.each(parcelsText)(
    '%s (%s) in %ipt, %i line(s)',
    (text, classes, fits, most) => {
      const [size, weight] = resolve(classes);
      expect({
        text,
        word: Math.round(longestWord(text, size, weight)) <= fits,
        lines: linesIn(text, size, weight, fits) <= most,
      }).toEqual({ text, word: true, lines: true });
    },
  );
});

// The owner's phone, 393pt at Large text (1.15): every column grows by 33pt while the text grows 15%.
describe('Store Owner parcels hold their strings at 393pt and Large text', () => {
  it.each(parcelsText)(
    '%s (%s) in %ipt + 33, %i line(s)',
    (text, classes, fits, most) => {
      const [size, weight] = resolve(classes);
      const large = size * 1.15;
      expect({
        text,
        word: Math.round(longestWord(text, large, weight)) <= fits + 33,
        lines: linesIn(text, large, weight, fits + 33) <= most,
      }).toEqual({ text, word: true, lines: true });
    },
  );
});

// Shopper review ("Rate your pickup"), at 360pt: the screen column is 328 after px-4.
const rv = {
  signTitle: 268, // the tall sign's title beside the 48pt back disc: the bleed sign's px-4, less the disc and gap-3
  noteBody: 280, // a pinned note: 328 less its mx-2 and px-4
  footerButton: 268, // an AppButton across the footer: 328 less the button's px-4, a 20pt icon and gap-2
  banner: 264, // a footer banner or the toast: 328 less its px-4, the 20pt icon and gap-3
  column: 328, // text straight on the screen column
  promptBody: 296, // the booking page's rate card: 328 less the card's px-4
  promptButton: 264, // ...and a button across it, less the button's px-4
  fieldHead: 240, // "Your review" beside "Optional" on one row: 328 less the Optional label (~76pt) and gap-2
};
const reviewText: [string, string, number, number][] = [
  [
    'Rate your pickup',
    'font-jakarta-semibold text-body-shopper',
    rv.signTitle,
    1,
  ],
  ['Review posted', 'font-jakarta-semibold text-body-shopper', rv.signTitle, 1],
  ['Your review', 'font-jakarta-semibold text-body-shopper', rv.signTitle, 1],
  ['Final', 'font-jakarta-bold type-metadata', rv.noteBody, 1],
  ["Couldn't load this booking.", 'type-section-title', rv.noteBody, 2],
  ['You already reviewed this booking.', 'type-section-title', rv.noteBody, 2],
  ["This booking isn't complete yet.", 'type-section-title', rv.noteBody, 2],
  ['Post review', 'type-label', rv.footerButton, 1],
  ['Posting review', 'type-label', rv.footerButton, 1],
  ['Save changes', 'type-label', rv.footerButton, 1],
  ['Saving changes', 'type-label', rv.footerButton, 1],
  ['Try again', 'type-label', rv.footerButton, 1],
  ['Back to booking', 'type-label', rv.footerButton, 1],
  ['Edit review', 'type-label', rv.footerButton, 1],
  ['Cancel', 'type-label', rv.footerButton, 1],
  ['Review updated', 'type-label', rv.banner, 1],
  ['This review is final', 'type-label', rv.banner, 1],
  ["We couldn't confirm your review was posted.", 'type-label', rv.banner, 2],
  [
    "Your stars and text are kept. If it already went through, we'll show it.",
    'type-caption',
    rv.banner,
    3,
  ],
  ['How was your pickup?', 'type-auth-title', rv.column, 1],
  ['Tap a star to rate', 'type-caption', rv.column, 1],
  ['Choose a star rating to post.', 'type-caption', rv.column, 1],
  ["You're offline. Reconnect to post.", 'type-caption', rv.column, 1],
  ['Your review', 'type-label', rv.fieldHead, 1],
  ['Optional', 'type-caption', 76, 1],
  ['Excellent', 'type-credit-count', rv.column, 1],
  ['How was your pickup?', 'type-section-title', rv.promptBody, 1],
  ['Tap a star to start your review.', 'type-caption', rv.promptBody, 1],
  ['See your review', 'type-label', rv.promptButton, 1],
];

describe('the shopper review holds its strings at 360pt', () => {
  it.each(reviewText)(
    '%s (%s) in %ipt, %i line(s)',
    (text, classes, fits, most) => {
      const [size, weight] = resolve(classes);
      expect({
        text,
        word: Math.round(longestWord(text, size, weight)) <= fits,
        lines: linesIn(text, size, weight, fits) <= most,
      }).toEqual({ text, word: true, lines: true });
    },
  );
});

// The test phone: 393pt at Large text (1.15), so every column grows 33pt while the text grows 15%.
describe('the shopper review holds its strings at 393pt and Large text', () => {
  it.each(reviewText)(
    '%s (%s) in %ipt + 33, %i line(s)',
    (text, classes, fits, most) => {
      const [size, weight] = resolve(classes);
      const large = size * 1.15;
      expect({
        text,
        word: Math.round(longestWord(text, large, weight)) <= fits + 33,
        lines: linesIn(text, large, weight, fits + 33) <= most,
      }).toEqual({ text, word: true, lines: true });
    },
  );
});

// Storefront pages (2026-10-14): My store, the owner's money pages, nearby, the store sheet,
// search and the active booking, at 360pt. The screen column is 328 after px-4.
const sf = {
  column: 328, // text straight on the screen column
  notice: 264, // a warning or danger notice: 328 less its px-3, the 24pt icon and gap-3
  dockMessage: 296, // the nearby dock's message: 360 less px-4, the 20pt icon and gap-3
  stallMeta: 132, // a stall's meta line: stallWidth 212 less px-4 and the medallion's pr-12
  tagBody: 292, // a parcel tag: 328 less the 2pt border and p-4
  placard: 300, // inside a placard: 328 less the 2pt border and px-3
  shopNote: 272, // the shop window's note: 328 less its mx-3 and px-4
  button: 260, // an AppButton across the column: less its px-4, a 20pt icon and gap-2
  compactButton: 150, // a compact AppButton beside another one
  barTitle: 268, // a WizardBar title beside the 48pt back control
  emptyRow: 260, // an empty panel: 328 less p-4, the 24pt icon and gap-3
  ticketStub: 78, // the credit ticket's stub at its narrowest: 104 less its px-3 and border-r-2
  ticketStubWide: 120, // the stub grows with its count, as the balance ticket's does
  ticketBody: 192, // the credit ticket's body: 328 less the stub and px-4
  fees: 130, // the fee placard in the two-up row: (328 - 12) / 2 less the border and px-3
  glassTitle: 58, // "Getting paid" in the two-up glass: 158 less border-4, p-3, the icon, the pencil and both gaps
  chip: 120, // a labelled chip (Edit store, Copy address)
  link: 80, // a short inline link (See all)
};
const storefrontText: [string, string, number, number][] = [
  ['No description yet.', 'type-body-shopper', sf.shopNote, 1],
  ['No tracking number', 'type-body-owner', sf.tagBody, 1],
  ['Only this one. Claim all is below.', 'type-metadata', sf.tagBody, 1],
  ['Timeline', 'font-jakarta-bold text-section-title', sf.tagBody, 1],
  [
    'Shows each parcel’s own claim QR, one after another.',
    'type-caption',
    sf.column,
    2,
  ],
  ['Not rated yet', 'type-caption', sf.stallMeta, 1],
  [
    'Type at least 3 characters to search streets and places.',
    'type-caption',
    sf.column,
    2,
  ],
  ['Address search is unavailable.', 'type-label', sf.notice, 1],
  ['You can still search store names.', 'type-caption', sf.notice, 2],
  [
    'No matching streets or places. Try a barangay or a street.',
    'type-caption',
    sf.column,
    2,
  ],
  ['Some details could not load.', 'type-label', sf.notice, 1],
  ['This is from the map listing.', 'type-caption', sf.notice, 1],
  [
    'This store has no booking type open right now.',
    'type-caption',
    sf.column,
    2,
  ],
  [
    'The owner accepts your request and confirms payment before activation. You arrange courier delivery.',
    'type-caption',
    sf.column,
    3,
  ],
  [
    'Fees are per parcel, paid to the store. COD fees are separate.',
    'type-caption',
    sf.placard,
    2,
  ],
  ['Copy address', 'type-label', sf.chip, 1],
  ['See all', 'type-label', sf.link, 1],
  [
    'This store isn’t taking bookings right now. Check back later or pick another store.',
    'type-caption',
    sf.column,
    3,
  ],
  ['Credit history', 'font-jakarta-bold text-section-title', sf.barTitle, 1],
  ['Buy credits', 'type-label', sf.button, 1],
  ['No credit changes yet.', 'type-body-owner', sf.emptyRow, 1],
  [
    'No reviews yet. Shoppers can rate you after a completed booking.',
    'type-body-owner',
    sf.emptyRow,
    3,
  ],
  ['Continue setup', 'type-label', sf.button, 1],
  [
    'Reviews didn’t load. Pull down to try again.',
    'type-caption',
    sf.column,
    2,
  ],
  [
    'No reviews yet. Shoppers can rate you after a completed booking.',
    'type-caption',
    sf.column,
    2,
  ],
  ['Your store details didn’t load.', 'type-body-owner', sf.column, 1],
  ['Edit store', 'font-jakarta-bold text-caption', sf.chip, 1],
  [
    'Accepting reserves a space. Receiving the parcel fills it.',
    'type-caption',
    sf.tagBody,
    2,
  ],
  ['credits ready', 'font-jakarta-semibold type-metadata', sf.ticketStub, 2],
  ['99', 'type-credit-count', sf.ticketStub, 1],
  ['120', 'type-credit-count', sf.ticketStubWide, 1],
  ['1000', 'type-credit-count', sf.ticketStubWide, 1],
  ['Parcel credits', 'font-jakarta-bold text-section-title', sf.ticketBody, 1],
  ['Getting paid', 'font-jakarta-extrabold text-body-owner', sf.glassTitle, 2],
  ['Per parcel, paid to you', 'type-metadata', sf.fees, 2],
  ['Log out of AbotSari?', 'type-auth-title', sf.column, 2],
  ['Stay signed in', 'type-label', sf.button, 1],
  ['No photo yet', 'type-caption', sf.column, 1],
  [
    'Shoppers see a new photo at once. Show your store’s front so they find it.',
    'type-caption',
    sf.column,
    2,
  ],
  ['Choose photo', 'type-label', sf.compactButton, 1],
  ['Send the same photo again', 'type-label', sf.button, 1],
  ['Address', 'type-label', sf.tagBody, 1],
  [
    'Your address and map pin were checked when your store was approved, so they can’t be changed here.',
    'type-caption',
    sf.tagBody,
    3,
  ],
];

describe('the storefront pages hold their strings at 360pt', () => {
  it.each(storefrontText)(
    '%s (%s) in %ipt, %i line(s)',
    (text, classes, fits, most) => {
      const [size, weight] = resolve(classes);
      expect({
        text,
        word: Math.round(longestWord(text, size, weight)) <= fits,
        lines: linesIn(text, size, weight, fits) <= most,
      }).toEqual({ text, word: true, lines: true });
    },
  );
});

// The test phone: 393pt at Large text (1.15), so every column grows 33pt while the text grows 15%.
describe('the storefront pages hold their strings at 393pt and Large text', () => {
  it.each(storefrontText)(
    '%s (%s) in %ipt + 33, %i line(s)',
    (text, classes, fits, most) => {
      const [size, weight] = resolve(classes);
      const large = size * 1.15;
      expect({
        text,
        word: Math.round(longestWord(text, large, weight)) <= fits + 33,
        lines: linesIn(text, large, weight, fits + 33) <= most,
      }).toEqual({ text, word: true, lines: true });
    },
  );
});

// Shopper profile (2026-10-15), at 360pt: the screen column is 328 after px-4.
const pf = {
  column: 328, // text straight on the screen column, or a sheet's column (360 less its px-4)
  signLine: 296, // a sign's own lines: 328 less the sign's px-4
  hint: 216, // "Edit profile" beside the medallion: signLine less the 64pt medallion and gap-4 (the emblem sits apart)
  under: 180, // the line under the valance: 320 (less pr-2) less the counter tag, gap-3, the 20pt icon and gap-2
  tag: 156, // inside the counter tag at its 60% cap: 192 less border-2 and px-4
  receipt: 272, // the receipt paper: 328 less its mx-3 and px-4
  receiptHead: 190, // "Your pickups" beside "Your last 12" and gap-3
  receiptMeta: 70, // "Your last 12" / "As of 9:41 AM" on the right of that row
  receiptCount: 196, // "Counting your pickups…" beside the 64pt number skeleton and gap-3
  receiptWarn: 124, // the failed line: receipt less the 24pt icon, the compact Retry and two gap-3
  receiptLine: 236, // the offline line: receipt less the 24pt icon and gap-3
  receiptTotal: 192, // "Completed" beside the tally number and gap-3
  receiptLink: 244, // See bookings: receipt less the 20pt arrow and gap-2
  row: 202, // the Account & security row: less the border, px-4, the 48pt disc, two gap-3 and the caret
  notice: 276, // an InlineNotice on the column: less its p-3, the 20pt icon and gap-2
  card: 294, // an Account & security card: less the border and p-4
  cardHead: 234, // its title: card less the 48pt disc and gap-3
  cardLine: 266, // its offline line: card less the 20pt icon and gap-2
  cardButton: 234, // an AppButton across that card: card less px-4, a 20pt icon and gap-2
  compactButton: 60, // the compact Retry's word
  sheetTitle: 268, // a sheet title beside its 48pt disc and gap-3
  sheetFact: 296, // a fact line: column less the 20pt icon and gap-3
  reason: 262, // a blocked reason: column less the border, px-4, the 20pt icon and gap-3
  plate: 250, // the name plate's label: less the border, px-4, the 32pt icon and gap-3
  readOnly: 264, // the read-only email and the signed-in strip: less px-4, the 20pt icon and gap-3
  button: 260, // an AppButton across the column: less its px-4, a 20pt icon and gap-2
};
const profileText: [string, string, number, number][] = [
  ['Edit profile', 'font-jakarta-bold text-caption', pf.hint, 1],
  ['Edit needs a connection', 'font-jakarta-bold text-caption', pf.hint, 2],
  ['Online Shopper', 'font-jakarta-semibold text-caption', pf.signLine, 1],
  [
    'Stores see your first name and last initial.',
    'font-jakarta-semibold text-caption',
    pf.under,
    3,
  ],
  ['At the counter', 'font-jakarta-semibold text-metadata', pf.tag, 1],
  ['Your pickups', 'type-card-title', pf.receiptHead, 1],
  ['Your last 12', 'font-jakarta-semibold text-metadata', pf.receiptMeta, 1],
  [
    'As of 9:41 AM',
    'font-jakarta-semibold text-metadata',
    pf.receiptMeta + 10,
    1,
  ],
  [
    'Counting your pickups…',
    'font-jakarta-bold text-body-shopper',
    pf.receiptCount,
    2,
  ],
  ['Couldn’t load your pickups', 'type-label', pf.receiptWarn, 2],
  ['They’re still on record.', 'type-metadata', pf.receiptWarn, 2],
  ['You’re offline', 'type-label', pf.receiptLine, 1],
  ['Your pickups load when you reconnect.', 'type-metadata', pf.receiptLine, 2],
  ['Retry', 'type-label', pf.compactButton, 1],
  [
    'No pickups yet',
    'font-jakarta-extrabold text-section-title',
    pf.receipt,
    1,
  ],
  [
    'Each finished booking prints here, with the store that held it.',
    'type-caption',
    pf.receipt,
    2,
  ],
  ['Find a store', 'type-label', pf.button, 1],
  ['and 12 more stores', 'font-jakarta-medium text-body-owner', pf.receipt, 1],
  ['Completed', 'font-jakarta-bold text-body-shopper', pf.receiptTotal, 1],
  ['See bookings', 'font-jakarta-bold text-body-owner', pf.receiptLink, 1],
  ['Account & security', 'type-card-title', pf.row, 1],
  ['Log out on every phone, close account', 'type-caption', pf.row, 2],
  ['Log out', 'type-label', pf.button, 1],
  [
    'Log out of AbotSari?',
    'font-jakarta-extrabold text-auth-title',
    pf.column,
    1,
  ],
  [
    'Your bookings stay as they are. Sign in with maria.santos@email.com to come back.',
    'type-body-shopper',
    pf.column,
    3,
  ],
  ['Stay signed in', 'type-label', pf.button, 1],
  ['You’re offline', 'type-caption', pf.notice, 1],
  [
    'Showing what loaded at 9:41 AM. Log out still works.',
    'type-caption',
    pf.notice,
    2,
  ],
  ['Log out still works.', 'type-caption', pf.notice, 1],
  ['Details saved. Stores see you as Maria S.', 'type-caption', pf.notice, 2],
  // Edit details
  ['Edit details', 'font-jakarta-extrabold text-auth-title', pf.signLine, 1],
  ['At the counter, stores will see', 'type-metadata', pf.plate, 1],
  ['First name', 'type-label', pf.column, 1],
  ['Last name', 'type-label', pf.column, 1],
  ['Mobile number', 'type-label', pf.column, 1],
  [
    'Stores use this to reach you about a parcel.',
    'type-caption',
    pf.column,
    2,
  ],
  ['Email', 'type-label', pf.column, 1],
  [
    'Verified. Email can’t be changed in the app.',
    'type-metadata',
    pf.readOnly,
    2,
  ],
  ['Save details', 'type-label', pf.button, 1],
  ['Saving…', 'type-label', pf.button, 1],
  ['2 details need a fix', 'type-caption', pf.notice, 1],
  ['1 detail needs a fix', 'type-caption', pf.notice, 1],
  ['Nothing was saved yet.', 'type-caption', pf.notice, 1],
  ['Couldn’t save your details', 'type-caption', pf.notice, 1],
  [
    'Check your connection and try again. What you typed is still here.',
    'type-caption',
    pf.notice,
    2,
  ],
  [
    'AbotSari had a problem. Try again. What you typed is still here.',
    'type-caption',
    pf.notice,
    2,
  ],
  // Account & security
  [
    'Account & security',
    'font-jakarta-extrabold text-auth-title',
    pf.signLine,
    1,
  ],
  [
    'Where you sign out or close your account.',
    'font-jakarta-semibold text-caption',
    pf.signLine,
    2,
  ],
  ['Signed in as', 'type-metadata', pf.readOnly, 1],
  [
    'Log out on every phone',
    'font-jakarta-extrabold text-card-title',
    pf.cardHead,
    1,
  ],
  ['Close account', 'font-jakarta-extrabold text-card-title', pf.cardHead, 1],
  [
    'Signs you out here and on any other phone using this account. Your bookings stay as they are.',
    'font-jakarta-medium text-body-owner',
    pf.card,
    4,
  ],
  [
    'You’re signed out everywhere and can’t sign in with this email again. If a booking or payment is still open, we’ll show you what to finish first.',
    'font-jakarta-medium text-body-owner',
    pf.card,
    6,
  ],
  ['Needs a connection.', 'type-caption', pf.cardLine, 1],
  ['Log out on every phone', 'type-label', pf.cardButton, 1],
  ['Close account', 'type-label', pf.cardButton, 1],
  [
    'Log out on every phone?',
    'font-jakarta-extrabold text-auth-title',
    pf.sheetTitle,
    2,
  ],
  [
    'Close your account?',
    'font-jakarta-extrabold text-auth-title',
    pf.sheetTitle,
    2,
  ],
  [
    'You’re signed out here and on any other phone using this account.',
    'font-jakarta-medium text-body-owner',
    pf.sheetFact,
    3,
  ],
  [
    'Your bookings stay as they are.',
    'font-jakarta-medium text-body-owner',
    pf.sheetFact,
    1,
  ],
  [
    'You’re signed out on every phone.',
    'font-jakarta-medium text-body-owner',
    pf.sheetFact,
    2,
  ],
  [
    'You won’t be able to sign in with maria.santos@email.com.',
    'font-jakarta-medium text-body-owner',
    pf.sheetFact,
    2,
  ],
  [
    'Past bookings stay on record for the stores that held them.',
    'font-jakarta-medium text-body-owner',
    pf.sheetFact,
    2,
  ],
  [
    'If a booking or payment is still open, we’ll show you what to finish first.',
    'type-caption',
    pf.column,
    2,
  ],
  ['Closing account…', 'type-label', pf.button, 1],
  ['Keep my account', 'type-label', pf.button, 1],
  ['Check again', 'type-label', pf.button, 1],
  ['You weren’t logged out. Nothing changed.', 'type-caption', pf.notice, 2],
  [
    'Your account wasn’t closed. Nothing changed.',
    'type-caption',
    pf.notice,
    2,
  ],
  ['Checking what happened…', 'type-caption', pf.notice, 1],
  ['We couldn’t confirm what happened', 'type-caption', pf.notice, 1],
  [
    'The request may have gone through. Nothing is sent twice.',
    'type-caption',
    pf.notice,
    2,
  ],
  [
    'The request may have gone through. Check again when you’re connected; nothing is sent twice.',
    'type-caption',
    pf.notice,
    3,
  ],
  [
    'Finish these before closing',
    'font-jakarta-extrabold text-auth-title',
    pf.sheetTitle,
    2,
  ],
  [
    'Your account is still open. It can close once nothing is in progress.',
    'type-body-shopper',
    pf.column,
    3,
  ],
  [
    'A booking isn’t finished yet',
    'font-jakarta-semibold text-body-owner',
    pf.reason,
    1,
  ],
  [
    'A store is still holding a parcel for you',
    'font-jakarta-semibold text-body-owner',
    pf.reason,
    2,
  ],
  [
    'A booking payment isn’t confirmed yet',
    'font-jakarta-semibold text-body-owner',
    pf.reason,
    2,
  ],
  [
    'A Deferred COD payment is still open',
    'font-jakarta-semibold text-body-owner',
    pf.reason,
    2,
  ],
  [
    'Something on your account is still open',
    'font-jakarta-semibold text-body-owner',
    pf.reason,
    2,
  ],
  ['Go to bookings', 'type-label', pf.button, 1],
  ['Not now', 'type-label', pf.button, 1],
];

describe('the shopper profile holds its strings at 360pt', () => {
  it.each(profileText)(
    '%s (%s) in %ipt, %i line(s)',
    (text, classes, fits, most) => {
      const [size, weight] = resolve(classes);
      expect({
        text,
        word: Math.round(longestWord(text, size, weight)) <= fits,
        lines: linesIn(text, size, weight, fits) <= most,
      }).toEqual({ text, word: true, lines: true });
    },
  );
});

// The test phone: 393pt at Large text (1.15), so every column grows 33pt while the text grows 15%.
describe('the shopper profile holds its strings at 393pt and Large text', () => {
  it.each(profileText)(
    '%s (%s) in %ipt + 33, %i line(s)',
    (text, classes, fits, most) => {
      const [size, weight] = resolve(classes);
      const large = size * 1.15;
      expect({
        text,
        word: Math.round(longestWord(text, large, weight)) <= fits + 33,
        lines: linesIn(text, large, weight, fits + 33) <= most,
      }).toEqual({ text, word: true, lines: true });
    },
  );
});

// The shopper booking flow (redesign/shopper-booking.html, built 2026-10-15). Every budget is the
// column @360pt: the screen's 328 after px-4, less each surface's own chrome.
const bk = {
  screen: 328, // a heading, lead or footer reason straight on the screen column
  notice: 264, // BoardNotice text: 328 less its px-4 (32), the 20pt icon and gap-3
  noticeAction: 212, // an InlineNotice under a BoardNotice's words: notice less its p-3, 20pt icon and gap-2
  typeText: 202, // a booking-type card's text: 328 less border 2.5×2, p-3, the 48pt disc, the 24pt tick and two gap-3
  typeNote: 186, // ...its "Deferred COD" line, after a 14pt tick and gap-1
  hung: 292, // a HungCard's inside (parcel tag, QR ticket, price tag): 328 less px-4 and the 2pt ring each side
  pick: 110, // a Pick tile in a two-up row: (hung − gap-3) / 2, less border 2.5×2 and px-3
  fold: 228, // the "Courier and tracking" fold: hung less the 20pt truck and caret and two gap-3
  feeChoice: 230, // a service-fee Choice inside the glass: 328 less the glass border 5×2 and p-3, the Choice's border-2 and p-3, the 24pt icon and gap-3
  fundChoice: 264, // a COD funding Choice: 328 less border-2, p-3, the 24pt icon and gap-3
  lockedFee: 234, // LockedCashFee: 328 less the border, p-3, the 24pt icon, the 20pt lock and two gap-3
  nested: 294, // the "Send it by" block: 328 less ml-4, border-l-2 and pl-4
  board: 292, // the price board and placard: 328 less border-2 each side and px-4
  boardHead: 164, // the board's heading: board less the 20pt receipt, gap-2 and "Updating prices…" beside it
  boardLabel: 158, // a big board line's label: board less the amount (≈110 at screen-title), the 8pt leader and two gap-2
  note: 296, // a pinned note: 328 less its px-4
  tick: 264, // the policy checkbox label: note less the 24pt box and gap-2
  reviewRow: 190, // a review row's text: 328 less border 1.5×2, p-3, the 44pt box, the fee tag (≈40) and two gap-3
  strip: 186, // the fix strip: 328 less pl-3, pr-1, the 20pt icon, two gap-2 and its "Show me" (≈90)
  autoLine: 196, // the auto-refresh line: 328 less the 16pt icon, two gap-2 and its compact Refresh (≈100)
  button: 260, // a full-width AppButton @360 (same as footerButton)
  hungButton: 232, // a compact AppButton inside a HungCard: hung less px-4, the 20pt icon and gap-2
  glassTitle: 250, // PayToCard's title: 328 less border 5×2, p-4 and the 28pt mark with gap-2
  glassHalf: 87, // one of PayToCard's two-up buttons: ((286 − gap-2) / 2) less px-3, the 20pt icon and gap-2
  step: 288, // a numbered step's text: 328 less the 28pt number and gap-3
  receipt: 296, // the receipt slip and its rejection note: 328 less px-4
  stamp: 140, // a stamp's word on the receipt slip, beside its heading
  smallStamp: 110, // the small stamp inside a wallet tab: (328 − gap-2)/2 less the tab's border and p-3, and the stamp's px-2
  dropzone: 292, // the receipt drop zone: 328 less border-2 and p-4
  sheet: 296, // a decision sheet's message: 360 less the sheet's px-4 and the card's p-4
};

const bookingText: [string, string, number, number][] = [
  // Step 1
  [
    'Deferred COD available to you',
    'font-jakarta-semibold text-metadata',
    bk.typeNote,
    1,
  ],
  [
    'Your courier won’t be redirected for you',
    'font-jakarta-bold type-label',
    bk.notice,
    2,
  ],
  ['Choose one to continue.', 'type-caption', bk.screen, 1],
  ['Continue', 'type-label', bk.button, 1],
  // Step 2: the store's answer for this many parcels (InlineNotice on the column, 276; footer reason)
  ['Tindahan ni Rosa can’t take 5 parcels right now.', 'type-caption', 276, 2],
  ['Tindahan ni Rosa can’t take a booking right now.', 'type-caption', 276, 2],
  [
    'Its parcel space or credits are used up. Try another store.',
    'type-caption',
    276,
    2,
  ],
  [
    'Lower the number of parcels, or try another store.',
    'type-caption',
    276,
    2,
  ],
  ['Lower the number of parcels to continue.', 'type-caption', bk.screen, 1],
  ['This store can’t take a booking right now.', 'type-caption', bk.screen, 1],
  ['Continue with 5 parcels', 'type-label', bk.button, 1],
  // Step 3: COD over the store's limits (InlineNotice in the HungCard: hung less p-3, icon, gap-2)
  [
    'This is over the store’s COD limit: ₱999,999,999 for Prepay COD online and ₱999,999,999 for Deferred COD.',
    'type-caption',
    240,
    4,
  ],
  [
    'You can still choose another way to pay the courier next.',
    'type-caption',
    240,
    2,
  ],
  [
    'Lower the amount, or pick a store that takes larger COD.',
    'type-caption',
    240,
    2,
  ],
  [
    'We couldn’t load this store’s booking options',
    'font-jakarta-bold type-label',
    bk.notice,
    2,
  ],
  // Step 2
  [
    'Each parcel pays its own size fee. You’ll see the exact total before you send.',
    'type-caption',
    bk.board,
    2,
  ],
  // Step 3: the parcel tag
  [
    'Copies what’s inside, the size and the payment. You can still change each one.',
    'type-caption',
    bk.hung,
    3,
  ],
  ['What’s inside?', 'font-jakarta-bold type-card-title', bk.hung, 1],
  ['Helps the store handle and keep it safely.', 'type-caption', bk.hung, 2],
  ['Size', 'font-jakarta-bold type-card-title', bk.hung, 1],
  ['Envelope, pouch', 'type-caption', bk.pick, 2],
  ['Payment for this parcel', 'font-jakarta-bold type-card-title', bk.hung, 1],
  ['Already paid to the seller', 'type-caption', bk.pick, 2],
  ['Paid when it’s delivered', 'type-caption', bk.pick, 2],
  ['Cash on delivery', 'font-jakarta-bold type-card-title', bk.pick, 2],
  ['COD amount the courier collects', 'type-label', bk.hung, 1],
  [
    'You choose who pays the courier in the next step. Nothing is paid here.',
    'type-caption',
    bk.hung,
    2,
  ],
  [
    'Nothing is paid here. Fees come after the store accepts.',
    'type-caption',
    bk.hung,
    2,
  ],
  ['When will it arrive?', 'font-jakarta-bold type-card-title', bk.hung, 1],
  ['Courier and tracking', 'type-label', bk.fold, 1],
  [
    'Optional · courier, tracking number, description',
    'type-caption',
    bk.fold,
    2,
  ],
  ['What it looks like', 'type-label', bk.hung, 1],
  ['Note for the store (all parcels)', 'type-label', bk.note, 1],
  ['Show me', 'type-label', bk.button, 1],
  [
    'Parcel 1: 2 answers missing',
    'font-jakarta-semibold type-caption',
    bk.strip,
    1,
  ],
  [
    'Its details are lost and the price board updates.',
    'type-body-shopper',
    bk.sheet,
    2,
  ],
  // Step 4
  [
    'Cash · paid at the counter',
    'font-jakarta-semibold text-label',
    bk.lockedFee,
    1,
  ],
  [
    'With the COD, when you claim. It stays cash while every COD parcel uses Deferred COD.',
    'font-jakarta text-caption',
    bk.lockedFee,
    4,
  ],
  ['How will you pay?', 'font-jakarta-bold type-screen-title', bk.screen, 1],
  ['Nothing is paid now', 'font-jakarta-bold type-label', bk.notice, 1],
  ['The service fee', 'font-jakarta-bold type-section-title', bk.screen, 1],
  ['This store takes cash only', 'font-jakarta-bold type-label', bk.notice, 1],
  ['Change to Walk-In', 'type-label', bk.notice, 1],
  [
    'Who pays the courier?',
    'font-jakarta-bold type-section-title',
    bk.screen,
    1,
  ],
  [
    'You hand it over in cash',
    'font-jakarta-semibold text-label',
    bk.fundChoice,
    1,
  ],
  [
    'At the counter, with the store owner.',
    'font-jakarta text-caption',
    bk.fundChoice,
    2,
  ],
  [
    'You send it online first',
    'font-jakarta-semibold text-label',
    bk.fundChoice,
    1,
  ],
  ['Send it by', 'type-label', bk.nested, 1],
  [
    'The store pays first',
    'font-jakarta-semibold text-label',
    bk.fundChoice,
    1,
  ],
  ['Choose who pays the courier for parcel 5.', 'type-caption', bk.strip, 2],
  ['Review my booking', 'type-label', bk.button, 1],
  ['Continue to how you’ll pay', 'type-label', bk.button, 1],
  // Step 5
  ['Check your parcels', 'font-jakarta-bold type-screen-title', bk.screen, 1],
  [
    'The prices changed while you were here',
    'font-jakarta-bold type-label',
    bk.notice,
    2,
  ],
  [
    'This store can’t take this booking right now',
    'font-jakarta-bold type-label',
    bk.notice,
    2,
  ],
  ['What you’ll pay', 'font-jakarta-bold type-label', bk.boardHead, 1],
  ['Updating prices…', 'font-jakarta-semibold type-metadata', bk.board, 1],
  ['CAN’T SEND NOW', 'font-jakarta-extrabold type-metadata', bk.board, 1],
  [
    'We couldn’t price this booking',
    'font-jakarta-bold type-label',
    bk.notice,
    1,
  ],
  [
    'At the counter when you claim',
    'font-jakarta-semibold type-caption',
    bk.boardLabel,
    2,
  ],
  [
    'By GCash, after the store accepts',
    'font-jakarta-semibold type-caption',
    bk.boardLabel,
    2,
  ],
  ['Edit how you’ll pay', 'type-label', bk.board, 1],
  ['Edit parcel 5', 'type-label', bk.reviewRow, 1],
  ['Remove parcel 5', 'type-label', bk.reviewRow, 1],
  [
    'I’ve checked the charges and agree to the booking policy',
    'type-label',
    bk.tick,
    2,
  ],
  ['Read the booking policy', 'font-jakarta-semibold type-label', bk.note, 1],
  ['No note for the store.', 'type-caption', bk.note, 1],
  ['Tick the policy box to send.', 'type-caption', bk.screen, 1],
  ['Confirm booking', 'type-label', bk.button, 1],
  // Request sent
  ['Refresh', 'type-label', bk.button, 1],
  ['Updates by itself · checked 10:47 AM', 'type-caption', bk.autoLine, 2],
  ['Copied.', 'type-caption', bk.noticeAction, 1],
  [
    'Show it to the store owner at the counter. They scan it to accept your booking.',
    'type-body-shopper',
    bk.screen,
    3,
  ],
  ['Booking QR, not a parcel claim QR', 'type-caption', bk.hung, 1],
  ['Open full-size QR', 'type-label', bk.hungButton, 1],
  ['Find the store', 'font-jakarta-bold type-label', bk.notice, 1],
  [
    'Tell your courier where to deliver',
    'font-jakarta-bold type-label',
    bk.notice,
    2,
  ],
  ['View booking', 'type-label', bk.button, 1],
  ['This request stays open.', 'type-caption', bk.screen, 1],
  [
    'Pinned at the store, not accepted yet',
    'font-jakarta-semibold type-caption',
    bk.board,
    1,
  ],
  [
    'Hold it up for the store owner. This QR asks for a booking; it does not release parcels.',
    'type-body-shopper',
    bk.screen,
    3,
  ],
  ['This QR expired', 'font-jakarta-bold type-label', bk.notice, 1],
  // Payment
  ['Why it changed', 'font-jakarta-bold type-label', bk.notice, 1],
  ['Don’t hand cash over yet', 'font-jakarta-bold type-label', bk.notice, 1],
  ['No receipt to send', 'font-jakarta-bold type-label', bk.notice, 1],
  ['Don’t send money yet', 'font-jakarta-bold type-label', bk.notice, 1],
  [
    'The store is checking',
    'font-jakarta-bold type-screen-title',
    bk.screen,
    1,
  ],
  [
    'Your payment timer is paused while they look.',
    'type-body-shopper',
    bk.screen,
    2,
  ],
  ['Send a new receipt', 'font-jakarta-bold type-screen-title', bk.screen, 1],
  [
    'The store couldn’t match your first one. Fix it before the window ends.',
    'type-body-shopper',
    bk.screen,
    2,
  ],
  ['I’ve sent it · add receipt', 'type-label', bk.button, 1],
  ['Reference number', 'type-label', bk.dropzone, 1],
  [
    'Add a screenshot or the reference number to send.',
    'type-caption',
    bk.screen,
    2,
  ],
  ['Send for checking', 'type-label', bk.button, 1],
  ['Reconnect to send it. Your receipt is kept.', 'type-caption', bk.screen, 1],
  ['Three things to do', 'font-jakarta-bold type-section-title', bk.screen, 1],
  [
    'Send ₱1,030.00 in your own GCash app',
    'font-jakarta-semibold type-label',
    bk.step,
    2,
  ],
  ['To the account above, exactly as shown.', 'type-caption', bk.step, 2],
  [
    'Come back and add the receipt',
    'font-jakarta-semibold type-label',
    bk.step,
    1,
  ],
  ['A screenshot, the reference number, or both.', 'type-caption', bk.step, 2],
  ['Your booking starts once they confirm it.', 'type-caption', bk.step, 2],
  [
    'Your booking starts then, and this page updates.',
    'type-caption',
    bk.step,
    2,
  ],
  [
    'Changed. You were quoted',
    'font-jakarta-semibold type-metadata',
    bk.hung,
    1,
  ],
  ['FOR CHECKING', 'font-jakarta-extrabold type-tag-word', bk.stamp, 1],
  // Stamps draw uppercase; the rows above measure the wider uppercase form, these the source words.
  ['For checking', 'font-jakarta-extrabold type-tag-word', bk.stamp, 1],
  ['Can’t send now', 'font-jakarta-extrabold type-metadata', bk.board, 1],
  ['RELEASED', 'font-jakarta-extrabold type-tag-word', bk.stamp, 1],
  ['Released', 'font-jakarta-extrabold type-tag-word', bk.stamp, 1],
  ['Recorded by the store owner', 'type-caption', bk.hung, 1],
  [
    'Too much COD sent online for this store',
    'font-jakarta-bold type-label',
    bk.notice,
    2,
  ],
  [
    'This booking can’t be priced as it is',
    'font-jakarta-bold type-label',
    bk.notice,
    2,
  ],
  ['Sent', 'type-caption', bk.receipt, 1],
  ['FOR CHECKING', 'font-jakarta-extrabold type-metadata', bk.smallStamp, 1],
  [
    'The store’s account',
    'font-jakarta-bold type-section-title',
    bk.glassTitle,
    1,
  ],
  ['Copy', 'type-label', bk.glassHalf, 1], // 'Copy number' in the mock is 98pt: too wide for half the glass at 360
  [
    'Reconnect to see the latest account before you copy it.',
    'type-caption',
    bk.receipt,
    2,
  ],
  ['You sent', 'font-jakarta-semibold type-metadata', bk.receipt, 1],
  ['View the receipt you sent', 'type-label', bk.receipt, 1],
  ['Why the store rejected it', 'font-jakarta-bold type-label', bk.receipt, 1],
  [
    'From your camera or gallery. JPG, PNG or WebP, up to 5 MB.',
    'type-caption',
    bk.dropzone,
    2,
  ],
  // Ended
  ['says', 'type-metadata', bk.receipt, 1],
  [
    'Sent money for this request?',
    'font-jakarta-bold type-label',
    bk.notice,
    1,
  ],
];

describe('the shopper booking flow holds its strings at 360pt', () => {
  it.each(bookingText)(
    '%s (%s) in %ipt, %i line(s)',
    (text, classes, fits, most) => {
      const [size, weight] = resolve(classes);
      expect({
        text,
        word: Math.round(longestWord(text, size, weight)) <= fits,
        lines: linesIn(text, size, weight, fits) <= most,
      }).toEqual({ text, word: true, lines: true });
    },
  );
});

// The test phone: 393pt at Large text (1.15), so every column grows 33pt while the text grows 15%.
describe('the shopper booking flow holds its strings at 393pt and Large text', () => {
  it.each(bookingText)(
    '%s (%s) in %ipt + 33, %i line(s)',
    (text, classes, fits, most) => {
      const [size, weight] = resolve(classes);
      const large = size * 1.15;
      expect({
        text,
        word: Math.round(longestWord(text, large, weight)) <= fits + 33,
        lines: linesIn(text, large, weight, fits + 33) <= most,
      }).toEqual({ text, word: true, lines: true });
    },
  );
});

// Parcel credits on PayMongo (2026-10-17), at 360pt: the screen column is 328 after px-4.
const cr = {
  column: 328, // text straight on the screen column
  sign: 328, // the credits awning: it bleeds to 360, less its own px-4
  button: 260, // an AppButton across the footer: less its px-4, a 20pt icon and gap-2
  compactButton: 264, // a compact sand button on the column: 328 less its px-4
  card: 88, // a rack card: (328 less two gap-2) / 3 = 104, less the card's px-2
  strip: 80, // the card's "₱8 each" strip: card less its px-1
  rackColumn: 104, // the gloss under a rack card: the whole column
  bigCard: 176, // the pack page's card: 208 (space16 × 3 + space4) less px-4
  bigStrip: 168, // ...its strip, less px-1
  midCard: 144, // a top-up's card: 168 (space16 × 2 + space10) less px-3
  mathCell: 92, // a ticket-math cell: (328 less px-3, the + and = and four gap-1) / 3
  estimate: 294, // inside the estimate panel: 328 less the border and p-4
  estimateLink: 274, // "See the estimate" beside its 16pt caret and gap-1
  estimateColumn: 84, // one estimate column: (294 less two gap-2) / 3, less px-1
  facts: 294, // a fact row: 328 less the panel border and px-4; label and value wrap apart
  factValue: 200, // a fact's value beside its label, which keeps at least its first word
  tagText: 148, // the waiting tag: 328 less border, pl-8, pr-3, the 94pt Continue, gap-3, the 20pt clock and gap-2
  notice: 260, // a notice: 328 less px-4, the 24pt icon and gap-3
  checking: 252, // "Checking your payment…": 328 less p-4, the three dots (32) and gap-3
  stamp: 280, // a top-up's rubber stamp hangs off the card's right-6: 328 less 24, less its px-3
  ticketStub: 66, // the balance ticket's stub at its narrowest: 84 (space16 + space5) less px-2 and border-r-2
  ticketStubWide: 120, // the stub grows with its count: "1000" is 116pt; the body wraps narrower beside it
  ticketBody: 212, // the balance ticket's body: 328 less the 84 stub and px-4
  slipHead: 244, // the slip's heading: 328 less px-4, the 40pt disc and gap-3
  slipLabel: 214, // a slip row's label: 296 less a 70pt amount and gap-x-3
  secure: 304, // the lock line: 328 less the 16pt lock and gap-2
  linkRow: 212, // a menu row: 328 less the panel's px-4, the 40pt disc, the 20pt caret and two gap-3
  historyTitle: 140, // a top-up's title: 296 less the 40pt card, gap-3, ₱480.00 (68), the caret and two gap-2
  historyLine: 244, // a top-up's line and stamp: 296 less the 40pt card and gap-3
  historyStamp: 224, // ...the stamp's own text, less its px-2 and border-2
  ledgerRow: 236, // a credit-activity row: 296 less the 48pt delta and gap-3
  pathText: 276, // How credits work: 328 less the 40pt coin and gap-3
};
const creditsText: [string, string, number, number][] = [
  // The awning, the door and the waiting tag.
  ['Parcel credits', 'font-jakarta-extrabold text-display', cr.sign, 1],
  ['Time for a top-up?', 'font-jakarta-extrabold text-display', cr.sign, 1],
  [
    'Pick a card from the rack',
    'font-jakarta-semibold text-body-owner',
    cr.sign,
    1,
  ],
  [
    'Top up to take requests again',
    'font-jakarta-semibold text-body-owner',
    cr.sign,
    1,
  ],
  [
    'Checking your credits…',
    'font-jakarta-semibold text-body-owner',
    cr.sign,
    1,
  ],
  [
    '999 parcel credits are ready',
    'font-jakarta-semibold text-body-owner',
    cr.sign,
    1,
  ],
  [
    'One credit per parcel you receive. They never expire.',
    'type-caption',
    cr.sign,
    2,
  ],
  [
    'Bossing #188 is waiting for payment',
    'font-jakarta-bold text-caption',
    cr.tagText,
    3,
  ],
  ['Started Sep 28, ₱480.00', 'type-metadata', cr.tagText, 1],
  ['Continue', 'type-label', 62, 1],
  ['We couldn’t check for a waiting top-up.', 'type-label', cr.notice, 2],
  ['Pull down to check again.', 'type-caption', cr.notice, 1],
  // The rack. A card's name is the server's; the seeded codes are measured.
  ['Bossing', 'font-jakarta-extrabold text-body-owner', cr.card, 1],
  ['parcel credits', 'font-jakarta-bold type-metadata', cr.card, 1],
  ['₱6.80 each', 'font-jakarta-extrabold type-metadata', cr.strip, 1],
  ['₱480', 'font-jakarta-extrabold text-section-title', cr.card, 1],
  ['80', 'font-jakarta-extrabold text-tally-count', cr.card, 1],
  ['Just right for now', 'type-metadata', cr.rackColumn, 2],
  ['For your regulars', 'type-metadata', cr.rackColumn, 2],
  ['Stock up like the boss', 'type-metadata', cr.rackColumn, 2],
  ['No credit packs on sale', 'type-label', cr.notice, 1],
  [
    'Check back later. Your current credits keep working.',
    'type-caption',
    cr.notice,
    2,
  ],
  [
    'Credit packs didn’t load',
    'font-jakarta-bold text-section-title',
    cr.estimate,
    1,
  ],
  ['Reload credit packs', 'type-label', cr.button, 1],
  [
    'Your credits didn’t load',
    'font-jakarta-bold text-section-title',
    cr.estimate,
    1,
  ],
  ['Reload credits', 'type-label', cr.button, 1],
  ['Back to my store', 'type-label', cr.button, 1],
  ['Purchase history', 'type-label', cr.linkRow, 1],
  ['Waiting and confirmed top-ups', 'type-caption', cr.linkRow, 1],
  ['How credits work', 'type-label', cr.linkRow, 1],
  [
    'Set aside when you accept, used when the parcel arrives',
    'type-caption',
    cr.linkRow,
    2,
  ],
  // Zero and low.
  ['New requests are on hold', 'type-label', cr.notice, 1],
  [
    'Each new request needs one ready credit per parcel. The 999 set aside for accepted parcels are safe.',
    'type-caption',
    cr.notice,
    3,
  ],
  [
    'Each new request needs one ready credit per parcel.',
    'type-caption',
    cr.notice,
    2,
  ],
  ['999 set aside for accepted bookings', 'type-label', cr.ticketBody, 2],
  [
    'Balance 999 credits. Set-aside credits are used when each parcel arrives.',
    'type-caption',
    cr.ticketBody,
    3,
  ],
  ['99', 'font-jakarta-extrabold text-credit-count', cr.ticketStub, 1],
  // Three and four digits widen the stub instead of breaking the number (it broke at "120").
  ['120', 'font-jakarta-extrabold text-credit-count', cr.ticketStubWide, 1],
  ['999', 'font-jakarta-extrabold text-credit-count', cr.ticketStubWide, 1],
  ['1000', 'font-jakarta-extrabold text-credit-count', cr.ticketStubWide, 1],
  ['ready', 'font-jakarta-bold type-metadata', cr.ticketStub, 1],
  ['You can still serve accepted bookings', 'type-label', cr.notice, 2],
  [
    'Each parcel in a new request needs one ready credit. Top up before you run out.',
    'type-caption',
    cr.notice,
    3,
  ],
  ['Browse credit packages', 'type-label', cr.button, 1],
  ['View accepted parcels', 'type-label', cr.button, 1],
  // A pack's page.
  ['Bossing', 'font-jakarta-extrabold text-section-title', cr.bigCard, 1],
  ['parcel credits', 'font-jakarta-bold type-caption', cr.bigCard, 1],
  ['₱6.80 each', 'font-jakarta-extrabold type-caption', cr.bigStrip, 1],
  ['₱1,480', 'font-jakarta-extrabold text-display', cr.bigCard, 1],
  ['115', 'font-jakarta-extrabold text-credit-count', cr.bigCard, 1],
  ['Stock up like the boss', 'font-jakarta-bold type-body-owner', cr.column, 1],
  ['ready now', 'font-jakarta-bold type-metadata', cr.mathCell, 1],
  ['from Bossing', 'font-jakarta-bold type-metadata', cr.mathCell, 1],
  ['once paid', 'font-jakarta-bold type-metadata', cr.mathCell, 1],
  ['115', 'font-jakarta-extrabold text-tally-count', cr.mathCell, 1],
  [
    'About ₱2,160 left after the ₱480 card, at your average. The first 15 parcels pay it back.',
    'type-body-owner',
    cr.estimate,
    3,
  ],
  [
    'About ₱1,520 to ₱3,520 left after the ₱480 card, at your current rates. The first 20 parcels pay it back.',
    'type-body-owner',
    cr.estimate,
    3,
  ],
  [
    'At your current rates, this card’s fees don’t cover its ₱1,480 price yet.',
    'type-body-owner',
    cr.estimate,
    3,
  ],
  ['See the estimate', 'font-jakarta-bold text-caption', cr.estimateLink, 1],
  ['Hide the estimate', 'font-jakarta-bold text-caption', cr.estimateLink, 1],
  [
    '80 credits means 80 parcels. Here is what their fees add up to, less the ₱480 card.',
    'type-caption',
    cr.estimate,
    2,
  ],
  ['₱3,520', 'font-jakarta-extrabold text-section-title', cr.estimateColumn, 1],
  [
    '−₱1,480',
    'font-jakarta-extrabold text-section-title',
    cr.estimateColumn,
    1,
  ],
  ['All small', 'font-jakarta-bold text-caption', cr.estimateColumn, 1],
  ['Your average', 'font-jakarta-bold text-caption', cr.estimateColumn, 2],
  ['All medium', 'font-jakarta-bold text-caption', cr.estimateColumn, 1],
  ['80 × ₱25', 'type-metadata', cr.estimateColumn, 1],
  ['− ₱1,480', 'type-metadata', cr.estimateColumn, 1],
  [
    'First 20 parcels pay back ₱480',
    'font-jakarta-bold text-caption',
    cr.estimate,
    1,
  ],
  ['Next 60 are yours', 'font-jakarta-bold text-caption', cr.estimate, 1],
  [
    'Estimates from this card’s ₱1,480 price, your current fees (₱25 small, ₱50 medium) and your average this week of ₱33 per parcel. What you earn depends on the parcels you receive. COD conversion fees would be extra.',
    'type-metadata',
    cr.estimate,
    5,
  ],
  ['Credits on this card', 'type-body-owner', cr.facts, 1],
  [
    'your next 80 parcels',
    'font-jakarta-bold text-body-owner',
    cr.factValue,
    1,
  ],
  ['₱480, ₱6 per credit', 'font-jakarta-bold text-body-owner', cr.factValue, 1],
  [
    'No automatic renewal',
    'font-jakarta-bold text-body-owner',
    cr.factValue,
    1,
  ],
  ['Pay ₱1,480.00', 'type-label', cr.button, 1],
  ['Buying credits is paused', 'type-label', cr.button, 1],
  [
    'Credit checkout isn’t available right now. Your ready credits still work.',
    'type-caption',
    cr.column,
    2,
  ],
  [
    'GCash or Maya. Credits are added as soon as payment goes through.',
    'type-caption',
    cr.column,
    2,
  ],
  ['Finish or cancel Bossing #188 first.', 'type-caption', cr.column, 1],
  ['You’ll finish on PayMongo’s secure page.', 'type-caption', cr.secure, 1],
  ['We couldn’t confirm your top-up started', 'type-label', cr.notice, 2],
  [
    'Check your top-ups first. Pay sends this same top-up again, so it can’t open twice.',
    'type-caption',
    cr.notice,
    3,
  ],
  ['Check my top-ups', 'type-label', cr.compactButton, 1],
  [
    'Too many tries just now. Wait a minute, then pay again.',
    'type-label',
    cr.notice,
    2,
  ],
  [
    'This card isn’t on sale now',
    'font-jakarta-bold text-section-title',
    cr.estimate,
    1,
  ],
  ['Pick another card from the rack.', 'type-body-owner', cr.estimate, 1],
  [
    'This card didn’t load',
    'font-jakarta-bold text-section-title',
    cr.estimate,
    1,
  ],
  ['Pick a card', 'type-label', cr.button, 1],
  ['Your credit counts didn’t load', 'type-label', cr.notice, 1],
  ['Pay opens once they do.', 'type-caption', cr.notice, 1],
  // A top-up's page.
  [
    'Confirming your payment',
    'font-jakarta-extrabold text-screen-title',
    cr.column,
    1,
  ],
  [
    'Payment not finished',
    'font-jakarta-extrabold text-screen-title',
    cr.column,
    1,
  ],
  [
    'Your credits are here',
    'font-jakarta-extrabold text-screen-title',
    cr.column,
    1,
  ],
  [
    'Checkout didn’t start',
    'font-jakarta-extrabold text-screen-title',
    cr.column,
    1,
  ],
  ['Purchase #188, Bossing', 'type-body-owner', cr.column, 1],
  ['Bossing', 'font-jakarta-extrabold text-body-owner', cr.midCard, 1],
  ['₱480', 'font-jakarta-extrabold text-section-title', cr.midCard, 1],
  ['STILL CHECKING', 'font-jakarta-extrabold type-tag-word', cr.stamp, 1],
  ['NOT PAID YET', 'font-jakarta-extrabold type-tag-word', cr.stamp, 1],
  ['NOT STARTED', 'font-jakarta-extrabold type-tag-word', cr.stamp, 1],
  ['ON RECORD', 'font-jakarta-extrabold type-tag-word', cr.stamp, 1],
  [
    'Checking your payment…',
    'font-jakarta-bold text-body-owner',
    cr.checking,
    1,
  ],
  ['We’re still checking', 'type-label', cr.notice, 1],
  [
    'We haven’t heard from the payment provider about this payment yet. If you paid, your credits appear here. Don’t pay again.',
    'type-caption',
    cr.notice,
    4,
  ],
  ['You’re offline', 'type-label', cr.notice, 1],
  [
    'We’ll check this payment when your connection is back. Nothing has failed.',
    'type-caption',
    cr.notice,
    3,
  ],
  ['This top-up closed', 'type-label', cr.notice, 1],
  [
    'No payment was received, so no credits were added. Pick a card to start a new top-up.',
    'type-caption',
    cr.notice,
    3,
  ],
  ['No credits were added', 'type-label', cr.notice, 1],
  [
    'We haven’t received a payment for this top-up yet. Pick up where you left off, or cancel it.',
    'type-caption',
    cr.notice,
    3,
  ],
  [
    'You weren’t charged. The payment page couldn’t be opened, so nothing was paid.',
    'type-caption',
    cr.notice,
    3,
  ],
  ['A payment is still going through', 'type-label', cr.notice, 2],
  ['Check again in a moment.', 'type-caption', cr.notice, 1],
  ['This top-up is on record', 'type-label', cr.notice, 1],
  ['See its status in your purchase history.', 'type-caption', cr.notice, 2],
  [
    'We couldn’t confirm the cancel. This top-up is being checked again.',
    'type-label',
    cr.column,
    2,
  ],
  [
    'We couldn’t check this top-up',
    'font-jakarta-bold text-section-title',
    cr.estimate,
    1,
  ],
  ['The last check didn’t go through.', 'type-label', cr.column, 1],
  ['Amount to pay', 'type-body-owner', cr.facts, 1],
  [
    '999 credits, unchanged',
    'font-jakarta-bold text-body-owner',
    cr.factValue,
    1,
  ],
  ['Will be added', 'type-body-owner', cr.facts, 1],
  [
    'Checkout could not be started.',
    'font-jakarta-bold text-body-owner',
    cr.factValue,
    2,
  ],
  ['Ready credits', 'type-body-owner', cr.facts, 1],
  ['Check again', 'type-label', cr.button, 1],
  ['Check payment', 'type-label', cr.button, 1],
  ['Continue paying', 'type-label', cr.button, 1],
  ['Cancel this top-up', 'type-label', cr.button, 1],
  ['Try again', 'type-label', cr.button, 1],
  ['View purchase history', 'type-label', cr.button, 1],
  ['Top-up slip', 'type-card-title', cr.slipHead, 1],
  ['Purchase #188', 'type-metadata', cr.slipHead, 1],
  ['Bossing, 80 parcel credits', 'type-body-owner', cr.slipLabel, 1],
  ['Paid by GCash', 'type-body-owner', cr.slipLabel, 1],
  ['Total paid', 'font-jakarta-bold type-body-owner', cr.slipLabel, 1],
  ['₱1,480.00', 'font-jakarta-extrabold text-section-title', cr.slipLabel, 1],
  ['Ready for new parcels', 'type-label', cr.ticketBody, 1],
  [
    '999 more are set aside for accepted bookings. Balance 999.',
    'type-caption',
    cr.ticketBody,
    3,
  ],
  [
    'A top-up doesn’t open or pause your store. Check it on My store.',
    'type-caption',
    cr.column,
    2,
  ],
  // Credit purchases and How credits work.
  [
    'Credit purchases',
    'font-jakarta-extrabold text-screen-title',
    cr.column,
    1,
  ],
  ['Your store’s top-ups and credit changes.', 'type-body-owner', cr.column, 1],
  ['Top-ups', 'font-jakarta-bold text-section-title', cr.column, 1],
  ['Credit activity', 'font-jakarta-bold text-section-title', cr.column, 1],
  ['Bossing, 80 credits', 'type-label', cr.historyTitle, 2],
  ['Purchase #188. Paid Sep 15 by GCash', 'type-caption', cr.historyLine, 2],
  [
    'Purchase #188. Checkout could not be started.',
    'type-caption',
    cr.historyLine,
    2,
  ],
  [
    'WAITING FOR PAYMENT',
    'font-jakarta-extrabold type-metadata',
    cr.historyStamp,
    1,
  ],
  ['NOT CONFIRMED', 'font-jakarta-extrabold type-metadata', cr.historyStamp, 1],
  [
    'STATUS UNKNOWN',
    'font-jakarta-extrabold type-metadata',
    cr.historyStamp,
    1,
  ],
  ['Parcel received', 'type-label', cr.ledgerRow, 1],
  ['Welcome credits', 'type-label', cr.ledgerRow, 1],
  ['Credits bought', 'type-label', cr.ledgerRow, 1],
  ['#10477, Sep 20', 'type-caption', cr.ledgerRow, 1],
  [
    'No top-ups yet. Cards you buy show here.',
    'type-body-owner',
    sf.emptyRow,
    2,
  ],
  [
    'Top-ups didn’t load',
    'font-jakarta-bold text-section-title',
    cr.estimate,
    1,
  ],
  ['Reload top-ups', 'type-label', cr.button, 1],
  [
    'Credit activity didn’t load',
    'font-jakarta-bold text-section-title',
    cr.estimate,
    1,
  ],
  ['Reload activity', 'type-label', cr.button, 1],
  ['More top-ups', 'type-label', cr.button, 1],
  ['More activity', 'type-label', cr.button, 1],
  [
    'A credit follows each parcel',
    'font-jakarta-extrabold text-screen-title',
    cr.column,
    2,
  ],
  [
    'Small or medium, each parcel uses one credit.',
    'type-body-owner',
    cr.column,
    2,
  ],
  ['Cancelled before it arrives', 'type-label', cr.pathText, 1],
  ['One credit per parcel is set aside.', 'type-caption', cr.pathText, 1],
  [
    'Example booking, 3 parcels',
    'font-jakarta-bold text-section-title',
    cr.column,
    1,
  ],
  ['Parcel 2, on the way', 'type-body-owner', cr.facts, 1],
  ['1 credit set aside', 'font-jakarta-bold text-body-owner', cr.factValue, 1],
  ['No expiry, no monthly reset', 'type-label', cr.notice, 1],
  [
    'Unused credits stay ready for future parcels.',
    'type-caption',
    cr.notice,
    2,
  ],
  // My store's credit ticket: its body less the 16pt clock and gap-1.
  [
    'Suki pack #22 is waiting for payment',
    'font-jakarta-semibold text-caption',
    sf.ticketBody - 20,
    2,
  ],
  ['Top-ups and credits used', 'type-caption', cr.linkRow, 1],
];

describe('the parcel-credit pages hold their strings at 360pt', () => {
  it.each(creditsText)(
    '%s (%s) in %ipt, %i line(s)',
    (text, classes, fits, most) => {
      const [size, weight] = resolve(classes);
      expect({
        text,
        word: Math.round(longestWord(text, size, weight)) <= fits,
        lines: linesIn(text, size, weight, fits) <= most,
      }).toEqual({ text, word: true, lines: true });
    },
  );
});

// The test phone: 393pt at Large text (1.15), so every column grows 33pt while the text grows 15%.
// A rack column is a third of the screen, so it grows 11pt, not 33.
describe('the parcel-credit pages hold their strings at 393pt and Large text', () => {
  it.each(creditsText)(
    '%s (%s) in %ipt + growth, %i line(s)',
    (text, classes, fits, most) => {
      const [size, weight] = resolve(classes);
      const large = size * 1.15;
      const grow = fits <= cr.rackColumn ? 11 : 33;
      expect({
        text,
        word: Math.round(longestWord(text, large, weight)) <= fits + grow,
        lines: linesIn(text, large, weight, fits + grow) <= most,
      }).toEqual({ text, word: true, lines: true });
    },
  );
});

// Deferred COD repaid at the counter (2026-10-21): the owner's collect step on the pickup scan,
// its Parcels and booking-page lines, and the shopper's cash card, claim notice and status lines.
// Budgets reuse the blocks above. Amounts are drawn at their widest plausible value, ₱12,345.00,
// and a shopper name at a typical "Ana R.".
const counter = {
  offline: 260, // OfflineNotice's words: 328 less its p-4, the 24pt icon and gap-3
  stubValue: 208, // a receipt-stub row's value: card less "Repayment" (78) and gap-2
  hungRow: 185, // an AmountRow label in a HungCard: hung less gap-3 and "₱12,345.00" (95)
  stampTime: 200, // the time beside the small "Paid back" stamp: note less the stamp (~84) and gap-3
  nowLine: 246, // the bookings list's NowLine: listCard less its p-3, the 16pt icon and gap-2
};
const counterText: [string, string, number, number][] = [
  // Owner: the collect step (scan/claim-screen.tsx)
  [
    'Collect before release',
    'font-jakarta-bold text-section-title',
    flow.bar,
    1,
  ],
  ['Confirm cash received', 'type-label', flow.button, 1],
  ['Recording cash…', 'type-label', flow.button, 1],
  ['Reconnect to record the cash.', 'type-caption', pc.page, 1],
  ['Tick the box after counting the cash.', 'type-caption', pc.page, 1],
  [
    'Reconnect before you record the cash. Keep the parcel at your store.',
    'type-caption',
    counter.offline,
    2,
  ],
  [
    'The cash wasn’t recorded',
    'font-jakarta-bold text-body-owner',
    flow.banner,
    1,
  ],
  [
    'AbotSari has no record of the cash. Nothing changed, so you can confirm it again.',
    'type-caption',
    pc.notice,
    3,
  ],
  ['Collect ₱12,345.00 in cash', 'type-auth-title', scan.head, 2],
  [
    'Ana R.’s pickup QR is valid. Your store paid this parcel’s COD, so record their cash before the handover.',
    'type-body-owner',
    scan.head,
    4,
  ],
  [
    'Ana R.’s pickup QR is valid. The parcel fee is paid at pickup, so record it before the handover.',
    'type-body-owner',
    scan.head,
    3,
  ],
  ['COD you paid the courier', 'type-body-owner', flow.rowLabel, 2],
  ['Deferred COD premium, 3%', 'type-body-owner', flow.rowLabel, 2],
  ['Cash to collect', 'font-jakarta-bold text-body-owner', flow.rowLabel, 1],
  [
    'This repayment is overdue',
    'font-jakarta-bold text-body-owner',
    flow.callout,
    1,
  ],
  [
    'It was due 28 Oct, 3:00 PM. You can still collect it now.',
    'type-caption',
    flow.callout,
    2,
  ],
  ['I received the full ₱12,345.00 in cash.', 'type-body-owner', flow.tick, 2],
  [
    'Cash recorded: ₱12,345.00. You can release the parcel now.',
    'type-caption',
    pc.notice,
    2,
  ],
  [
    'The QR is valid and the cash due at the counter is recorded.',
    'type-body-owner',
    scan.head,
    2,
  ],
  // Owner: the booking page and Parcels
  [
    'Everything due at pickup is collected',
    'font-jakarta-bold text-body-owner',
    flow.callout,
    2,
  ],
  [
    'Collect at pickup for parcel 5',
    'font-jakarta-semibold type-caption',
    pc.payFoot,
    2,
  ],
  [
    'Parcel 5’s COD repayment is overdue',
    'font-jakarta-semibold type-caption',
    pc.payFoot,
    2,
  ],
  ['Repayment', 'type-caption', pc.factLabel, 1],
  [
    'Due in cash at pickup',
    'font-jakarta-bold text-caption',
    counter.stubValue,
    1,
  ],
  [
    'Received 28 Oct, 3:00 PM',
    'font-jakarta-bold text-caption',
    counter.stubValue,
    1,
  ],
  [
    'Overdue since 28 Oct, 3:00 PM',
    'font-jakarta-bold text-caption',
    counter.stubValue,
    2,
  ],
  ['Parcel 5, COD repaid', 'font-jakarta-bold text-body-owner', pc.record, 1],
  ['₱12,345.00 in cash at pickup', 'type-caption', pc.record, 2],
  [
    'Nothing was paid before activation. When a parcel’s pickup QR is scanned, you record the cash fee and any COD repayment before handing it over.',
    'type-caption',
    pc.noteCard,
    4,
  ],
  // Shopper: the cash card on the active booking (booking-status.tsx)
  [
    'Your COD repayment is overdue',
    'font-jakarta-bold type-label',
    bk.notice,
    1,
  ],
  [
    'It was due Oct 28, 2026, 3:00 PM PHT. Pay it at the counter when you claim.',
    'type-caption',
    bk.notice,
    2,
  ],
  ['Pay in cash', 'font-jakarta-bold type-label', bk.hung, 1],
  ['at the counter when you claim', 'type-caption', bk.hung, 1],
  ['COD the store paid', 'font-jakarta text-caption', counter.hungRow, 1],
  ['Parcel 5', 'font-jakarta text-caption', counter.hungRow, 1],
  ['Deferred COD premium, 3%', 'font-jakarta text-caption', counter.hungRow, 2],
  [
    'The store records your cash when they scan your pickup QR, then hands the parcel over. Pay it back by Oct 28, 2026, 3:00 PM PHT.',
    'type-caption',
    bk.notice,
    4,
  ],
  [
    'The store records your cash when they scan your pickup QR, then hands the parcel over.',
    'type-caption',
    bk.notice,
    3,
  ],
  // Shopper: each Deferred parcel's line in the charges note
  ['Repaid in cash at the counter when you claim.', 'text-caption', bk.note, 2],
  [
    'The store paid the courier. Repay it in cash when you claim, by Oct 28, 2026, 3:00 PM PHT.',
    'text-caption',
    bk.note,
    3,
  ],
  [
    'The store paid the courier. Repay it in cash when you claim.',
    'text-caption',
    bk.note,
    2,
  ],
  ['No longer owed.', 'text-caption', bk.note, 1],
  // Stamps draw uppercase; the first row measures the wider uppercase form.
  ['PAID BACK', 'font-jakarta-extrabold type-metadata', bk.smallStamp, 1],
  ['Paid back', 'font-jakarta-extrabold type-metadata', bk.smallStamp, 1],
  ['Oct 28, 2026, 3:00 PM PHT', 'text-caption', counter.stampTime, 1],
  // Shopper: the claim QR, the tracker and the bookings list
  [
    'Hand ₱12,345.00 in cash to the store',
    'font-jakarta-bold type-label',
    bk.notice,
    1,
  ],
  [
    'They record it when they scan this QR, then release parcel 5.',
    'type-caption',
    bk.notice,
    2,
  ],
  [
    'Show your claim QR, then pay back the COD in cash.',
    'type-caption',
    budget.trackerCaption,
    2,
  ],
  [
    'Bring ₱12,345.00 in cash to claim at the store.',
    'type-caption',
    counter.nowLine,
    2,
  ],
];

describe('Deferred COD at the counter holds its strings at 360pt', () => {
  it.each(counterText)(
    '%s (%s) in %ipt, %i line(s)',
    (text, classes, fits, most) => {
      const [size, weight] = resolve(classes);
      expect({
        text,
        word: Math.round(longestWord(text, size, weight)) <= fits,
        lines: linesIn(text, size, weight, fits) <= most,
      }).toEqual({ text, word: true, lines: true });
    },
  );
});

// The test phone: 393pt at Large text (1.15), so every column grows 33pt while the text grows 15%.
describe('Deferred COD at the counter holds its strings at 393pt and Large text', () => {
  it.each(counterText)(
    '%s (%s) in %ipt + 33, %i line(s)',
    (text, classes, fits, most) => {
      const [size, weight] = resolve(classes);
      const large = size * 1.15;
      expect({
        text,
        word: Math.round(longestWord(text, large, weight)) <= fits + 33,
        lines: linesIn(text, large, weight, fits + 33) <= most,
      }).toEqual({ text, word: true, lines: true });
    },
  );
});

// Earnings (2026-10-21), at 360pt: the screen column is 328 after px-4. Amounts are drawn at a
// wide but plausible week, ₱1,234.00 (a month's ₱12,345.00 where the slot allows it).
const ea = {
  sign: 328, // the awning, as on credits
  door: 150, // the door sign right of the banderitas
  tab: 72, // a period tab: (328 less p-1 and three gap-1) / 4: it centres its word
  tag: 143, // the alkansya's total tag: 178 (column beside the 120pt jar) less pl-5, pr-3 and border
  legend: 96, // a legend part: 178 less the 26pt swatch, the share chip (~40) and two gap-2
  aside: 178, // the alkansya's right column
  sticker: 77, // a sticker: (328 less px-1 and two gap-2) / 3, less px-3
  care: 77, // a care tag: (328 less two gap-3) / 3, less px-3
  section: 260, // a section heading beside "See all"
  who: 140, // a resibo line's who: 296 less the 44pt date, the amount and two gap-2
  date: 44, // a resibo line's date column
  slipFoot: 180, // "Showing 3 of 7" beside "Open the ledger"
  medal: 104, // the rating medal's caption
  ticketBody: 104, // the credits ticket body beside the medal: 212 less the 84 stub and px-3
  ticketStub: 76, // ...its stub's figure: 84 less px-1
  note: 293, // inside the taped note: 328 less px-4 and its dashed border
  method: 92, // a method column: (293 less two gap-2) / 3
  bar: 38, // a day bar's figure: (293 less six gap) / 7
  title: 328, // a sub-page title
  tower: 141, // a tower's column: (328 less p-4, border and gap-3) / 2
  panel: 228, // an example panel's words: 328 less px-4, the 56pt art and gap-3
  month: 210, // the calendar's month head between its two 48pt arrows
  field: 130, // a date field: (328 less gap-3) / 2, less px-3 and the border
  slip: 296, // a resibo's inside: 328 less its px-4
  slipLabel: 200, // a slip row's label beside its amount
};
const earningsText: [string, string, number, number][] = [
  ['This week', 'font-jakarta-extrabold text-display', ea.sign, 1],
  ['This month', 'font-jakarta-extrabold text-display', ea.sign, 1],
  ['Your dates', 'font-jakarta-extrabold text-display', ea.sign, 1],
  [
    '28 Sep - 3 Oct, Philippine time',
    'font-jakarta-semibold text-body-owner',
    ea.sign,
    1,
  ],
  [
    '30 Dec 2025 - 2 Jan 2026, Philippine time',
    'font-jakarta-semibold text-body-owner',
    ea.sign,
    2,
  ],
  ['Earned fees from completed parcels', 'type-caption', ea.sign, 1],
  ['+₱1,234', 'type-tag-word', ea.door, 1],
  ['₱0 yet', 'type-tag-word', ea.door, 1],
  ['vs last month', 'type-metadata', ea.door, 1],
  ['vs 28 Sep - 3 Oct', 'type-metadata', ea.door, 1],
  ['in these dates', 'type-metadata', ea.door, 1],
  ['Custom', 'font-jakarta-bold type-label', ea.tab, 1],
  ['Month', 'font-jakarta-bold type-label', ea.tab, 1],
  ['In your alkansya', 'font-jakarta-bold type-metadata', ea.tag, 1],
  ['₱12,345.00', 'font-jakarta-extrabold text-auth-title', ea.tag, 1],
  ['₱12,345.00', 'font-jakarta-extrabold type-tag-word', ea.legend, 1],
  ['COD conversion', 'type-metadata', ea.legend, 2],
  ['Service fees', 'type-metadata', ea.legend, 1],
  ['28 Sep - 3 Oct', 'type-metadata', ea.legend, 1],
  ['Last month', 'type-metadata', ea.legend, 1],
  [
    'No coins yet in these dates. A booking’s fees drop in when it is completed.',
    'type-caption',
    ea.aside,
    5,
  ],
  ['Choose another period', 'type-label', 260, 1],
  ['999', 'font-jakarta-extrabold text-money-tabular', ea.sticker, 1],
  ['₱333', 'font-jakarta-extrabold text-money-tabular', ea.sticker, 1],
  ['bookings', 'font-jakarta-semibold type-metadata', ea.sticker, 1],
  ['parcels handed over', 'font-jakarta-semibold type-metadata', ea.sticker, 2],
  ['per parcel, average', 'font-jakarta-semibold type-metadata', ea.sticker, 2],
  [
    'Still in your care',
    'font-jakarta-extrabold type-card-title',
    ea.section,
    1,
  ],
  ['Latest completed', 'font-jakarta-extrabold type-card-title', ea.section, 1],
  ['See all', 'font-jakarta-bold type-label', 80, 1],
  ['999', 'font-jakarta-extrabold text-money-tabular', ea.care, 1],
  ['parcels held', 'type-metadata', ea.care, 1],
  ['on the way', 'type-metadata', ea.care, 1],
  ['payments to confirm', 'type-metadata', ea.care, 2],
  [
    'Their fees drop in when each booking is completed.',
    'type-caption',
    328,
    2,
  ],
  ['Earnings slip', 'font-jakarta-extrabold type-tag-word', 240, 1],
  ['20 Sep', 'font-jakarta-bold type-metadata', ea.date, 1],
  ['Marco D. #1028', 'font-jakarta-semibold type-caption', ea.who, 1],
  ['Pre-Scheduled', 'font-jakarta-bold type-metadata', ea.who, 1],
  ['1 medium, 2 small', 'type-metadata', ea.who, 1],
  ['₱1,234.00', 'font-jakarta-extrabold type-tag-word', 90, 1],
  ['Not counted yet', 'type-metadata', 100, 1],
  ['Showing 15 of 120', 'type-caption', ea.slipFoot, 1],
  ['Open the ledger', 'font-jakarta-bold type-label', 120, 1],
  ['from 123 reviews', 'type-metadata', ea.medal, 2],
  ['No reviews yet', 'type-metadata', ea.medal, 2],
  ['See reviews', 'type-metadata', ea.medal, 1],
  [
    'Your credit counts didn’t load.',
    'font-jakarta-semibold type-caption',
    188,
    2,
  ],
  ['Loading your credits…', 'font-jakarta-semibold type-caption', 188, 2],
  ['More bookings didn’t load.', 'type-label', 260, 1],
  ['Tap Load more to try again.', 'type-caption', 260, 1],
  ['4.8', 'font-jakarta-extrabold text-money-tabular', 76, 1],
  ['999', 'font-jakarta-extrabold type-tally-count', ea.ticketStub, 1],
  ['credits ready', 'font-jakarta-bold type-metadata', ea.ticketStub, 2],
  [
    'Next 999 parcels covered',
    'font-jakarta-semibold type-caption',
    ea.ticketBody,
    3,
  ],
  ['999 set aside for accepted bookings', 'type-metadata', ea.ticketBody, 4],
  ['Top up', 'font-jakarta-bold type-label', 80, 1],
  ['Coins per day', 'font-jakarta-extrabold type-card-title', ea.note, 1],
  ['By how shoppers paid', 'font-jakarta-bold type-caption', ea.note, 1],
  ['Deferred COD premiums', 'font-jakarta-bold type-caption', ea.note, 1],
  [
    'Paid on 12 bookings in this period (₱1,234.00). Not counted in earnings yet.',
    'type-caption',
    ea.note,
    3,
  ],
  ['Pick 31 days or fewer to see coins per day.', 'type-caption', ea.note, 2],
  ['One day: it’s all in the alkansya above.', 'type-caption', ea.note, 2],
  ['₱1,234', 'type-metadata', ea.bar + 12, 1],
  ['₱12,345.00', 'font-jakarta-extrabold type-tag-word', ea.method, 1],
  ['GCash', 'type-metadata', ea.method, 1],
  [
    'Completed, paid bookings only. The COD amount goes to the courier and is never earnings.',
    'type-metadata',
    328,
    3,
  ],
  ['Earnings ledger', 'font-jakarta-extrabold type-screen-title', ea.title, 1],
  [
    'Where your coins came from',
    'font-jakarta-extrabold type-screen-title',
    ea.title,
    2,
  ],
  [
    'What your store keeps',
    'font-jakarta-extrabold type-screen-title',
    ea.title,
    1,
  ],
  [
    'How shoppers paid',
    'font-jakarta-extrabold type-screen-title',
    ea.title,
    1,
  ],
  [
    'Choose your dates',
    'font-jakarta-extrabold type-screen-title',
    ea.title,
    1,
  ],
  ['Earnings record', 'font-jakarta-extrabold type-screen-title', ea.title, 1],
  ['28 Sep - 3 Oct, newest first', 'type-caption', ea.title, 1],
  ['28 Sep - 3 Oct, 120 completed bookings', 'type-caption', ea.title, 1],
  [
    '28 Sep - 3 Oct. Another view of the same ₱12,345.00',
    'type-caption',
    ea.title,
    2,
  ],
  ['These figures may be out of date.', 'type-caption', 260, 1],
  ['Your earnings didn’t load', 'type-label', 260, 1],
  ['Reload earnings', 'type-label', 260, 1],
  ['No completed bookings in these dates.', 'type-caption', ea.slip, 1],
  ['Earned fees', 'font-jakarta-bold type-caption', 150, 1],
  [
    'Listed by the day each booking completed. COD amounts are not included.',
    'type-metadata',
    ea.slip,
    2,
  ],
  ['View fee breakdown', 'type-label', 260, 1],
  ['View ledger', 'type-label', 260, 1],
  ['How shoppers paid', 'type-label', 260, 1],
  ['What your store keeps', 'type-label', 260, 1],
  ['Load more', 'type-label', 200, 1],
  ['₱12,345.00', 'font-jakarta-extrabold type-section-title', ea.tower, 1],
  ['COD conversion', 'type-caption', ea.tower, 1],
  [
    'Your parcel fees, plus the conversion fee you keep on digital COD once the courier is paid.',
    'type-caption',
    ea.slip,
    3,
  ],
  ['Deferred COD premiums are separate', 'type-label', 294, 1],
  [
    '₱1,234.00 in premiums on 12 booking(s). The earnings total doesn’t count premiums yet.',
    'type-caption',
    294,
    3,
  ],
  ['All three add up to the same ₱12,345.00', 'type-caption', ea.note, 2],
  ['Example: 3 small parcels, ₱650 COD online', 'type-caption', ea.title, 1],
  ['- ₱650.00', 'font-jakarta-extrabold text-money-tabular', ea.panel, 1],
  [
    'The shopper pays you: parcel fees plus the COD for the courier.',
    'type-caption',
    ea.panel,
    3,
  ],
  [
    'The COD amount goes back to the courier. It passes through your hands, it isn’t yours.',
    'type-caption',
    ea.panel,
    4,
  ],
  [
    'Drops into your alkansya: ₱150 parcel fees and ₱130 conversion.',
    'type-caption',
    ea.panel,
    3,
  ],
  ['Back to ledger', 'type-label', 260, 1],
  ['Setyembre', 'font-jakarta-extrabold type-auth-title', ea.month, 1],
  ['September 2026', 'font-jakarta-semibold type-caption', ea.month, 1],
  ['Dates include both ends, Philippine time.', 'type-caption', ea.title, 1],
  ['From', 'font-jakarta-bold type-caption', ea.field, 1],
  ['Pick a date', 'type-body-owner', ea.field, 1],
  ['28 Sep', 'type-body-owner', ea.field, 1],
  ['“To” is before “From”. Pick a later end date.', 'type-caption', 328, 2],
  ['Pick 366 days or fewer.', 'type-caption', 328, 1],
  ['Apply date range', 'type-label', 260, 1],
  ['30', 'font-jakarta-bold type-caption', 40, 1],
  ['Marco D. #1028', 'font-jakarta-extrabold type-tag-word', 240, 1],
  ['12 parcels, Deferred COD', 'type-metadata', 180, 1],
  ['Into your alkansya', 'font-jakarta-bold type-caption', ea.slip, 1],
  ['₱12,345.00', 'font-jakarta-extrabold text-display', ea.slip, 1],
  ['12 medium parcels × ₱50', 'type-body-owner', ea.slipLabel, 1],
  ['Conversion: ₱12,345 × 2.5%', 'type-body-owner', ea.slipLabel, 2],
  [
    'Passed through, not income',
    'font-jakarta-extrabold type-caption',
    ea.slip,
    1,
  ],
  ['COD amount to courier', 'type-body-owner', ea.slipLabel, 2],
  [
    'Total the shopper paid',
    'font-jakarta-bold type-body-owner',
    ea.slipLabel,
    2,
  ],
  [
    '₱1,234.00 Deferred COD premium',
    'font-jakarta-extrabold type-section-title',
    ea.note,
    2,
  ],
  [
    'The shopper paid it, but the earnings total doesn’t count premiums yet.',
    'type-caption',
    ea.note,
    3,
  ],
  ['Fees before your costs and credit purchases.', 'type-metadata', 328, 1],
  ['This booking isn’t counted as earnings yet.', 'type-label', 260, 2],
  [
    'Its fee counts once the booking is completed and its payment confirmed.',
    'type-caption',
    260,
    3,
  ],
];

describe('the earnings pages hold their strings at 360pt', () => {
  it.each(earningsText)(
    '%s (%s) in %ipt, %i line(s)',
    (text, classes, fits, most) => {
      const [size, weight] = resolve(classes);
      expect({
        text,
        word: Math.round(longestWord(text, size, weight)) <= fits,
        lines: linesIn(text, size, weight, fits) <= most,
      }).toEqual({ text, word: true, lines: true });
    },
  );
});

// The test phone: 393pt at Large text. A slot a third of the screen or narrower (tab, sticker,
// tag, legend, method, medal, ticket) grows 11pt; a full-column one 33pt.
describe('the earnings pages hold their strings at 393pt and Large text', () => {
  it.each(earningsText)(
    '%s (%s) in %ipt + growth, %i line(s)',
    (text, classes, fits, most) => {
      const [size, weight] = resolve(classes);
      const large = size * 1.15;
      const grow = fits <= ea.slipFoot ? 11 : 33;
      expect({
        text,
        word: Math.round(longestWord(text, large, weight)) <= fits + grow,
        lines: linesIn(text, large, weight, fits + grow) <= most,
      }).toEqual({ text, word: true, lines: true });
    },
  );
});
