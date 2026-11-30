# AbotSari Mobile Design System

## Purpose and authority

This document is the implementation contract for the Shopper and Store Owner Expo interfaces. It defines the visual language and semantic tokens that future screens and components must use. It does not define backend behavior or authorize new product states.

When sources disagree, use this precedence:

1. Laravel code, Pest tests, database migrations, and `contracts/openapi.json` define executable behavior and API state.
2. Final, canonical Brilliant frames in `main.bl` define approved visual intent.
3. This document defines implementation tokens and reusable presentation rules.
4. Frames marked legacy, superseded, redesign, previous version, or non-canonical are historical references only.

The working product reference is `knowledge/01-product/ABOTSARI_APP_SPECIFICATION.md`. The screen and state inventory is `apps/backend/ABOTSARI_UI_PAGES_AND_NOTIFICATION_SPECIFICATION.md`.

## Product character

AbotSari should feel like a warm, clear, trusted neighborhood service: familiar enough for everyday errands, structured enough for parcel custody and money, and calm under time pressure. Cream backgrounds, restrained white surfaces, dark readable type, rounded geometry, and role-aware teal or orange accents express that character.

Do:

- Put the current task, amount, status, and safe next action first.
- Prefer plain language, generous whitespace, recognizable icons, and explicit labels.
- Make proof, deadlines, and custody transitions feel serious without making the app feel institutional.
- Design Store Owner operations for quick use in a busy shop, including older users and one-handed Android use.

Do not:

- Introduce cold fintech styling, blue-gray glass surfaces, neon gradients, or trading-dashboard density.
- Add decorative art, badges, animation, or card chrome that competes with the task.
- Use weak gray-on-gray contrast, tiny metadata, icon-only critical actions, or crowded dashboards.
- imply that a wallet screenshot, push notification, QR scan, or client timer proves a server-side transition.

## Color tokens

Raw hexadecimal values belong only in the centralized theme definition. Components and screens consume the semantic token names below.

### Foundations and roles

| Token | Value | Use |
| --- | --- | --- |
| `color.background.canvas` | `#FBF6EF` | Default app and scroll background |
| `color.surface.default` | `#FFFFFF` | Cards, sheets, fields, and raised regions |
| `color.text.primary` | `#0D1F1A` | Headings, body text, values, and primary icons |
| `color.text.secondary` | `#4D5756` | Supporting text and non-critical metadata |
| `color.text.onAction` | `#FFFFFF` | Text and icons on approved dark action fills |
| `color.border.hairline` | `#E8E2D8` | Decorative separators and low-emphasis surface edges |
| `color.action.shopper` | `#00685A` | Shopper primary action, focus, and positive emphasis |
| `color.brand.owner` | `#DE562A` | Store Owner brand decoration and large/non-text accents only |
| `color.action.owner` | `#C64922` | Store Owner primary CTA with `color.text.onAction` |
| `color.accent.amber` | `#FC9C36` | Attention accents and illustrations, normally with ink text |
| `color.accent.peach` | `#FCD28A` | Warm highlight surfaces, normally with ink text |
| `color.status.danger.fill` | `#D33A3A` | Destructive CTA and high-emphasis danger fill |
| `color.status.danger.foreground` | `#B3261E` | Danger text and icons on danger tint |

`color.brand.owner` is not an on-action text CTA color: `color.text.onAction` on it is only 3.84:1. Use `color.action.owner` for Store Owner buttons requiring `color.text.onAction`.

### State surfaces

| State | Surface token and value | Foreground token and value | Required companion signal |
| --- | --- | --- | --- |
| Success / approved | `color.status.success.surface` `#E6F3F0` | `color.status.success.foreground` `#00685A` | Check icon and explicit status label |
| Warning / pending | `color.status.warning.surface` `#FFF0D6` | `color.status.warning.foreground` `#0D1F1A` | Clock or warning icon and explicit label |
| Danger / rejected | `color.status.danger.surface` `#FDEBEC` | `color.status.danger.foreground` `#B3261E` | Error icon and reason/status text |
| Selected | `color.state.selected.surface` `#DDEFEA` | `color.state.selected.foreground` `#00685A` | Selection control, check, or selected label |
| Disabled | `color.state.disabled.surface` `#EEEAE4` | `color.state.disabled.foreground` `#4D5756` | Disabled semantics and no press action |

Use pending for work awaiting a person or server event; do not style it as success. Disabled content may remain readable, but it must be visibly less prominent through surface, border, and control treatment—not low-contrast text alone.

### Approved contrast pairs

The ratios below are calculated using WCAG relative luminance.

| Foreground on background | Ratio | Approved use |
| --- | ---: | --- |
| `color.text.primary` on `color.background.canvas` | 15.90:1 | Any text or meaningful icon |
| `color.text.primary` on `color.surface.default` | 17.10:1 | Any text or meaningful icon |
| `color.text.secondary` on `color.background.canvas` | 6.94:1 | Normal supporting text |
| `color.text.secondary` on `color.surface.default` | 7.46:1 | Normal supporting text |
| `color.text.onAction` on `color.action.shopper` | 6.71:1 | Shopper CTA text and icons |
| `color.text.onAction` on `color.action.owner` | 4.80:1 | Store Owner CTA text and icons |
| `color.text.onAction` on `color.status.danger.fill` | 4.73:1 | Destructive CTA text and icons |
| `color.status.success.foreground` on success surface | 5.90:1 | Normal success text and icons |
| `color.status.warning.foreground` on warning surface | 15.22:1 | Normal warning text and icons |
| `color.status.danger.foreground` on danger surface | 5.69:1 | Normal danger text and icons |
| `color.state.selected.foreground` on selected surface | 5.63:1 | Normal selected text and icons |
| `color.state.disabled.foreground` on disabled surface | 6.23:1 | Readable disabled labels |
| `color.text.primary` on `color.accent.amber` | 8.10:1 | Text on amber callouts |
| `color.text.primary` on `color.accent.peach` | 11.99:1 | Text on peach callouts |

Normal text must meet at least 4.5:1; large text and meaningful UI graphics must meet at least 3:1 under [WCAG 2.2](https://www.w3.org/TR/WCAG22/). Recalculate contrast when opacity, overlays, images, or new colors alter a pair. `color.border.hairline` is decorative and does not meet 3:1 against the light surfaces; never rely on it as the only visible boundary of a control, focus indicator, or status. Never use color as the only status signal.

## Typography

Bundle static Plus Jakarta Sans files locally when Expo is scaffolded: Regular 400, Medium 500, SemiBold 600, and Bold 700. Register stable runtime family names such as `PlusJakartaSans_400Regular`, `PlusJakartaSans_500Medium`, `PlusJakartaSans_600SemiBold`, and `PlusJakartaSans_700Bold`. Manrope is a Brilliant/design-tool fallback, not the intended runtime font. Follow Expo's locally bundled font guidance in [Expo Fonts](https://docs.expo.dev/develop/user-interface/fonts/).

All roles use `allowFontScaling={true}`. Sizes and line heights are React Native density-independent pixels.

| Role token | Family | Weight | Size / line height | Scaling and wrapping | Intended use |
| --- | --- | ---: | ---: | --- | --- |
| `type.display` | Plus Jakarta Sans | 700 | 28 / 36 | Scale; wrap freely | Short welcome or confirmation statement |
| `type.screenTitle` | Plus Jakarta Sans | 700 | 24 / 32 | Scale; wrap; never truncate | Screen heading and primary task |
| `type.authTitle` | Plus Jakarta Sans | 700 | 22 / 30 | Scale; wrap | Authentication heading |
| `type.sectionTitle` | Plus Jakarta Sans | 600 | 18 / 24 | Scale; wrap | Card and section heading |
| `type.body.shopper` | Plus Jakarta Sans | 400 | 16 / 24 | Scale; wrap | Default Shopper instructions and content |
| `type.body.owner` | Plus Jakarta Sans | 400 | 15 / 22 | Scale; wrap | Default Store Owner operational content (the owner mocks' body size, 2026-10-03) |
| `type.labelButton` | Plus Jakarta Sans | 600 | 14 / 20 | Scale; wrap; grow control height | Buttons, field labels, tabs, and critical chips |
| `type.caption` | Plus Jakarta Sans | 500 | 14 / 20 | Scale; wrap | Helper text, secondary timestamps, and supporting labels |
| `type.metadata` | Plus Jakarta Sans | 500 | 12 / 16 | Scale; wrap; non-critical content only | Compact references and tertiary metadata |
| `type.verificationCode` | Plus Jakarta Sans | 600 | 20 / 28 | Scale; accessible input for enlarged text | Verification digits, independent of heading sizes |
| `type.moneyTabular` | Plus Jakarta Sans | 700 | 24 / 32 | Scale; wrap amount and currency together when possible | Totals and monetary values; enable tabular numerals |

Use `fontVariant: ['tabular-nums']` for money, countdowns, credit balances, and aligned numeric tables. Never shrink critical copy or disable scaling to force a layout to fit. Prefer additional height and wrapping; use truncation only for genuinely secondary content with a way to reveal the complete value. Test every screen through 200% font scaling and verify reading order using the [React Native Text API](https://reactnative.dev/docs/text).

English is the initial language, but copy containers must accommodate expansion. Do not concatenate translated fragments or bake nouns, amounts, or statuses into layout assumptions.

## Spacing, shape, and depth

### Spacing

| Token | Value | Typical use |
| --- | ---: | --- |
| `space.0` | 0 | Intentional reset |
| `space.1` | 4 | Icon optical adjustment only |
| `space.2` | 8 | Tight internal gap |
| `space.3` | 12 | Compact row gap |
| `space.4` | 16 | Default component padding and small-phone gutter |
| `space.5` | 20 | Standard phone gutter |
| `space.6` | 24 | Card padding and section gap |
| `space.8` | 32 | Major section separation |
| `space.10` | 40 | Empty-state separation |
| `space.12` | 48 | Large vertical interval |
| `space.16` | 64 | Reserved hero spacing |

Use only these values. Nested padding follows hierarchy: the outer container radius and padding must be greater than or equal to its children.

### Radii, borders, and elevation

| Token | Value | Use |
| --- | ---: | --- |
| `radius.control` | 8 | Inputs and compact controls |
| `radius.card` | 12 | Standard cards |
| `radius.panel` | 16 | Prominent cards and QR panels |
| `radius.sheet` | 24 | Top corners of bottom sheets |
| `radius.pill` | 999 | Badges and segmented chips only |
| `border.hairline` | 1 | Decorative dividers and card edges |
| `border.focus` | 2 | Focus and selected-control outline |
| `elevation.none` | 0 | Default flat surfaces |
| `elevation.card` | 2 | Floating card above a map or canvas |
| `elevation.sheet` | 8 | Sheet, modal, or fixed navigation layer |

Favor borders and spacing over shadows. On Android, elevation must preserve readable separation without turning every card into a floating tile. Press feedback may change fill, opacity, or elevation but must not change layout bounds.

### Icons and targets

Use one library: Phosphor rounded outline icons with a consistent regular stroke. Use filled icons only for a selected navigation state when the paired label remains visible. Do not use emoji or mix icon families.

| Token | Value | Use |
| --- | ---: | --- |
| `icon.small` | 16 | Inline, non-interactive metadata |
| `icon.medium` | 20 | Rows, buttons, and badges |
| `icon.standard` | 24 | Navigation and standalone controls |
| `icon.large` | 32 | Empty and confirmation states |
| `target.minimum` | 48 | Minimum Android-first interactive width and height |
| `target.prominent` | 56 | Primary CTA and critical Store Owner action height |

Expand the hit area when the visible icon is smaller than its target. Critical Store Owner actions—accept, decline, verify payment, receive parcel, scan, confirm reimbursement, and release—always pair an icon with a visible verb label. Standalone icon controls require an accessibility label and state where applicable.

## Layout and responsive behavior

The first release is Android-first and phone-first. Components remain portable to iOS through Expo.

- The screen shell fills the window with `color.background.canvas`, respects top and bottom safe-area insets, and never applies the same inset twice.
- Scroll content must include enough bottom inset to clear fixed navigation, keyboards, snackbars, and CTA bars.
- A screen has one primary vertical scroll owner. Avoid nested vertical scrolling.
- Keep one primary task per screen, especially for Store Owner financial and custody actions.
- Use `space.4` horizontal margins at widths up to 359, `space.5` from 360–419, and `space.6` from 420 upward on compact phones.
- Use `space.4` card padding on small phones and `space.6` on standard and large compact phones when content permits.
- Small phones (320–359): stack actions, let chips wrap, avoid side-by-side form fields, and keep amounts visible without horizontal scrolling.
- Standard phones (360–419): use the default single-column composition; two columns are allowed only for short, related values.
- Large compact phones (420–599): retain a readable single-column measure, increase gutters, and use two columns only when reading order remains obvious.
- Landscape: protect safe areas, constrain long text measure, allow the content to scroll, and keep the focused input and primary recovery action above the keyboard.
- Keyboard open: do not hide the focused field, validation message, or submit action. Sheets must resize or scroll rather than sit behind the keyboard.
- Maps may extend edge to edge, but map controls, sheets, legal attribution, and tappable markers must respect safe areas and minimum targets.

Tablets are deferred. Do not invent tablet navigation or stretch phone layouts edge to edge; use a bounded phone-like content column until a tablet contract is approved.

## Reusable visual patterns

### Screen shell

Use a safe-area-aware canvas, an optional header, one scroll region, and a predictable action region. Titles wrap. A back control occupies `target.minimum`. Fixed actions never cover the final content row.

### Cards

Cards use `color.surface.default`, `radius.card`, `border.hairline`, and role-appropriate padding. Use one card to group one decision or related record. Avoid cards nested more than one level deep.

### Buttons

- Shopper primary: `color.action.shopper` with `color.text.onAction`.
- Store Owner primary: `color.action.owner` with `color.text.onAction`.
- Secondary: white surface, primary text, and a meaningful 3:1 boundary or role-colored outline.
- Destructive: danger fill with `color.text.onAction`; require confirmation when the result is irreversible or financial.
- Destructive, low emphasis: `color.status.danger.foreground` outline and label on the plain surface, for a destructive action that sits beside a primary one it must not outweigh — a cancel offered alongside a way forward. It still requires the same confirmation as the filled treatment; the lighter styling changes the emphasis, never the consequence.
- Disabled: disabled tokens, native disabled semantics, and no press handler.
- Loading: preserve width, show an activity indicator plus an accessible busy label, and prevent duplicate submission.

Primary buttons are at least 56 high; other controls are at least 48 high. Labels wrap and may increase height.

### Fields

Every field has a persistent visible label, input, optional helper text, and reserved inline error region. Never use an input hint as the only label. Use the correct keyboard and autofill hints without preventing paste or password managers. On error, retain input, explain the correction, and move accessibility focus to the first invalid field or linked summary.

### Status badges

Badges use the approved state pair, an icon or shape cue, and a plain-language label. Backend enum values are mapped centrally; never display or invent a state from color alone. Let labels grow or wrap rather than abbreviating important states.

### Bottom navigation

Show at most five labeled destinations. Shopper uses Home, Bookings, Alerts, and Profile; History belongs under Bookings. Store Owner uses Dashboard, Bookings, Scan, Alerts, and Store. Selected state uses icon, label weight, and selected surface or role color. The bar clears the bottom safe area and each destination has a 48-by-48 minimum target.

The shopper bar (2026-09-28) is drawn **once**, by the private layout, above the page stack (`ShopperTabBar` in `src/features/discovery/shopper-tab-bar.tsx`). A page never draws its own copy and never puts it in `AppScreen`'s `footer`: a per-page bar slid in with its page, carried the footer's top border, and — because Android's `fade` cross-dissolves both screens — would visibly lighten mid-switch. Home, Bookings, and Profile use the `fade` stack transition (`none` under reduced motion), so switching pages cross-fades underneath a bar that does not move. The selected destination sits on a `map.color.mint` pill with a `map.color.teal` filled icon and SemiBold label (5.9:1); the pill slides between destinations over `motion.state`, and jumps under reduced motion. The page being shown is never drawn disabled. The bar fades out on every other route (booking details, the booking form) and while Home's store sheet or search owns the bottom of the screen. Pages pad for it with `useShopperNavFrame()`. Pressing a destination keeps the stack at Home plus one page: Home dismisses back to the map, leaving Home pushes, and Bookings ↔ Profile replace one another.

### Sheets and confirmations

Sheets use `radius.sheet`, a clear title, consequence text, and explicit actions. Destructive, financial, parcel-receipt, and parcel-release confirmations state the affected record, amount or custody consequence, and what happens next. Cancel remains visually separate from confirm. Swipe-to-dismiss must not be the only dismissal mechanism.

Every sheet rises from `BottomSheet` (`src/components/ui/bottom-sheet.tsx`): scrim and panel fade in together, and the scrim and Android Back both close it. The panel does not slide (2026-10-12): inside a Reanimated slide-in, Android cancelled every press on the sheet's buttons, so a sheet's actions never sit inside an `entering` transform. Every decision — cancelling a request or booking, removing a parcel, changing the booking type, closing an unresolved request — goes through `decide()` and the one `DecisionSheet` host mounted in `AppProviders`, never through the platform `Alert` (2026-09-28). A decision states its title, the affected record ("Booking #21 · Aling Nena Store", "Parcel 2 of 3"), and the consequence, then stacks a full-width confirm above an outlined "Keep …" choice. `tone: 'danger'` (the default) fills the confirm with `color.status.danger.fill` (AppButton `variant="destructive"`); a choice that is easy to undo uses `tone: 'neutral'`. Closing the sheet any other way is the keep choice. Single-button information notices are not decisions and are out of scope for it.

### Booking progress tracker

While the service fee is due (`payment_required`: Payment required, Upload receipt, Waiting for the store, Pay at the store) the status screen pins a progress tracker above the scroll region (`BookingTracker`, `src/features/booking/booking-tracker.tsx`; `BookingPage pinned`), so where a booking stands is never scrolled out of view. Nothing is pinned before payment (the request-sent confirmation, a pending request) or after it: an active or completed booking shows the vertical dated rail inside its hero card instead (see Booking timeline), and an ended one explains itself in its ended card (2026-09-28). Its stages are Booked → Accepted → Paid → Ready → Done; Paid is left out for an On-Demand booking whose fee is settled in cash at the claim. The **status** decides the current stage; a stage's time is only ever the server's own timestamp; an ended booking keeps the stages its timestamps prove and then shows its ending (Declined, Cancelled, Expired) as a danger node. Collapsed, it is one row of 32pt nodes joined by rules plus a sentence about the current stage; "All steps" opens every stage with its time or what it involves. Stage labels sit under the nodes only while five fit their 60pt columns (360pt and normal text); below that the sentence carries the stage alone. The tracker does not animate on its own — the waiting-state exception does not cover it.

### QR panels

QR panels use a quiet white surface with enough clear space and no decoration over the code. Show the server-provided expiry, purpose, booking/parcel/store reference, and a text status. The client may display a countdown but never generates validity or assumes success. Expired, used, blocked, offline, and unknown-result states provide an authoritative refresh or safe return.

The booking QR uses a ticket treatment: an `action.shopper` header band naming the assigned store and the booking type, a decorative notch divider, then the code itself on plain `surface.default`. Chrome stays outside the code's clear space, and the surrounding card carries `elevation.card` only.

The validity chip beside the code is derived from the server's `expires_at` and nothing else. It always carries text as well as tone, so state is never colour alone: `status.success` while more than an hour remains, `status.warning` within the last hour, `status.danger` once the server's expiry has passed. When it reads expired, the code is withheld rather than shown alongside a warning, and the screen offers both a refresh and a safe return. A missing credential is described as unavailable **or** consumed, never as consumed; the client does not know which. Offline keeps the last server-issued code visible but visibly de-emphasised, states that it is not being refreshed, and never retries on its own.

### Confirmation states

Confirmations state what the server accepted, when it occurred, the stable reference, and the next action. Do not show success from optimistic UI alone for payments, receipts, booking activation, parcel receipt, QR verification, reimbursement, or release.

### Role-aware accents

Shopper task emphasis uses teal. Store Owner task emphasis uses accessible dark orange; brand orange is decorative. Status meaning is role-independent: success, warning, and danger tokens never change by actor. Shared screens may remain neutral until the role is known.

## State and feedback contract

Every data-backed screen or component must account for:

- Initial loading or skeleton with stable geometry and an accessible busy announcement.
- Empty state that explains why it is empty and offers a relevant next action.
- Inline validation or recoverable component error that preserves user input.
- Full-page error with retry and a safe navigation option.
- Offline cached state labeled with freshness and actions that remain safe offline.
- Retry state that explains whether the previous request was rejected or is still unknown.
- Unknown result for timed-out or interrupted mutations, with duplicate submission blocked and an authoritative-status refresh.
- Success or terminal state grounded in the server response.

Skeletons should resemble the final layout, avoid shimmer when reduced motion is enabled, and never masquerade as real data. Use a small inline progress indicator for local actions and a full-screen loading state only when the whole destination is unavailable.

## Motion

Motion explains hierarchy and result; it is never decoration competing with a task.

| Token | Duration | Use |
| --- | ---: | --- |
| `motion.feedback` | 100 ms | Press, selection, and focus feedback |
| `motion.state` | 180 ms | Badge, inline error, and local state transition |
| `motion.enter` | 220 ms | Screen content entrance |
| `motion.sheet` | 280 ms | Sheet and modal movement |
| `motion.navigation` | 320 ms | Route transition, and the delay before deferred motion mounts |

Use platform-appropriate ease-out for entrances and ease-in for exits. Avoid perpetual motion outside the narrow waiting-state exception below, celebratory effects around serious financial or custody events, and layout-shifting press transforms. With reduced motion enabled, remove non-essential translation, parallax, shimmer, and celebration; use immediate changes or short opacity fades while keeping feedback understandable.

### Confirmation motion

One-shot confirmation motion is permitted on booking submission only, where it acknowledges a request the server has already accepted and returned. It must:

- play once and never loop, and unmount its view when the composition finishes;
- mount only after `motion.navigation` has elapsed, so it never competes with the route transition;
- be replaced entirely by a static mark under reduced motion, and by the same static mark whenever the native animation module is unavailable or fails;
- stay out of the accessibility tree; the result is announced by the heading, never by the animation.

It remains forbidden on payment, custody-transfer, parcel-receipt, claim, QR-verification, and settlement outcomes. Celebration must never stand in for a server result: the screen has to read correctly with the animation removed. A booking that is still waiting on a person is not a confirmation of that kind; see waiting-state motion below.

### Waiting-state motion

A state that is genuinely still in progress may carry a looping indicator, because the loop *is* the information: it stops when the state does. This is the only exception to "avoid perpetual motion" and it is narrow. It must:

- depict waiting and nothing else, never a check, a fill, or any other completion cue;
- unmount as soon as the server reports the state has moved, so it never outlives what it depicts;
- otherwise follow the confirmation-motion rules unchanged: mount only after `motion.navigation`, be replaced by a static icon under reduced motion and whenever the native animation module is unavailable or fails, and stay out of the accessibility tree, with the heading and the status label carrying the meaning.

It is used in three places. The first is the Pre-Scheduled booking confirmation. That booking type has no QR and nothing for the shopper to do: the request goes straight to the Store Owner, and the backend applies no automatic deadline to a pending Pre-Scheduled request, so it waits until a person answers. A success check there would claim a decision that has not been made.

The second is the **On-Demand booking confirmation** (added 2026-09-21). It takes the same waiting hero for the same reason, and it is the clearest case of the rule rather than an exception to it: an On-Demand request carries a server-set `response_deadline_at`, so the screen depicts a deadline the backend issued while a person decides. A live countdown sits beside the mark, formatted from that field and computed from nothing else. On-Demand previously took the success check and confetti, which read as an acceptance the store had not given, and it showed no deadline at all. Walk-In keeps the check because something concrete really was issued there: the booking QR. When the window runs out the countdown stops and the screen says only that it is waiting on the store's decision — a closed window is not a declined booking, and the client never moves the status itself.

The implementation lives in `src/features/booking/booking-celebration.tsx`, with all native Lottie evaluation behind its lazy boundary in `src/features/booking/booking-lottie.tsx`. Animation assets and their licensing are recorded in `assets/lottie/ATTRIBUTION.md`.

The third is the **payment deadline badge** on Payment required (added 2026-09-19). An open payment
window is a wait in the same sense: `payment_due_at` is running down, the shopper can still act, and
the state is genuinely unresolved. The clock turns only while `left > 0` and the review is not
paused — a closed window and a paused review are not waits the shopper can do anything about, so
both fall back to the static icon that names them. It carries no meaning of its own: the countdown
text beside it is the state, which is why the badge is out of the accessibility tree and the static
phosphor `Clock` underneath is a complete substitute rather than a degraded one.

This does **not** extend to payment outcomes, where confirmation motion stays forbidden. Nothing
animates on confirmed, rejected or submitted: a submitted receipt is the shopper waiting on a
person, but it is also the moment where borrowed celebration would read as a server result, so the
`EvidenceStatusPanel` states remain entirely static. The line is that motion may depict a deadline
the server set, never a decision it has not made.

`DeadlineClock` in `src/features/booking/payment-ui.tsx` reuses `CelebrationBoundary`,
`useMotionReady` and `lazyLottie` exported from `booking-celebration.tsx`. Those three are the
contract for mounting Lottie anywhere — deferred mount, reduced-motion opt-out, static fallback —
and a fourth caller must go through all three rather than re-implementing any of them.

## Accessibility requirements

- Meet WCAG 2.2 AA contrast thresholds: 4.5:1 for normal text and 3:1 for large text and meaningful graphics.
- Preserve `allowFontScaling`, meaningful reading order, and usable layouts through 200% scaling.
- Provide a 48-by-48 minimum Android target and 56-high primary or critical Store Owner actions.
- Give interactive controls roles, names, hints only when useful, and selected/checked/expanded/busy/disabled state.
- Hide decorative duplicate icons from the accessibility tree; name meaningful icon-only controls.
- Announce validation, async completion, status changes, and countdown urgency without repeatedly interrupting the user.
- Provide button alternatives to swipe, drag, camera, and scan-only interactions when the workflow permits.
- Never encode status, required fields, map availability, or financial differences by color alone.
- Support screen-reader focus restoration after sheets close and purposeful focus movement after errors or navigation.
- Keep private images and payment evidence behind authenticated API access; accessibility labels must not expose secrets.

## Theme boundary

Version 1 is light-mode only. The app may use the system appearance setting for platform chrome only; do not invent dark tokens, dark surfaces, or an unreviewed dark UI. Dark mode becomes valid only after an approved Brilliant direction and a complete contrast/state review.

## Brilliant reference set

The design-system direction was derived from the final/canonical material in the Brilliant `main.bl` project recorded by `apps/backend/ABOTSARI_UI_DESIGN_COVERAGE_AUDIT_AND_TASK_TRACKER.md`:

- `UI-P0-01 / Foundation Decisions / Resolved`
- `UI-P0-04 / Accessible Mobile Tokens / Canonical`
- UI-P0-05 canonical labeled Shopper navigation
- UI-P0-06 canonical SYS-01 session-restoration outcomes and SYS-02 welcome entry
- UI-P0-07 canonical CMP-13 empty, loading, error, offline, retry, and unknown-result state catalogue
- UI-P0-08 canonical type-aware booking wizard map
- `SH-04 / Booking Type Selection / Walk-In Selected — Canonical`
- `SH-05 / Parcel Count / Single Selected — Canonical`
- `SH-05 / Parcel Details / Bulk Review — Canonical`
- `SH-10 / Booking Review / Walk-In Single — Canonical`
- `SH-11 / Booking Submitted Confirmation / Walk-In Active — Canonical`
- `SH-14 / Owner Decision Pending / Pre-Scheduled — Canonical`

Only the final/canonical frames above are authoritative visual references. Explicit variants may clarify a state but do not replace their canonical source. `Splash Redesign`, `Role Selection Redesign`, `SH-05 / Parcel Details / Superseded Legacy`, duplicate removed frames, and anything marked previous version or legacy are not authoritative.

## Welcome/auth screens — 2026-09-23 (supersedes the 2026-09-05 reference adaptation)

Welcome and Choose role, which belong to no role yet, sit on the solid neutral
`color.background.canvas` (#FBF6EF), continuing the cream splash. Sign in, Registration and
Email verification sit on their role's light shade: `color.auth.shopperCanvas` #EEF5F0
(sage) or `color.auth.ownerCanvas` #FEF3EA (apricot). There is no pattern artwork, overlay or
translucent surface, and the status bar is dark.

- **Logo.** `assets/abotsari-mark.png` is the existing full-colour mark with its transparent
  padding trimmed. It is shown bare: no frame, tint, glow, border or crop, at
  `layout.logoMark` (64) on auth screens and `layout.logoMarkLarge` (112) on Welcome. The role
  shades were chosen against it: the mark's orange stays at 3.4:1 or more and its green at
  5.9:1 or more on both. It is never placed on the saturated teal or rust, where half of it
  disappears.
- **Layout.** A fixed back row, the centred mark, then left-aligned content. Welcome alone is
  centred: mark, `type-display` statement, one line and a teal "Get started".
- **Role.** The role word in the title ("Welcome back, shopper", "Create your store owner
  account") takes the role colour: `action.shopper` 6.1:1 or `action.owner` 4.4:1 on its shade,
  both above the 3:1 needed by the 22-point bold title. The title stays one accessible header.
  The mark's green (#006A5B) and the shopper action (#00685A) are effectively the same colour.
- **Choose role.** Each role is one pressable card (`rounded-card`, `min-h-prominent`)
  named "Continue as …"; there is no button nested inside it.
- **Forms.** The form column sits on the canvas with no card around it; the white fields carry
  the structure. Actions are pills, including Verify email.
- **Type.** `type-*` role utilities only (`type-auth-title`, `type-body-shopper`,
  `type-caption`, …), sentence case, no all-caps eyebrows. Icons use `theme.icon.*`.

Runtime tokens are centralized in src/theme/tokens.json. Use the existing accessible action
colors (#C64922 owner, #00685A shopper), bundled Plus Jakarta Sans, 48-point minimum targets,
and 56-point primary actions.

At the reference 390 x 844 size, preserve the original 16-point outer gutter.
Use 24-point gutters on larger compact phones. Registration names share a row at
standard widths, but stack below 360 points or at font scales >= 1.3. Content may
grow and scroll at accessible font sizes; never shrink text to fit a screenshot.

## Approved shopper navigation exception — 2026-09-28 (supersedes 2026-09-23)

Within `src/features/discovery` only, every Shopper destination is an icon over a short
`type-metadata` label. The selected destination sits on a `map.color.mint` pill, with a
`map.color.teal` filled icon and a SemiBold label (Medium otherwise). The bar is drawn once above
the page stack and the pages cross-fade under it (see Bottom navigation), so the pill sliding to
the new destination over `motion.state` is the one thing that moves when switching; under reduced
motion it jumps. This replaced the 2026-09-23 white-on-teal selection with no indicator, which
read as a new page arriving rather than one bar changing its selection.

Large text is the one exception, and it is measured: four destinations give each label 78
points at 360. `Bookings` is 55 points at 100% and 72 at 130%, so all four labels hold below
`layout.largeFontScale`. At or above it, only the selected destination keeps its label; the
others are icon-only (the 2026-09-17 behaviour), which keeps the selected label on one line
through 200% text.

Conditions, all required:

- The selected destination always shows its label, so the filled Phosphor icon remains
  permitted under the icon rule above. An icon-only selected state is not approved.
- Every destination carries an explicit `accessibilityLabel` and `accessibilityState`
  with `selected` and `disabled`, because labels can be hidden at large text. The icon is a
  decorative duplicate and is hidden from the tree.
- Selection is signalled by the pill, icon weight and label weight together, never colour
  alone. Only the pill animates, and only between destinations.
- A destination that is not built yet is disabled and carries a hint explaining why. The page
  being shown is never disabled, even though pressing it again does nothing.
- Contrast: selected `map.color.teal` icon and label on the `map.color.mint` pill 5.9:1;
  unselected `map.color.mint` icon and label on `map.color.teal` #00533D 5.9:1. A disabled
  destination is mint at 60% opacity; as an
  inactive control it is exempt from the text-contrast minimum, and its hint says why.
  `map.color.navMuted` is no longer used by the bar and must not be used for text.
- The bar's height (`map.layout.navigationHeight`, now 64) is measured and fed back into the
  layout, so a taller bar at large text grows rather than letting overlays sit under it.

`UI-P0-05 canonical labeled Shopper navigation` remains the canonical frame and outranks
this document. Re-cut or formally supersede it before this pattern is used outside
`src/features/discovery`.

## Approved shopper discovery exception — 2026-09-08

For this development-only slice, the user's selected Brilliant `main.bl` frames
`bbcd8b910f500d0b` (nearby), `532fb22cf6d118c0` (selected), and
`d35e07335fb92f0b` (expanded) are the visual authority, including the nearby frame
without a Final suffix. They supersede older visual restrictions and the
onboarding StyleSeed lock only within `src/features/discovery`.

Use `theme.map` from `src/theme/tokens.json`: the reference's #00533D navigation,
mint availability tint, the binary Bukas / Sarado status (see "Storefront pages"), translucent floating panels,
28-point cream sheet corners, 20-point artwork corners, 17-point detail tiles,
reference shadows and compact metadata. NativeWind uses these same values.
Filled Phosphor storefront markers, pill actions and the expanded detail grid are
approved exceptions. Authentication retains its existing colors, tokens and styling.

Bundle the actual 3× Brilliant storefront exports. Keep Plus Jakarta Sans rather
than substituting the older frames' Manrope. Target 390 × 844 with 16-point outer
gutters and 20-point sheet padding. The 2026-09-09 map refinement uses the same
350 × 120 artwork in preview and expanded states to avoid a layout swap. Real streets-v4 geography replaces
fictional roads. Foreground map location is real or absent, never a demo dot.

Native safe areas, 48-point controls, 56-point primary actions, text scaling,
reachable legal attribution, scrolling content and marker visibility take priority
over literal sheet positions. Reserve a visible map band when selecting a store;
compact previews adapt to available height. Keep actions fixed while the body
scrolls. Reduced motion makes state changes immediate. The handle always has explicit
expand/collapse/dismiss alternatives.

The original development slice's fixture stores (Available/Busy/Full, sample reviews,
fees and payment labels) were removed on 2026-10-09; live stores report only
Available or Unavailable.
See [MAP_IMPLEMENTATION.md](./MAP_IMPLEMENTATION.md) for measurements, behavior,
completed verification and pending Android visual acceptance.

## Shopper booking implementation — 2026-09-11

This is an expansion of the incumbent Brilliant direction. The implemented
references are [booking-wizard.tsx](./src/features/booking/booking-wizard.tsx),
[booking-status.tsx](./src/features/booking/booking-status.tsx),
[booking-ui.tsx](./src/features/booking/booking-ui.tsx), and the shared UI primitives.
Runtime values remain owned by [tokens.json](./src/theme/tokens.json); this slice
introduces no competing palette or token source.

### Booking setup reference update — 2026-09-12

The supplied **Choose Booking Type** and **Choose Parcel Count** PNGs established
the first two screens. The authorized 2026-09-14 refinement supersedes their
compact text and spacing while retaining the booking options and accent palette.
`booking-setup.tsx` owns the store summary, type choices, counter and footer
content, sharing `BookingPage` / `AppScreen` with steps 3 and 4.

All four steps use 16-point gutters below 420 points and 24-point gutters above,
16-point group padding, 24-point section spacing, 48-point controls and a
56-point minimum primary action. Content scrolls independently of the footer.
Counter buttons remain siblings of the radio control, with distinct accessible
names and disabled lower/upper limits. At widths below 390 points or font scale
greater than 1.3, the count control stacks beneath its explanation.

The reference palette lives in `tokens.json` under `booking.color`, exposed by
Tailwind as `booking-*`. Walk-In uses teal `#00685A` and `#EFF6F2`; Pre-Scheduled
uses amber `#8D6414` and `#FFF7E7`; On-Demand uses orange `#DE562A` and `#FFF1E9`.
Selected type, check, icon and action share their accent family. The On-Demand
action uses the darker `color.action.owner` orange for readable white text. Parcel
setup stays teal. Fee notices use `#F5EEDF`. Layout, colors, text and interaction
states use NativeWind. Safe-area measurements and the footer's native `boxShadow`
use style props; no setup `StyleSheet` remains. The shadow strings are stored in
`tokens.json` under `booking.shadow`.

The native shadow prop is a deliberate compatibility fix (2026-09-13).
Conditionally introducing NativeWind v4 shadow utilities after the footer's
initial disabled render adds a CSS-variable provider. The interop upgrade
diagnostic traverses React Navigation context getters and throws "Couldn't find
a navigation context". Applying `boxShadow` directly preserves the design and
stable native view without that provider change. Do not reintroduce conditional
`shadow-*` classes here. A regression test compiles Android utilities, explicitly
registers native interop primitives and exercises selection/loading transitions
inside Expo Router; it reproduced the reported exception before the fix.

Product truth takes precedence over the older reference copy: the running flow
still has five steps and Walk-In requires store acceptance. Every step displays
an accurate "Step X of 5" caption. Store name, fee and distance
remain data-driven. The API supplies no slot counts, so the wizard keeps the API's
availability wording.

The earlier 2026-09-12 states were rendered from the actual components through NativeWind and
React Native Web at 390 × 844, with additional 320- and 768-point viewport checks.
The visual pass checked selection colors, geometry, shadows, counter limits and
horizontal overflow; browser runtime errors were absent. Temporary tooling and
captures live in ignored `.expo/booking-preview`; production dependencies were
not changed. These captures do not establish Android/iOS pixel parity, native
font-scaling behavior or TalkBack acceptance; a native device check remains due.

### Layout and choices

Retain the warm cream canvas, white parcel surfaces, dark readable text and
semantic Shopper teal actions. Booking uses the existing pale Shopper panel tint
for store context, notices and selected choices. It does not inherit discovery's
map-specific compact metadata sizes, translucent overlays or sheet geometry.

`BookingPage` uses `AppScreen`: one keyboard-aware vertical scroll region, actual
safe-area insets, a bounded 520-point content column, 16-point horizontal gutters
below 420 points and 24-point gutters above. This is the booking implementation's
specific gutter rule. Steps 1 through 4 use a fixed footer inside the keyboard-avoiding
region; Step 5 keeps its actions in the scroll content. The back control is
48 points; the current task and step count lead the content. Changing a step or
parcel resets scroll position and announces the title.

Sections use 24-point separation and 12-point internal gaps. Parcel summaries and
choice panels use 16-point corners and padding, with spacing and tonal separation
instead of added shadows. Keep bundled Plus Jakarta Sans: booking titles use the
24/32 screen-title role, section headings 18/24, body content 16/24, control
labels 14/20 and supporting text 14/20. These are the same role tokens used
throughout the app.

Choice rows are at least 56 points high, with a persistent label, optional wrapping
explanation and a selected check icon. Selection also changes the surface and teal
outline; radio semantics expose checked and disabled state. Do not reduce the
choice to a color swatch. Reuse full-width `AppButton` pill actions: teal primary,
teal outline secondary and plain ghost edits, with growing labels and busy/disabled
semantics. The incumbent pill treatment now extends into this booking slice.

### Five-step form

Keep these five top-level steps for every booking type:

1. **Booking type** — Walk-In, Pre-Scheduled or On-Demand.
2. **Parcel count** — one parcel or two to five parcels.
3. **Parcel details** — repeat the form inside this step, with “Parcel N of M” and
   explicit edit actions. Pre-Scheduled includes delivery date and time.
4. **Payment choices** — one service-fee method plus each COD parcel's funding
   choice; available methods and Deferred COD eligibility come from the API.
5. **Review booking** — editable parcel summaries, grouped charges, policy
   acknowledgment and “Submit booking request”.

Returning from an edit preserves the review route and entered details. Confirm
parcel removal and booking-type changes that discard incompatible details.
Booking and payment drafts survive navigation in memory; do not promise draft
restoration after process termination. Policy or quoted-charge changes invalidate
the prior acknowledgment and require a fresh review before submission.

### Parcel details refinement (2026-09-13)

Step 3 separates parcel size, parcel payment, applicable expected delivery,
optional parcel information, and booking-wide notes with 24-point section gaps.
Small/Medium use icon tiles at standard phone widths, and stack below 360 points
or above 130% font scaling. Payment options use full-width icon rows. Numbered
parcel controls wrap and show the current parcel and known validation problems.

The opt-in `FormField` parcel variant has persistent labels, required indicators,
leading icons, and inline icon-plus-text errors. Multiline fields use the named
`layout.multilineMinHeight` (96) and `layout.multilineMaxHeight` (192) tokens;
generic rem-based height utilities must not replace these native pixel values.
Shared default fields and choice rows retain their previous presentation.

Continue validates and reveals the first invalid control. Text inputs use
Next through COD amount, courier, tracking and description, then Done in notes.
Keyboard navigation never submits the booking. A visible Next field button
supports decimal keyboards; focused-field scrolling uses measured viewport,
keyboard and field geometry. Native device keyboard and pixel acceptance still
requires device verification; compiled native style tests are not screenshots.

### Typography and steps 1 through 4 refinement (2026-09-14)

Use the shared role tokens and their NativeWind mappings throughout the app.
Supporting booking text is 14/20; compact badges are 12/16. Inputs remain 16/24,
Store Owner operational content is 15/22 (18/28 until 2026-10-03), and verification digits retain
20/28 through a dedicated token. Discovery labels also follow the readable
supporting/metadata scale. Preserve system font scaling and allow text to wrap.

The opt-in `Choice` booking presentation reserves a leading icon column and a
24-point selection column in both states. At enlarged text sizes, supporting
copy in steps 3 and 4 uses the full width below the choice label. Selection uses the same border width
and padding, avoiding text movement. Steps 1 and 2 follow this same geometry.
Step 5 and later screens receive typography updates only.

Step 3 groups Parcel size, Parcel payment, applicable Expected delivery,
Optional parcel information and Booking notes on white surfaces with restrained
Phosphor icons. All fields remain visible. COD amount sits directly below its
payment choices, and a single associated note says no payment is collected here.
General guidance sits beneath its section heading, following the grouping
principle in [W3C form guidance](https://www.w3.org/WAI/tutorials/forms/grouping/).
The booking-wide note group has a distinct boundary and explanation.

`payment-choices-step.tsx` owns Step 4 presentation; the wizard retains draft
state, availability, validation and handlers. Cash uses Money; GCash/Maya use
Wallet, with explicit provider labels. Service-fee selection is separate from
each COD parcel's funding group and visible amount. Digital provider choices,
mixed amount and conversion guidance sit directly under the selected funding
option. Deferred COD still requires On-Demand, store enablement and shopper
eligibility; its shared limit and later reimbursement explanation remain visible.
The footer preserves "Save and return to review" during edits.

Verification for this refinement: 166 tests across 36 Jest suites, the final
27 booking/navigation checks, TypeScript, Expo ESLint, formatting and Android
export pass. Compiled native style checks cover choice geometry and responsive
branches; browser component previews cover 320/390/430 points and simulated
200% text, including five parcels, errors and conditional funding. One inspection,
one correction batch and one confirmation pass were used. Browser captures are
not Android font-scaling, keyboard or TalkBack acceptance; those remain device
checks. See the [shopper journey verification record](../../knowledge/07-development/Shopper%20booking%20journey.md).

### Prices and payment evidence

Use wrapping label/value rows with selectable values. Keep each parcel's service
allocation, COD principal, cash and digital funding, conversion charge and
contribution visible. Group payment totals by Cash, GCash and Maya. Show each
parcel's own fee and the booking's total as plain **Service fee** (with "for N
parcels" when there is more than one). Never call the total "combined" and
never caption a parcel as a base fee or add-on: that wording belongs to the
retired fee model (2026-09-23 pricing; copy retired 2026-09-28). The
`combined_service_fee` API field keeps its name.

Separate **Required after acceptance** from **Payable later**. Deferred principal
and later reimbursement estimates must not inflate the activation payment total.
Before acceptance, label charges as estimates. After acceptance, show final server
charges and changed submission estimates together. Money formatting and schedule
display follow the existing peso and Philippine-time helpers.

Payment screens use the providers' own GCash and Maya marks, not in-house
stand-ins. A shopper has to leave the app, open the right wallet and come back,
so the mark's job is recognition: it has to match the icon they are about to
look for. Both are trademarks used nominatively, never as a badge of
endorsement or partnership, and are drawn undistorted, untinted and square per
the providers' brand guidelines. `WalletMark` is the only place they render;
`assets/payment/wallet-marks.ts` records the position.

Payment required and receipt submission are **one screen in two states**, not two
screens (2026-09-19). The deadline badge, amount and receiving account persist
across both; the instructions panel and the receipt
form are the same slot, swapped. Opening the form collapses the amount hero to
its compact row — the space the form needs is the space the instructions and the
tall hero give up. The page subtitle ("Step 1 of 3") is the wayfinder; the
three-node Send/Upload/Store checks track was removed (2026-09-28) because the
pinned booking tracker already says where the booking stands.

Payment screens identify the accepted receiving account and provide a copy action
and authenticated QR where available. Keep actual transferred amount, itemized
allocations, transfer reference and optional image proof separate. Image selection
has visible replace/remove controls; failures retain entered values. “Submit for
verification” leads to owner review, not a paid or active confirmation.

### Status and recovery

Status titles, deadlines, outstanding amounts, correction windows, review pauses,
refund obligations and allowed actions come from server records. All three types
require store acceptance and confirmed required payment before activation; older
Walk-In Active reference names do not authorize immediate activation.

Pending Walk-In exposes a booking-request QR with its server expiry, distinct from
a parcel claim QR. On-Demand shows the response deadline and courier coordination
instruction. Pre-Scheduled explains schedule review. Payment-required distinguishes
cash outstanding, submitted evidence awaiting review, and correction. Active and
terminal states follow the returned status, never a client timer or proof image.

Keep “Refresh status” and payment-history pagination available. Automatic refresh
runs while the screen is focused, the app is active and connectivity is available.
An unresolved mutation uses the shared recovery section: check the operation,
retry the identical retained request, or view bookings and safely close the
unresolved request when its original form is unavailable. Explain that closing an
operation does not cancel a completed booking or reverse transferred money.

### Accessibility and verification boundary

Retain native font scaling, wrapping rows, minimum targets, labeled controls,
semantic section headings, polite notices and visible recovery actions. Busy
booking/payment forms block pointer edits; buttons expose busy and disabled state.
The existing requirement for 200% scaling and purposeful screen-reader focus
remains an acceptance requirement, not an assertion that native testing passed.

This record is grounded in source inspection. Android runtime pixels, screenshots,
TalkBack reading/focus order, keyboard behavior at large text sizes and native
image upload have not been verified: no adb/emulator was available. The attempted
Brilliant canonical payment/status frame creation was refused by its view-only
session; no canvas modification or new canonical frame is claimed. Native visual
acceptance and those reference frames remain outstanding. Unverified rendering
or accessibility behavior is not a reusable design rule.

## Pre-Scheduled flow corrections (2026-09-19)

A walk of the Pre-Scheduled journey — type choice through payment to an active booking — found
one defect class repeated across five screens: **a width budget that forgot its own chrome.**
A button's icon and gap, a step column's gutter and a chip's icon all take text width, and copy
measured against the container rather than the text slot wraps on a real device while
`text-fits.test.ts` still passes. Every budget now subtracts the chrome that sits in the same row,
and a label that has no entry in that file is not finished.

Where the honest budget cannot hold the words, the **drawn label shortens and the accessible name
keeps the sentence**: `Copy`/`Show` on the receiving-account buttons, `Send`/`Upload`/`Store
checks` on the payment step nodes. `AppButton` takes an `accessibilityLabel` for exactly this.
A step node also carries an icon, and `StepTrack`'s `announce` keeps the full phrase, so nothing
that shortened is only available to a sighted reader.

**Label and value stay side by side.** `Line` and `AmountRow` are two columns at every phone
width — each column wraps inside itself, and only `layout.largeFontScale` moves the value under
its label. Stacking by screen width broke the alignment on the exact devices it was meant to
help. `useStacked` still governs the two-column *grids* (parcel details, evidence strip), which
genuinely have nowhere to put a second column below 390pt.

Pre-Scheduled's booking-type badge now carries `booking.color.scheduledSurface` behind
`booking.color.scheduled` (**4.97:1**), the pairing the confirmation screen already ships. It was
the only one of the three types with no surface at all.

The confirmation screen's store card shows the booking **type** alone. Paired with the status it
needed 264pt of the 272 the card had, and the status is already stated twice above it.

### Payment screen

The heading names the move: `Payment required`, then `Upload receipt`, then `Waiting for the
store`. The last is server-backed — it appears only once a submitted attempt has come back — so
the heading never claims a decision the store has not made. `PaymentRequired` reports its step
upward; the screen owns the title.

The transfer-split editor appears **only when the transfer cannot answer the split**: never for a
single charge, which has no degrees of freedom, and never while the entered amount covers
everything. A short transfer against one charge allocates itself rather than failing a validation
with no control to answer it. The always-visible "covers all charges" row is gone.

While money is still owed, the charge breakdown is the detail that matters: store, notes and
parcels leave the screen entirely and only earlier payment attempts stay behind a disclosure,
with their pagination intact. The full Booking details section is unchanged on an active booking.

`EvidenceStatusPanel` had a heading and an amount in the same ink at the same weight on one
surface, because `color.status.warning.foreground` and `color.text.primary` are the same value.
An eyebrow now names the figure and the rows beneath it are `Line` pairs, so every value has a
quieter label beside it (`color.text.secondary` on the warning surface is 6.64:1).

### Booking timeline

The active booking is a **vertical dated rail**, not a three-column track. A row per milestone has
the whole card width, so a label and a full `philippineTime()` stamp both hold their line — the
old "Activated" row needed 199pt in 175 and ran off the screen.

Every row is a server field: `created_at`, `accepted_at`, `activated_at`, each parcel's
`received_at` and `claimed_at`, then `completed_at`. **A milestone with no timestamp reads "Not
yet" and stays hollow.** Nothing is derived from elapsed time and nothing is filled in on the
server's behalf. `GET /bookings/{booking}/timeline` remains the upgrade path if the full event log
is ever wanted; it would need an enum-to-label map with a safe unknown fallback first.

A received parcel carries the photo the store owner took as they accepted custody, through the new
shopper-scoped `GET /bookings/{booking}/parcels/{parcel}/receipt-photo`. `ParcelResource` exposes
`receipt_photo_available` and never a URL; the thumbnail and the enlarged view both send the
bearer token as a header, exactly as the payment QR does.

### The app-wide validation notice

A validation problem now raises `AlertToast` (`src/components/ui/alert-toast.tsx`, one host in
`AppProviders`, state in `src/stores/alert-store.ts`). It is the one notice that may dismiss
itself, after `motion.toast`, because a local validation problem is not a server result — and it
**announces** rather than replaces: the failing form keeps its inline message, which is what the
person reads while correcting it. Server errors and unresolved mutations never route here.

`warning-status.json` is the Lottie contract's fourth caller and goes through all three parts of
it — `CelebrationBoundary`, `useMotionReady`, `lazyLottie` — with a static phosphor
`WarningCircle` under reduced motion and whenever the native module is absent. It plays at speed 1
rather than 0.6, because the notice it sits in leaves before a slower mark would finish. Colours
and contrast are recorded in `assets/lottie/ATTRIBUTION.md`.

Verification for this pass: `text-fits` measurements for every changed string, TypeScript, ESLint,
Prettier and the Jest suites, plus the backend suite and a regenerated `contracts/openapi.json`.
Android pixels, TalkBack order and the image picker remain device checks and are not claimed here.

## Active booking records (2026-09-20)

A parcel is a **waybill, not a dashboard**. It was drawn as a 2×3 grid of label-above-value cells
split by a vertical rule: five ragged blocks, two labels wrapping to a second line, a divider
running past the shorter column into empty space, and a column-major reading order. Its rows are
now `Line` and `AmountRow` pairs in one column — the same primitives the card's own COD rows were
already using two lines further down, which is the inconsistency this removes.

The single column **costs no height**. Three stacked pairs at 48pt with two 12pt gaps is 168pt;
five side-by-side rows at 24pt with four 12pt gaps is 168pt. Stacking a label above a value
already spends the height that sitting beside it spends on width.

The five row glyphs are gone. A truck beside the word "Courier" is decoration, and at 16pt plus a
`gap-2` each they were taking a fifth of a 121pt label slot — they were the reason
"Tracking number" and "Service allocation" wrapped. One glyph per parcel remains: the `IconTile`
in its header.

**A parcel and a payment attempt are each one record on one surface.** `ParcelCard` put its header
on a `booking-muted` strip and let the details sit on the bare card below it, so the header read
as a detached banner; it now wraps the whole record the way `EvidenceStrip` always did. The grid
inside `EvidenceStrip` was a second copy of the same recipe and got the same rows, which is why a
transfer reference had been wrapping mid-number in a half-width column.

**Free text is not a badge.** The parcel description rendered as a `StatusChip` — a status pill,
on the mint surface — while the server accepts a thousand characters of it. It is now a labelled
full-width block, the treatment `BookingNotes` already gives prose, minus the extra card so
nesting stays one level deep. It wraps and is never truncated. The label is "Parcel description",
the wizard's own field name, so the vocabulary holds across the flow.

**Two enums were reaching the shopper**: `size_category` as `Parcel 1 · small`, and
`variance_classification` as a row labelled `underpayment`. Both now go through `sizeNames` and
`varianceNames` in `draft.ts`, beside `statusNames`, each with a safe fallback. The middle-dot
joins went with them — `₱25.00 · base` is an `AmountRow` with `Base fee` as its supporting line,
and `COD ₱1,200.00 · Deferred, payable later` is a payment row, an amount row and a supporting
line. Each was a sentence built by concatenation, which the copy rules do not allow and which no
row was wide enough to hold.

One row cannot hold a single line at 360pt and is not asked to: `Delivery schedule` against a full
`philippineTime()` stamp is 337pt of a 272pt row, and the stamp alone is 207pt. `Line` wraps each
column inside itself, so the value takes a second right-aligned line — against the four lines the
stacked grid spent on the same field. `text-fits.test.ts` asserts it as a two-line budget rather
than a fits-one-line case.

**"Refresh status" moved under the timeline**, inside the active card, because pressing it at the
foot of the page left the shopper scrolling back up to read what had changed. Every other status
keeps it as the last child of the page; exactly one ever renders.

Contrast, measured on `booking-muted` (#F3F6F4): `ink-primary` 15.72:1 for values and the parcel
title, `ink-secondary` 6.86:1 for labels, the size and the description label. Label and value are
told apart by size, weight and tone together — 14/20 Medium against 16/24 SemiBold — never by tone
alone. `booking-subtle` (#6B7872) measures 4.24:1 there and is not used for body text.

Verification for this pass: TypeScript, Expo ESLint, Prettier, the Jest suites and `text-fits`
measurements for every changed string. Android pixels, TalkBack reading order and 200% font
scaling remain device checks and are not claimed here.

## Choices that are asked, not assumed (2026-09-20)

Two defects found on a device, one shape: **the screen answered for the person.**

### The footer stopped being reachable before the step was

Every wizard step's action sits in a fixed footer (`AppScreen`), which is a sibling of the scroll
region and therefore under the thumb from the first frame. On Step 4 each COD parcel's funding
group sits below the fold, so a shopper could tap Continue having never seen the money question —
and a booking went out funded by cash they never picked.

The footer now holds the step's action back until the step has been read. Until the bottom has been
reached it offers **See the rest of this step** instead, a secondary pill with a `CaretDown` that
scrolls there; then it becomes the step's own action. The footer is never empty, so the primary
control stays in reading and focus order throughout — which is why it swaps rather than hides. Its
`accessibilityHint` says the press replaces it, because a label that changes under a screen
reader's focus does not reliably re-announce.

`useScrollEnd` (`src/features/booking/use-scroll-end.ts`) owns the one fact this needs, and is
deliberately conservative. It answers `true` until a viewport and a content height *together* prove
the page is taller, so a short step and an unmeasured one never ask to be scrolled. Reaching the
bottom **latches** until `pageKey` changes: opening the Digital COD sub-options grows the page, and
a primary action that flipped back to a scroll prompt mid-task would be worse than the problem
being solved. `layout.scrollEndSlack` (24) is the tolerance. Step 3's "Next field" keyboard aid is
not the step's action and stays visible throughout.

### Nothing is filled into a money question

`ParcelDraft.funding` is now nullable and `emptyParcel()` leaves it unset. `'cash'` was not only a
choice the shopper had not made — it was also selected when the store does not accept cash, in
which case the chosen option never rendered at all. Changing booking type away from On-Demand
clears a Deferred COD choice to `null` rather than substituting cash: a discarded choice is
re-asked.

Continue stays **enabled**. Pressing it with a group still open names the parcel
(`Choose how parcel 2's COD will be funded.`), raises `AlertToast`, puts an `InlineNotice` under
that group, and scrolls it into view unanimated — the same contract Step 3 has had since
2026-09-13, and the reason a disabled button with its explanation off screen is not the answer.
With up to five parcels a generic message does not say which group is open, so it names one.

### The active rail states each parcel once

`ActiveHero` built `3 + 2N` rows — every "received", then every "claimed" — so three parcels read
as six milestones that had not happened, and the order was parcel number rather than event time. A
parcel received third rendered as a filled node *below* two hollow ones, with the rule between them
coloured by the upper row: the rail claimed a progression that had not occurred.

**A booking is a sequence; its parcels are a set.** Each parcel now holds one row at the furthest
point it has reached, ordered by when it last moved, with unmoved parcels last by position. The
stage comes from the server's timestamps, not from `status`, which is the rule the rest of the rail
already follows. An unreached row names the milestone it is waiting for and reads "Not yet", as
every other unreached row does. A claimed parcel keeps its receipt moment as a `Line` beneath, so
nothing is lost when it moves on.

The run opens with a heading — `Your parcels` against `2 of 4 received` from the server's own
`parcel_summary`. It is not "Parcels": the record cards further down already own that word, and
these rows are where each parcel has got to, not what is in it. The break it puts in the rule is
the point: what follows is no longer one thing after another.

`expired_at` had been exposed by `ParcelResource` and ignored, so an expired parcel read "Not yet"
forever. `Milestone.tone: 'ended'` draws it on `status.danger.surface` with a `Prohibit` glyph
(**5.69:1**) — a milestone that was reached but is not progress, and never the teal the good
outcomes fill with. **Booking completed** is now always drawn, hollow until the server says so: one
row per parcel says where each has got to, and that row is what still says where the booking is
going.

`useReduceMotion` (`src/lib/use-reduce-motion.ts`) is the setting read from the OS rather than from
Reanimated, so a screen without an animation library can respect it; `useStackOptions` now shares
it.

The scenario could not be produced in the demo, which is how it reached a phone unnoticed:
`create` never wrote `status`, leaving `parcel_summary.pending` at zero and the owner simulator's
receive action dead, and nothing ever wrote `claimed_at`. Parcels are now seeded pending with null
stamps, `claimDemoParcel` exists, and the simulator lists one entry per parcel — a store receives
whichever parcel the courier brings first, and the rail has to survive that order.

Verification for this pass: TypeScript, Expo ESLint, Prettier, 389 Jest tests across 47 suites, and
`text-fits` measurements for every changed string. Android pixels, TalkBack reading order and 200%
font scaling remain device checks and are not claimed here.

## Measured, not eyeballed (2026-09-20)

Three defects from one device walk, and the last of them is a class rather than an instance.

### The scroll gate asked for a scroll there was none of

Holding a step's action back until its content has been seen only makes sense when there is
content to see. `useScrollEnd` gated on `layout.scrollEndSlack` (24), so Parcel count with one
parcel — a page that overflows by a hair — offered *See the rest of this step* and then barely
moved. The threshold is now `target.prominent` (56): **one control's worth has to be hidden before
a primary action may be held back**, and the caller passes it, so the reason is stated where the
decision is made.

Booking type and Parcel count are no longer gated at all. Each asks one question, at the top, with
nothing consequential beneath it. The gate exists to stop someone committing past an unseen money
choice; those two steps have none, so the interruption bought nothing and cost the whole step.

### The scroll prompt could not replace itself

Pre-Scheduled with a prepaid parcel left Step 4 stuck on *See the rest of this step* (2026-09-28).
The bottom was only ever recognised from an `onScroll` event, and Android sends none when it clamps
the offset after content shrinks or when the viewport grows as the keyboard hides — and
`scrollToEnd` from the end moves nothing, so pressing the prompt sent none either. `useScrollEnd`
now also checks a scrolled page's bottom on every layout and content-size change, and the prompt's
press calls `finish()`, so **the prompt always hands over the step's action** whatever the
measurements say.

### A required field raises the notice, and the notice waits

The wizard's `error` rendered as a `Notice` at the top of the scroll region while every action in
the wizard sits in a fixed footer. Pressing Continue with a funding group unanswered wrote the
explanation somewhere the person pressing it was nowhere near.

`AlertToast` was already the right surface — a centred card over a scrim, `role="alert"`,
`accessibilityViewIsModal` — and the wizard simply never raised it. It now does, through one
`fail()` helper, for every local validation branch. Two things changed in the surface itself:

- **`sticky`** skips the `motion.toast` timer. A notice that names something still unanswered
  waits for the person; the control it is about is usually the one it is covering. The X, the
  scrim and Android back all still close it, so waiting is never trapping.
- **`action`** puts one `AppButton` in the card. *Take me there* dismisses and lands on the
  control the message named — `revealFunding(i)` on Step 4, `keyboard.focus(field)` on Step 3.

`atControl` distinguishes the two cases: where the field already carries the message the page
notice is not set as well, because the same sentence twice on one screen is not twice as clear.
Server results keep the persistent channels and never route here.

The scrim lost its `accessibilityRole="button"` and its label. It wraps the card, so an announced
button there names the entire notice as itself and competes with the two controls inside it. The X
is the announced way out.

### The receipt line broke a word in half

The screenshot: `Received` rendered as `Receive` over `d`, beside a stamp set larger than the row's
own. Measured — the milestone's text column is **252pt at 360**, and `Line` needed
`63.4 + 12 + 206.9` = **282.3pt**. That left the label a 33pt slot for a 63pt word, and React
Native breaks a word rather than shrinking it.

`Line` now has a **`compact` variant**: always stacked, both halves at `metadata`. Side by side at
metadata still needs 217.5pt against the 212pt the column has at 320; stacked needs 155.1. It also
puts the secondary fact below the row's own stamp in weight and size, which is the hierarchy error
the screenshot shows as much as the break. `Line`'s docblock now states its floor —
`budget.detailRow`, 296 at 360 — so nesting it somewhere narrower is a decision rather than an
accident.

### Why it keeps happening, and what now stops it

`scripts/measure-text.js` and `__tests__/text-fits.test.ts` existed for exactly this, and the rule
at line 682 above — *"a label that has no entry in that file is not finished"* — was already
written down. It was prose, so it got skipped. Of 298 strings the app draws, **229 had no entry**,
including the one that broke.

Four things now make it mechanical:

1. **`resolve(className)`** in `measure-text.js` reads `[size, weight]` from the classes a
   component actually renders, taking Tailwind's own suffix map from `tailwind.config.js` rather
   than copying it. `Line`'s value is `font-jakarta-semibold text-body-shopper`: 16 from the token,
   600 from the family class. Measuring the token alone read it as Regular and under-measured every
   pair in the file by ~2%.
2. **`longestWord()`** and a block over every budgeted string. `linesIn`'s own docblock has warned
   since it was written that a word wider than its budget still counts as one line — that blind
   spot is the defect, and it is now an assertion. A regression test also locks in why the timeline
   uses `compact`, by asserting the old two-column form genuinely does not fit.
3. **`scripts/check-text-budgets.mjs`** walks `src/` with the TypeScript compiler (already a
   dependency) and reports every drawn string with no budget — JSX text, literal children, drawn
   props, `{ label: '…' }` fields and `*Names` label maps, with template literals matched by shape.
   `__tests__/text-budgets.json` carries the 298 that predate it so the check passes today and
   fails on anything new. The count it prints is meant to fall.
4. **It runs without being remembered.** A `PostToolUse` hook checks each edited file, the
   `text-fit-check` skill is the procedure, and `.github/workflows/mobile-checks.yml` is the first
   CI job this app has ever had — typecheck, lint, formatting, the budgets check and all 48 suites,
   none of which ran anywhere but by hand before.

And on the device, `app-text.tsx` reports a real mid-word break to the console in development. That
is the half static measurement cannot reach: server-supplied text, translations, and 200% font
scaling.

Verification for this pass: TypeScript, Expo ESLint, Prettier, `npm run text:check`, and 474 Jest
tests across 48 suites. Android pixels, TalkBack reading order and 200% font scaling remain device
checks and are not claimed here.

## Store Owner home and navigation — 2026-10-01

The approved redesign `design/store-owner-canvas/redesign/home.html` (notes: `home.notes.md`,
approved 2026-09-30) is the visual reference for `src/features/store-owner`. Its six states —
`home`, `home-clear`, `home-paused`, `home-full`, `home-no-credits`, `home-urgent` — are each
chosen from the API by `leadFor()` in `owner-home.ts`, never from the mock's copy.

### Tokens added

| Token | Value | Use |
| --- | --- | --- |
| `color.action.ownerPressed` | `#B23F1B` | Pressed fill of an owner primary (the Scan disc) |
| `color.capacity.reservedSurface` | `#F0DDB5` | Reserved parcel-space segment; its edge is `booking.color.scheduled` |
| `color.capacity.freeBorder` | `#7C8682` | Free parcel-space segment edge (3.76:1 on white) |
| `color.border.onWarning` | `#9C8457` | Secondary button edge on the warning wash (reserved; Home draws none today) |
| `color.border.dangerDivider` | `rgba(179,38,30,0.22)` | Divider inside the danger lead card |
| `shadow.bottomNav` | `0px -6px 24px rgba(13,31,26,0.08)` | Floating owner nav |
| `shadow.scanDisc` | `0px 8px 18px rgba(198,73,34,0.34)` | Raised Scan disc |
| `layout.bottomNavHeight` | 80 | Owner nav bar, above the bottom inset |
| `layout.scanDiscRaise` | 32 | Height of the band the disc rises into |
| `layout.scanDiscRing` | 5 | White ring seating the `target.prominent` disc |
| `layout.navScrollClearance` | 120 | Scroll padding so the bar and disc never cover the last row |
| `type.tallyCount` | Bold 34 / 34 | Tally and parcel-space numbers; always `tabular-nums` |

Shadows are `boxShadow` strings applied as a style prop, the `booking.shadow` precedent.

### Owner navigation exception

The owner bar is Home, Bookings, Scan, Parcels, My store (the user's selected reference), not the
Dashboard / Bookings / Scan / Alerts / Store listed under Bottom navigation; Alerts is the header
bell. It is a white floating bar with `radius.sheet` top corners, Phosphor regular icons over
`type-metadata` labels (Home `House`, Bookings `Tray`, Scan `QrCode`, Parcels `Package`, My store
`Storefront`, as drawn), and a raised `action.owner` Scan disc. The selected destination is
`action.owner` (4.8:1 on white) with a Bold label and a short bar under it, its icon outlined as in
the mock (filled until 2026-10-03) — never colour alone — and `accessibilityState.selected`. Like the shopper bar it is drawn once
by the private layout (`OwnerTabBar`), Home and My store cross-fade under it, and at
`layout.largeFontScale` only the selected label and Scan's are shown (Scan is a critical owner
action and must pair its icon with a visible label; 58pt at 200% in a 68pt slot), while every
slot keeps its name. The
bar's container reaches up to the disc's top so the raised half still takes touches on Android;
the band around the disc passes touches through.

Destinations that are not built — every Home action into one — open the sticky
app-wide notice "… is not available yet." instead of being disabled. Parcels is built
(2026-10-11) and Home's parcel tiles, space card, "View all" and At-store rows open it. My
store is a real page and, for now, holds only Log out. Scan (2026-10-05) and Bookings (2026-10-09)
are built and cross-fade under the bar like Home and My store.

### Corrections to the mock

- The sign follows `store/availability.is_bookable`: the no-credits state is not "Open for
  bookings" as drawn. Not-bookable wording comes from `unavailable_reasons`, with a neutral
  fallback for an unknown reason. The hours sit beside the status, as drawn, and wrap under it
  only when the pair cannot share a line (a `flex-wrap` row, not a width cut): "Open for
  bookings" with "Until 7:30 PM" needs 268 of the 271pt the sign leaves at 393pt and Large text.
- Only On-Demand requests have a response deadline, so only the urgent lead counts down; the
  generic request lead is a count. The mock's courier line and full surname are dropped
  (`first_name` + `last_initial`).
- "Credits never expire" is not shown; nothing in the API says so. "Manage availability" is not
  offered: `listing_status` is admin-controlled.
- The bell (2026-10-13) opens `/store-owner/alerts` and carries an `action.owner` dot while `GET /notifications/unread-count` is above zero; the count itself is in its accessible name.
- A figure that fails to load reads "–" and the screen says some figures could not load; it is
  never drawn as 0, and "All caught up" needs every count it rests on to have loaded as zero.
- Off-scale mock values snap to tokens: 10/14/18/22 spacing to the `space` scale, the 16 card
  radius to `radius.panel`, the 52 sign to `target.prominent`, the 64 row to `space.16`, Manrope
  and DM Sans to Plus Jakarta Sans roles.
- The three-up tally is measured, not cut by width: `talliesPerRow()` in `owner-home.ts` keeps
  three tiles a row while "Payments" (68pt at caption SemiBold, scaled by the font scale) fits the
  label a tile leaves, and stacks them at `layout.largeFontScale`. 393pt at Large text (1.15) gives
  86pt for 78, so the owner's phone shows the mock's row; 360pt at 1.15 gives 75 and stacks. The
  old `width / fontScale < 360` rule stacked the 393pt phone needlessly.

### Fidelity pass — 2026-10-03

Compared on the owner's phone against the mock, Home read larger and differently arranged. Fixed:

- **Type.** `type.bodyOwner` is now 15/22, the body size every owner mock draws, so lead text,
  the sign, row titles and editor subtitles all shrink together. The greeting uses
  `type-auth-title` (22, the mock's size) instead of `screenTitle`. Row money is ExtraBold 16.
  Phones at Large text still render about 15% above the mock: scaling stays on.
- **Wordmark.** "abot" ExtraBold and "sari" Medium, lowercase, at `text-section-title`, named
  "AbotSari" for screen readers; the registration Home shares it.
- **Sign.** A 12pt status dot (success foreground, or `booking.color.scheduled` when not open)
  replaces the check/pause icon; the words still carry the status.
- **Icons, as drawn.** Payments `Wallet`, parcel space `Storefront`, earnings `ChartBar`,
  "View all" `ArrowRight`; the four primary lead buttons carry the trailing arrow.
- **"All caught up"** sets its title and text in one column beside the icon (`LeadShell inline`).
- **Parcel space legend** has a swatch per count, drawn with the same fill and edge as its bar
  segment, so held, reserved and free differ by shape as well as hue.
- **At your store** rows read "3 parcels" with a "Ready for pickup" pill (the success pair, the
  pill shape as its cue; `metadata` Bold). At `layout.largeFontScale` the pill moves under the
  count.

## Store Owner registration — 2026-10-01

The approved redesign `design/store-owner-canvas/redesign/store-registration.html` (notes:
`store-registration.notes.md`) is the visual reference for the pre-approval Home and the
registration wizard in `src/features/store-owner`. Each state is chosen from
`GET /store-owner/store-application` (404 → unregistered; `draft`, `pending_review`,
`changes_requested`, `rejected`), and every control from its `allowed_actions`. The credit count is
`welcome_credits` from the API (`/me` before an application exists), never a literal.
It covers SO-03 (store information), SO-04 (document upload), SO-05 (review and submit) and
SO-06 (application status) of `ABOTSARI_UI_DESIGN_COVERAGE_AUDIT_AND_TASK_TRACKER.md`.

### Tokens added

| Token | Value | Use |
| --- | --- | --- |
| `map.color.ownerGround` | `#EFE7DA` | Owner map ground (the shopper `map.color.ground` is cool grey) |
| `map.color.ownerCasing` | `#DCCFBB` | Road casing on the owner map |
| `color.text.onOwnerTint` | `#5E3A2C` | Body text on `color.auth.ownerTint` (8.2:1) |
| `color.text.onSuccessSurface` | `#24453E` | Body text on the success surface (9.2:1) |
| `color.border.addEdge` | `#8C8174` | Dashed "add here" edges and upcoming route stops (3.5:1 on canvas) |
| `color.border.field` | `#8A8F8C` | Text-input border (3.3:1 on white) |
| `color.surface.photoWell` | `#EDE6DB` | Document thumbnail well |
| `shadow.sheet` | `0px -6px 24px rgba(13,31,26,0.08)` | Sheet over the map header |
| `layout.mapHeader` | 280 | Map header height on Home states and the approved screen. Under a sheet it pads its bottom by the sheet's 24 px overlap so the pin and label stay visible. Since 2026-10-02 every map header draws a real, untouchable owner-tone street map at the store's pin (the owner's last known area, or the default centre, before an application exists), at the owner's request; where the map cannot run, the plain owner ground shows |
| `layout.mapHeaderCompact` | 176 | The one short map strip (documents, review sign card, setup); the mock's 150 / 112 / 96 variants collapse to it. Tall enough for the pin and label above the sheet overlap |
| `layout.mapPicker` | 400 | The live pin-drop map on the details step; taller than the header so the sheet overlap and locate button leave the pin area clear |
| `layout.ownerPin` | 48 × 60 | Owner pin teardrop |
| `type.creditCount` | ExtraBold 46 / 46 | Credit ticket numeral; always `tabular-nums` |

### Tokens reused

`map.color.park`, `map.color.building`, `color.auth.ownerTint`, `color.text.ownerAccent`,
`color.action.owner`, `color.state.disabled`, `color.border.onWarning`, `booking.color.scheduled`
(pending pin), `radius.sheet`, `target.prominent`.

### Review step and wizard bar — 2026-10-03

- Review document tiles are the mock's photo-left tiles, two a row, labelled at `type-metadata`
  semibold (the mock's 13). At `caption`, "Government-" (93pt) fits beside the 48pt photo on no
  360pt phone; at `metadata` it is 80pt, so the 2×2 holds at 360pt and at Large text (1.15) on
  393pt. `docsPerRow()` stacks them one a row wherever that word stops fitting, and at
  `layout.largeFontScale`.
- The route's current stop is the owner pin in miniature (32 × 40, a white dot, no number); done
  and upcoming stops are unchanged. The wizard bar's back arrow is `color.text.primary`, as drawn.
- Documents list in the order the owner gathers them (ID, storefront, barangay clearance, business
  permit), not the API's enum order; the API still decides which are required.

## Store setup editors — 2026-10-03

`setup-editor-screen.tsx` has no mock; the owner chose these from previews.

### Pickup hours

- One row per weekday: the day and an Open switch. The whole row is the control
  (`accessibilityRole="switch"`, `checked`, "Open on Monday"); the native `Switch` inside only
  shows the state, on `action.owner` / `border.field` with a white thumb, so the target is the
  row and not the small native thumb.
- An open day has Opens → Closes buttons drawn like fields, each a caption over a clock and the
  time as `clockTime()` writes it ("8 AM", "7:30 PM"), "Set time" when empty. They share a row
  (about 122pt of the 147 each gets at 393 and Large text) and stack at `layout.largeFontScale`.
  A closed day reads "Closed all day".
- Pressing a time opens Android's own clock dialog through `loadBookingDateTimePicker()`, which
  the installed APK already carries; an older APK gets that loader's "install the latest
  development APK" message. It is the **default** dialog: the Material 3 one (with a title)
  needs the app theme to inherit `Theme.Material3`, which is a native rebuild. Its colours follow
  the Android theme; making them owner orange needs the datetimepicker plugin's colours in
  `app.json` and a new development build, and would recolour the shopper's date dialog too.
  Times stay wall-clock `HH:MM`, in and out of device-local time; the backend checks `H:i` and
  opens before closes.
- "Use Monday's hours every day" is enabled only once Monday is open with both times; otherwise
  "Set Monday's hours first." says why. Pressing it confirms where it was pressed with a success
  `InlineNotice` ("Every day now opens 8 AM to 8 PM. Turn off the days you close."), which is
  also a polite live region. The note clears on the next change to any day, so it never
  describes hours that have since changed. A confirmation is not a validation problem, so the
  amber `AlertToast` is not used for it.

### Payment methods

- One card per method in the server's fixed set (Cash, GCash, Maya): a 32pt mark (`WalletMark`
  for the wallets; `Money` on `tint-owner` for cash), the name, one line on what it means, and
  the same whole-row switch ("Accept GCash"). A method that is on has a 2pt `action.owner` edge;
  off, the hairline colour at the same width, so toggling moves nothing.
- A wallet that is on opens its number (required, phone pad) and an optional note for shoppers —
  the existing `account_identifier` and `instructions` fields.
- A wallet that is on with no number is not sent: "Enter your GCash number, or turn GCash off."
  The server accepts that setting but cannot use it — accepting a booking that needs the wallet
  fails with `PAYMENT_RECEIVER_UNAVAILABLE` (`AcceptBooking`), and `StoreEligibilityService`
  refuses digital COD through it — so the editor asks now rather than at the counter.

### Validation from the pinned Save

A local problem raises the sticky notice with **Take me there**, which scrolls (unanimated, as the
booking wizard does) to the day or card it names, and the message stays at that control.

## Store Owner scan flow — 2026-10-05

The approved redesign `design/store-owner-canvas/redesign/scan.html` (notes: `scan.notes.md`,
approved 2026-10-05) is the visual reference for `src/features/store-owner/scan`. Every state is
chosen from a server answer: `POST /store-owner/claim-verifications`, `.../complete`,
`POST /store-owner/booking-acceptances`, accept, decline, cash confirmation, and
`GET /store-owner/bookings/{booking}`, never from the mock's copy.

### Tokens added

| Token | Value | Use |
| --- | --- | --- |
| `color.surface.pressedRow` | `#F3EFE8` | Press flash on a tick row |
| `color.border.progressIdle` | `#D9D0C4` | Idle Walk-In tracker rules and stops (decorative; the stage is always in text) |
| `color.surface.camera` | `#0D1F1A` | The camera surface and its bottom bar (the same value as `color.text.primary`) |
| `layout.scanFrame` | 270 | The aiming frame; the whole preview is decoded, so this is a guide only |

### Rules the flow keeps

- **Status disc.** Solid means final, a ring means provisional. Only a release is solid green
  (`status.success.foreground`); verified is the amber ring; errors and refusals use the danger
  ring or the solid danger disc for an invalid code.
- **Filled disc glyphs** are an approved exception to the outline-icon rule, for the status disc
  only (the owner chose bold filled discs at review, 2026-10-05). The disc's heading always states
  the outcome in words, so the glyph is decorative and stays out of the accessibility tree.
- **Identity.** The Who card leads every post-scan state: initials, `first_name last_initial` from
  `BookingResource.shopper`, the booking-type chip (`typeVisuals`), `#id` and "Parcel n of N", with
  the tracking number large enough to match a label. The name is never smaller than the reference.
- **Pills** always carry a glyph and a word: Received (owner tint), Scan required (owner tint with
  an owner edge), Verified (warning surface), Claimed (solid success), Awaiting arrival (dashed
  `border.addEdge`), Expired (danger).
- **Ticks.** The release asks "Shopper is here: {name}" and "Label matches {tracking}" before the
  server call, and says "Hand it over now." only once the server has released. A ticked box is
  ink, never orange; orange is reserved for the action. Ticks are local gates and are never sent.
- **"No outstanding obligations"** is said only when `release_eligibility.is_eligible` is true. A
  verified but ineligible parcel gets its own state, listing each `blocking_reasons` entry.
- **Unknown results** (a dropped connection on complete, accept, decline or cash) show "Refresh
  status" and nothing else. The refresh reads the booking; resubmitting after it reuses the same
  Idempotency-Key.
- **The raw booking QR** lives in a non-persisted Zustand store for accept and decline, never in a
  route param or AsyncStorage.
- **Camera.** `expo-camera` is evaluated only after `requireOptionalNativeModule('ExpoCamera')`
  confirms the installed APK carries it, so an older build shows "Install the latest app to scan"
  instead of failing every route.
- Failures and the released page lead back to Parcels ("Back to parcels", "View handover
  history" opens its History tab). Alerts is not built, so the hub has no bell: a bell that only
  says so is a dead control.

## Store Owner bookings — 2026-10-09

The approved redesign `design/store-owner-canvas/redesign/bookings.html` (notes:
`bookings.notes.md`, round 2 approved 2026-10-09) is the visual reference for
`src/features/store-owner/owner-bookings-screen.tsx`. Both tabs read
`GET /store-owner/bookings?sort=deadline`: Requests is `status=pending`, Payments is
`status=payment_required`. Each tab's count is that list's `meta.total`, so a badge always agrees
with the rows. A Payments row is a booking, not a payment reference: the booking carries the
shopper, `payment_deadline_at` and its `open_payment_references` (submitted receipts and cash
owed), so no client join is needed.

### Tokens added

| Token | Value | Use |
| --- | --- | --- |
| `color.wallet.gcash` / `color.wallet.gcashTint` | `#005CE6` / `#E8F0FE` | GCash chip (4.99:1) |
| `color.wallet.maya` / `color.wallet.mayaTint` | `#00704A` / `#E3F5EC` | Maya chip (5.43:1) |
| `color.surface.sandWell` | `#F0ECE6` | Segmented toggle track |
| `color.surface.sandButton` / `color.border.sandEdge` | `#F3EDE6` / `#E8DED3` | `AppButton variant="sand"`: the owner's quiet secondary on a white card or the canvas |

Reused: `booking.color.urgentTint` (On-Demand chip and reply band), `booking.color.scheduledTint`,
`booking.color.scheduled` (Hold Ink on the waiting card), `color.capacity.reservedSurface` (the
waiting card's edge), `color.auth.ownerTint`, `color.text.ownerAccent`.

### Wallet Mark Rule

A wallet's own colour lives only inside a non-interactive chip of 24pt or less that always shows
the wallet's name (`WalletChip`). It never goes on a button, link, fill, border or stripe, and no
official logo is drawn. Status is always a separate word pill, so Maya's green never reads as
"paid". Cash gets the neutral disabled pair.

### Rules the page keeps

- **Toggle.** Counts sit in centred badges; a zero is grey, a count still loading is a dot, and a
  count that did not load is a warning glyph — never a fake 0. `toggleLayout()` measures the tab:
  icons while "Payments", "88" and the icon fit (393pt at Large text keeps them), no icons below
  that, and the two tabs stack at 200% text.
- **Rows keep the mock's arrangement** (label beside value, name beside amount) until
  `layout.largeFontScale`, not `rowStackFontScale`: the widest pair fits at 393pt and 1.15.
- **Reply band** counts down `response_deadline_at` only while online. Offline it states the
  deadline itself ("Reply by …"), since a frozen countdown would claim a window the server may
  have closed. A passed window reads "Reply window closed"; the client never expires the booking.
- **Walk-In requests** follow `decision_requires_booking_qr`: their action is "Scan booking QR"
  into the camera in booking mode, never a review button.
- **Payments.** A booking with a `submitted` reference is "Ready to verify" ("Proof submitted"
  when a screenshot exists, else "Reference submitted"), expecting the receipts' total. Every
  other booking waits, expecting the sum of `payment_outstanding` (the server's unvoided,
  unallocated activation obligations per method): "Cash at counter" when only cash is owed, else
  "No proof yet". A ready booking that still owes another wallet or cash lists each ("Cash ₱25.00
  still due") with its running deadline. `payment_deadline_at` is null while a review pause holds
  the clock, so a paused booking shows none. The waiting card is the warning wash with Hold Ink
  text, never grey on amber.
- **Display conditions.** Offline keeps the cards with every control disabled and the caret hidden
  (`OfflineNotice` with the list's `dataUpdatedAt`). A failed refresh keeps the list under an amber
  notice with Retry; a list that never loaded is the full `Problem` panel with Try again and Go to
  Home.
- **Cards open the booking flow** (2026-10-10). "Review {name}'s request" and every Payments card
  open `/store-owner/booking/{id}`, which picks its screen from the server (below).

## Store Owner booking flow — 2026-10-10

The approved redesign `design/store-owner-canvas/redesign/booking-flow.html` (notes:
`booking-flow.notes.md`, approved 2026-10-10) is the visual reference for
`src/features/store-owner/booking-flow`. Its 27 states are each chosen by `flowState()` from
`GET /store-owner/bookings/{id}` (and `GET /store-owner/payment-references/{id}` on the proof
pages), never from the mock's copy. Scan's Walk-In review and cash confirmation are these same
screens: Scan keeps only "Walk-In request found".

### Tokens

None added. The mock's off-scale type snaps to existing roles: the 56 hero timer to
`type.creditCount` (46), 40 and 34 to `type.tallyCount` (34), 30–32 to `type.display` (28), 26 to
`type.screenTitle` (24), 19 to `type.sectionTitle` (18). The notes' "moneyTabular 46" was a
misnaming: `moneyTabular` is 24. The outcome disc is `layout.noticeMarkSize` (88, the mock's 96
snapped down) inside a `space.2` halo.

### Rules the flow keeps

- **Nothing is green.** Active is the ink tracker node; a confirmed portion is an ink tick.
- **No bottom nav.** The owner bar shows only on the four tab routes; the flow has a back arrow,
  an inline title, and its actions pinned at the thumb, except proof review, whose actions scroll
  after the record.
- **Who is shown** as `first_name last_initial`; the booking-type chip is always beside the name.
- **Money directions never share a group.** "You pay out" (warning wash) is separate from "You
  collect"; still-due and confirmed amounts are separate rows. Every amount is a server field or a
  sum of them (`money.ts`); a pending Deferred-COD reimbursement is the server's own estimate.
- **The receiving account** is the booking's receiver snapshot (`payment_receiver_instructions`),
  drawn as the wallet plus its last four digits. The snapshot has no holder name, so none is drawn.
- **Proof review** leads with the match card (amount with the server's variance, the reference's
  last four large, the receiving account), then the private proof as a lazy thumbnail that opens
  full screen; the tick sits right above Confirm, which stays disabled until it is ticked.
  "Payment deadline paused while you review" follows `payment_review_state.is_paused`.
- **A second rejection** (`rejected_attempts ≥ 1`) is warned about on the page and asked again in a
  danger `DecisionSheet` before it is sent.
- **Counted cash.** The owner types what they counted; nothing is prefilled. A short count sends
  allocation lines (oldest obligation first) and says what stays due.
- **Conditions** (`useFlowMutation`): Submitting; Checking result after a dropped connection,
  which re-reads the record, blocks resubmission and never retries on its own (a press after an
  unchanged re-read replays the same Idempotency-Key); Refused, which shows the server's message
  verbatim with Refresh booking; Offline; and Couldn't refresh with Retry.
- **Destinations not built** (credit packages) are relabelled to the nearest real screen: "Go to
  My store". An active booking offers "View parcels" (a completed one "View booking record"),
  which opens the parcel flow below.
- **A typed reason** on decline or correction is not discarded by Back without a `DecisionSheet`.

## Store Owner parcels — 2026-10-11

The approved redesigns `design/store-owner-canvas/redesign/parcels.html` and `parcel-flow.html`
(notes: `parcels.notes.md`, `parcel-flow.notes.md`, approved together 2026-10-10; extract
"Parcels: shelf by person" in `design/store-owner-canvas/DESIGN.md`) are the visual reference for
`src/features/store-owner/parcels`. Every state is chosen from a server answer:
`GET /store-owner/bookings?status=active` (In progress), `GET /store-owner/transactions?status=completed`
(History), `GET /store-owner/dashboard/summary` (the tally), `GET /store-owner/bookings/{id}`
(every detail screen), and the receive, courier-payment, receipt-photo and issue mutations.

### Tokens

`color.auth.ownerPanel` is promoted to **`color.surface.ownerPanel`** (`#FAF4F1`, class
`bg-panel-owner`): parcel notes and the pay-the-courier well use it outside auth. Nothing else is
new. Off-scale mock values snap to tokens: 30pt shelf slots to 32 (`h-8`), the 44pt pay disc to
48, the 36pt record discs to 32, Manrope sizes to Plus Jakarta Sans roles. Photo previews keep a
4:3 aspect ratio rather than a fixed height.

### Rules the pages keep

- **Cards group by booking**, never by parcel. Any received parcel puts a booking under Ready for
  pickup (mixed bookings keep dashed slots); otherwise it is Awaiting arrival. No active card
  carries a "Ready" pill: only the scan's server check says a parcel can leave.
- **The tally** is the dashboard's `held_parcels` / `pending_parcels`, which the server counts
  exactly as the cards are counted. A count that did not load reads "–", never 0.
- **The toggle** is the Bookings segmented toggle (`Toggle`, exported), with no count badges.
- **Notes** (`parcels[].description`, `booking.notes`) are the shopper's words, clamped at three
  measured lines (`onTextLayout`, never a character count) with "Read full note" opening a
  `BottomSheet`. An absent note says so on a dashed line; it is never hidden.
- **COD comes first.** A pending COD parcel without a recorded courier payment shows the pay card;
  receipt stays disabled with its reason above the button until the server records
  `courier_settlement.paid_at`. Ticks start unticked. The recorded payment is a receipt stub,
  never a check mark, never green.
- **Green only after the handover.** Received is Owner Tint (the `held` disc); History's
  Completed pill and the record's final node are the only green.
- **Mutations** (`useFlowMutation`): receive, courier payment, receipt-photo replacement and the
  issue report each keep one Idempotency-Key per intent, never retry on their own, and after an
  unknown result re-read the booking before allowing another press. A photo the server refuses
  as a file is the photo-failed state, not a receipt.
- **History detail** is built from the booking's own timestamps (`accepted_at`, `activated_at`,
  each parcel's `received_at` / `claimed_at`, `courier_settlement.paid_at`, `completed_at`).
  Earnings come from `earned` (service fee plus kept conversion fees); COD paid to a courier sits
  in its own dashed "passed to the courier" box.
- **Before scanning a mixed booking**, `/store-owner/parcels/{id}/pickup` names what has not
  arrived; once nothing is pending it goes straight to the scanner.

## Notification Center — 2026-10-13

SH-28 / SO-33 are one screen, `NotificationCenter` in `src/features/notifications`, mounted at
`/shopper/alerts` (the Shopper Alerts tab, now enabled) and `/store-owner/alerts` (behind the owner
bell, with a back bar). Every row is a server `NotificationResource`; tapping one marks it read and
opens `notificationHref()`'s destination, which re-reads the record. No token was added.

- **Rows** are a type icon (Phosphor, by event family; an unknown family gets the bell), the title,
  the message and the server's `created_at` in PHT. Unread rows are white with a bold title, the
  actor-accent icon and a "New" chip on the selected pair; read rows sit on the canvas. Unread is
  therefore weight, chip and fill together, never colour alone, and "Unread." leads the row's name.
- **Filter** is All / Unread on a `sand-well` track; the selected tab is the actor's action fill.
  "Mark all as read" appears only online with a non-zero unread count.
- **States**: skeleton rows with busy semantics; empty ("No notifications yet" / "All caught up");
  a failed first load with Try again and Go to Home; a failed refresh keeps the list under a warning
  notice with Retry; offline keeps the list under `OfflineNotice`. When the phone has notifications
  turned off, a warning notice offers "Turn on notifications" into system settings.
- **Pushes** use one Android channel, `default` (HIGH), matching the backend's `channel_id`. The
  status-bar icon is `assets/notification-icon.png`, a white silhouette of the mark tinted
  `action.shopper`.

## Shopper review ("Rate your pickup") — 2026-10-13

The approved Store-signboard board (`design/store-owner-canvas/redesign/shopper-review.html`). The
store's teal sign heads every state, and a posted review is a note pinned to it. Code:
`src/features/review/`.

### Tokens added

| Token | Value | Use |
| --- | --- | --- |
| `color.action.shopperPressed` | `#00574B` | Pressed fill of the shopper primary button |
| `color.sign.frame` | `rgba(251,246,239,0.38)` | The painted frame line on the signboard: canvas at 38% over `action.shopper` |
| `shadow.pinnedNote` | `0px 10px 28px rgba(13,31,26,0.12), 0px 2px 4px rgba(13,31,26,0.06)` | The pinned review note, applied as native `boxShadow` |

Everything else maps to existing tokens:
- Lettering: `accent.peach` sub-lettering on `action.shopper` (4.8:1).
- Stars: an `accent.amber` fill under a `booking.color.scheduled` outline. The outline is the 3:1 shape; the amber alone is 2.1:1 on white.
- Verdict and thanks: `type.creditCount` for the verdict word, `type.display` for "Salamat".
- Blank and loading signs: `surface.photoWell` and `state.disabled.surface`.

## Account access ("Storefront") — 2026-10-13

This supersedes the 2026-09-23 welcome/auth section above. The approved board is
`design/store-owner-canvas/redesign/auth.html` (notes: `auth.notes.md`). It covers Welcome, Choose
role, Sign in, Sign up, Verify email, Forgot password, Reset sent and Reset password, for both
actors. Each form is headed by the actor's painted sign (`action.owner` or `action.shopper`) with a
scalloped valance, and each page hangs one decorative item from it. Code: `src/features/auth` and
`src/features/welcome`.

### Tokens added

| Token | Value | Use |
| --- | --- | --- |
| `color.decor.string` | `rgba(13,31,26,0.4)` | The string that hangs tags, sachets and bunting. Decorative only |
| `shadow.hangingTag` | `0px 6px 14px rgba(13,31,26,0.16), 0px 1px 2px rgba(13,31,26,0.1)` | Hanging tags and role cards, applied as native `boxShadow` |
| `type.welcomeHeadline` | ExtraBold 34 / 40 | The Welcome headline, larger than `type.display` |
| `type.welcomeHeadlineNarrow` | ExtraBold 28 / 36 | The same headline where `width / fontScale < 360` |

Everything else maps to existing tokens:
- Actor colours: `color.action.*`, `color.text.ownerAccent`, `color.auth.*`.
- Accents: `color.accent.amber` / `peach`, `color.surface.photoWell`, `color.background.canvas`.
- Status and form colours: the status pairs, `color.state.disabled.*`, `color.border.field`.
- Shadows: `shadow.pinnedNote`.

### Rules the pages keep

- **Signs.**
  - The lettering on the owner sign stays white (4.8:1).
  - Peach is used only for the large role word (3.36:1 on orange, large-text AA).
  - The shopper sub-lettering is peach on teal (4.8:1).
  - The mark sits only on a cream emblem ringed in peach, never on the sign colour itself.
  - The sign collapses to its compact strip under `useCompactAuth()` (short height or `layout.largeFontScale`).
- **Hanging items are decorative.**
  - One per page: Bukas door sign (sign in), sachets (sign up), envelope (verify), key (forgot), padlock (reset), pinned note (reset sent).
  - They are hidden from assistive tech and never focusable.
  - They swing once on entry and are still under reduced motion (`@/lib/use-reduce-motion`).
- **Small orange text on the page** (links, the outlined secondary label) uses `color.text.ownerAccent`, never `action.owner`. `action.owner` on the owner canvas is 4.39:1.
- **Welcome.**
  - Welcome and Choose role belong to no actor, so their awning carries both colours: owner, photo well, shopper, photo well.
  - "Get started" is `accent.amber` with ink text on the plain canvas. It is never black and never sits on a coloured bar.
- **Server truth.**
  - Every error is the server's answer mapped by `auth-api.ts`. Verify expired or locked makes Resend the primary action. Locked also disables the code cells.
  - A 422 on reset's `email` is the invalid-link state. "Request a new link" becomes primary and Save is disabled.
  - The password rule shown is `Password::defaults()`: 8+ characters with letters and numbers.
- **Reset link.**
  - The email opens `APP_URL/reset-password`, a Laravel bridge page.
  - That page hands the token to `abotsari://reset-password?token&email`, the app's `(public)/reset-password` route.
- **No auto-retry.** Every auth mutation is a TanStack mutation with `retry: false`.

## Storefront pages — 2026-10-14

The approved board is `design/store-owner-canvas/redesign/storefront-pages.html` (notes:
`storefront-pages.notes.md`). It covers Owner My store, shopper Nearby, the store sheet, Search, the
map pin and location dot, and the active booking page. Code: `src/components/ui/storefront.tsx`
(shared by both actors), `src/features/store-owner/my-store-*`, `src/features/discovery` and
`src/features/booking/booking-status.tsx`.

### Tokens added

| Token | Value | Use |
| --- | --- | --- |
| `color.status.danger.ink` | `#912E28` | Small text on `danger.surface`: Sarado's "Not taking bookings" (clay-red ink) |
| `map.layout.pinWidth` / `pinHeight` | 48 × 63 | The standing store pin |
| `map.layout.pinSelectedWidth` / `pinSelectedHeight` | 58 × 76 | The selected pin |
| `map.layout.pinArtWidth` / `pinArtHeight`, `pinTipX` / `pinTipY` | 64 × 84, tip at 32, 77 | The pin artwork's box and the tip it is anchored at |
| `map.layout.dotWidth` / `dotHeight`, `dotAnchorX` / `dotAnchorY` | 64 × 40, anchor 32, 22 | The flat location dot, anchored at the centre of its mat |
| `map.layout.groundEllipseRatio` | 2.6 | The ground ellipse the pin's shadow and the dot's mat share |
| `map.color.locationMatEdge` | `#E9B565` | The edge of the dot's mat; the mat is `accent.peach` at 0.7 |
| `shape.priceTag` | radius 4 / 10, height 28, hole 6 | The peach price tag |
| `layout.stallWidth` | 212 | A nearby stall card |
| `type.tagWord` (`type-tag-word`) | ExtraBold 15 / 20 | The lettered word on a hanging tag: Bukas, Sarado, Active, a filter tag, a price-tag amount, a street plate |
| `motion.ripple` | 2600 ms | The location dot's one slow ripple across its mat; stopped under reduced motion |
| `type.cardTitle` (`type-card-title`) | Bold 16 / 22 | A stall's or a search row's store name, a placard title |

`map.layout.markerSize` / `markerSelectedSize` and the `map.color.busy*` / `full*` colours are
retired: availability is binary (`is_bookable`), so there is no Busy or Full to draw.

### Rules the pages keep

- **Availability is one value, one word, one colour.** `is_bookable` true is **Bukas** (Available),
  success green; false is **Sarado** (Unavailable), danger red. Setup not finished is **Soon** on a
  dashed neutral door. The door sign, the filter tags, the stall word and the pin badge all use this
  table; the word is always drawn, so colour is never the only signal.
- **Account and edit stay apart.** The owner's initials disc sits alone at the sign's top right and
  opens the account sheet, which is the confirmation for Log out. "Edit store" is a labelled chip at
  the sign's foot.
- **The pin stands, the dot lies flat.** The pin draws above the dot with a drop shadow and a ground
  shadow at its tip; the dot is ink on a peach mat, outside the status palette, and its ripple stops
  under reduced motion.
- **Hanging items swing once** (`Swing`) and are still under reduced motion. A door sign that carries
  status is announced (`role="status"`); a purely decorative one is hidden.

## Shopper profile — 2026-10-15

The approved board is `design/store-owner-canvas/redesign/shopper-profile.html` (round 2; notes and
functionality map: `shopper-profile.notes.md`). It covers the Profile tab, Edit details
(`/shopper/profile/edit`), Account & security (`/shopper/profile/account`) and their sheets. Code:
`src/features/auth/components/profile-ui.tsx` and `src/features/auth/screens/`
(`profile-screen.tsx`, `profile-edit-screen.tsx`, `account-screen.tsx`).

### Tokens

None added. The board's colours map to existing tokens:
- Sign, medallion and tag: `action.shopper`, `accent.peach`, `background.canvas`, `decor.string`,
  `shadow.hangingTag`.
- Receipt: `map.color.teal` (the slot), `surface.default` on `shadow.pinnedNote`, and `border.addEdge`
  for the dotted leaders and the dashed rule.
- Parcel label: `text.primary` (the ink band and rules), `border.sandEdge` (the peeled corner),
  `surface.sandWell`, and `status.success.surface` with `text.onSuccessSurface` (Verified).
- Account & security: `auth.shopperTint`, `status.danger.surface` / `foreground` / `ink`, and
  `surface.sandButton` with `border.sandEdge`.
- Sheets: the hold ink is `booking.color.scheduled`, and the blocked list's edge is
  `border.onWarning`.

Type snaps to the existing roles, as the mock-fidelity rule allows:
- The counter name is `section-title` in ExtraBold (the board drew 20/26).
- The receipt total is `tally-count` in ExtraBold (the board drew 40).
- The 28pt pencil badge is 32 (`h-8`). The 14pt slot is 12 (`h-3`).

### Rules the pages keep

- **Server truth only.**
  - The account is `GET /me`, read through the session's own cache entry. A save therefore updates
    every screen.
  - The receipt total is `meta.total` from `GET /transactions?status=completed&per_page=12`.
  - Store lines count only that page, and the receipt says "Your last 12" when the total is higher.
  - A pending, failed or offline read never draws a 0.
- **Edit.**
  - The fields are prefilled from `first_name` and `last_name` (added to `UserResource`).
  - A 422's messages show verbatim under their fields.
  - Typed values survive every failure.
  - The name plate previews `display_name` with the server's own formula and is labelled "will see".
- **Leaving is tiered.**
  - Log out is a sand button with a confirm sheet. It works offline, because clearing this phone is
    authoritative for this phone.
  - Log out on every phone and Close account live on Account & security. Both are disabled offline.
  - The Close account sheet holds the only filled red button.
  - A 409 lists the server's `errors.reasons` as fixed lines. A reason the app doesn't know gets a
    neutral line, never its raw name.
- **Unknown results.**
  - A timed-out logout-all or deactivate is never sent again.
  - The page reads `GET /me` instead. A 401, or an inactive account, means the request went through.
  - If that check fails too, the only action offered is Check again.

## Shopper booking flow — 2026-10-15

The approved board is `design/store-owner-canvas/redesign/shopper-booking.html` (round 2, 48 states;
notes and functionality map: `shopper-booking.notes.md`). It covers the 5-step wizard
(`/shopper/book/[store]`), the request-sent pages, the Walk-In booking QR, payment and the ended pages
(`/shopper/bookings/[id]`). Code: `src/features/booking/booking-line.tsx` (the clothesline world) with
the existing wizard and status files.

### Tokens added

| Token | Value | Use |
| --- | --- | --- |
| `color.decor.kraft` | top `#F0DDB5`, left `#E0CA9B`, right `#D2B985`, edge `#9C8457`, tape `#B59F73` | Parcel box faces. Left and right are `capacity.reservedSurface` mixed with the hold ink (`booking.color.scheduled`) at 84/16 and 70/30, precomputed because RN has no `color-mix()` |
| `color.decor.tape` | `rgba(252,210,138,0.78)` | Tape on the ended reason slip (peach at 78%) |
| `color.decor.corkboard` | surface `#E9DCC6`, frame `#D6C3A3` | "Pinned at the store" board on the request-sent pages |
| `shape.parcelBox` | 44, label radius 9 | The isometric parcel box on the line, the review rows and the board |
| `shape.bottleCap` | 46, 21 teeth, radii 23 / 20, rim 15.5 | The booking-type marker (tansan) |
| `layout.stageStem` | 14 | Gap between the current stage's name and its hanging tag |
| `layout.stageCollapse` | scroll 56, line 244 to 96 | Collapse threshold and the line's two heights |
| `motion.collapse` | opacity 300, move 360, bezier (.16, 1, .3, 1) | The hanging stage tag lifting away on scroll and returning |
| `border.frame` | 4 | The thick frames: the payment account's glass and the corkboard (the board drew 5 and 6) |

Everything else maps to existing tokens; the board's 1.5 and 2.5pt strokes snap to `border.hairline` and `border.focus`. On-Demand's colour is `booking.color.urgent` (the board's
`#C64922` is the owner action colour and is not used for a shopper selection). Off-scale type snaps to
existing roles.

### Rules the pages keep

- **One action colour.** Every primary is `action.shopper`; the booking type's colour lives only on its
  bottle cap.
- **The collapse never pops.** The stage tag and stem slide up 12 and fade while the line eases from 244
  to 96, driven by a Reanimated scroll handler on the UI thread with `withTiming` (no spring, no
  overshoot); scrolling back reverses it. Under reduced motion it switches instantly.
- **Stage tag colours.** Amber means live, grey means loading, clay means ended or rejected. Green never
  appears on a stage tag.
- **Server truth.** Unavailable reasons, ended reasons and expiry copy are mapped from server values;
  an unknown value gets a neutral line, never its raw name. A missed payment window is `cancelled`
  (`payment_expired`), not `expired`. An On-Demand request past its window cannot be accepted, so the
  page never says the store can still reply. An expired Walk-In QR is not reissued.
- **No resend after an unknown result.** Send request, Cancel and Send for checking are TanStack
  mutations with no retry around `mutateOnce`; an uncertain result goes to `Recovery`, which only
  replays the identical idempotency key.
- **Offline.** The payment account's Copy, Show and QR are disabled until reconnected; the amount stays
  with an "as of" time.

## Store Owner parcel credits — 2026-10-17

The approved board is the credits half of `design/store-owner-canvas/redesign/earnings-credits.html`
(notes and "Functionality map: credits on PayMongo": `earnings-credits.notes.md`). It covers the rack
(`/store-owner/credits`, with its zero and low pages), a pack's page (`/credits/plans/[id]`), a
top-up's page (`/credits/purchases/[id]`: Confirming, Payment not finished, Success, Failed), Credit
purchases (`/credits/history`) and How credits work (`/credits/how`). Code:
`src/features/store-owner/credits/`.

### Tokens added

| Token | Value | Use |
| --- | --- | --- |
| `color.decor.onCoin` | `#5A3F0B` | Ink on the peach (`accent.peach`) Sakto card and its mini card (6.9:1) |

Everything else maps to existing tokens: the awning is `action.owner` with `text.onAction`; the rail
is `decor.kraft`; Suki is `action.shopper`, Bossing `action.owner`, any other plan code
`decor.kraft.top` with `text.onOwnerTint`; stamps use the `Stamp` tones (hold
`booking.color.scheduled`, ok, bad, and a new neutral `off` in `text.secondary` for Cancelled). Card
widths are built from the spacing scale (208 = `space.16` × 3 + `space.4`; 168 = `space.16` × 2 +
`space.10`). The mock's off-scale type snaps to roles: card numerals to `tallyCount` / `creditCount`,
the 26 heading to `screenTitle`.

### Rules the pages keep

- **The server decides the page.** `available_credits` 0 is the zero page, `credits_low` (the same
  line the `store.credits_low` reminder uses) the low page, anything else the rack. A top-up's page is
  chosen from `GET /store-owner/credit-purchases/{id}`, which checks PayMongo on every read; returning
  from the browser proves nothing.
- **One open top-up.** The backend refuses a second `pending` purchase (409 `CREDIT_PURCHASE_OPEN`).
  While one waits, the rack and the pack page show its waiting tag, and Pay is disabled with "Finish or
  cancel {plan} #{id} first." Continue on the tag opens the top-up's page, never the checkout.
- **Pay** sends one `POST /store-owner/credit-purchases` with an Idempotency-Key, then opens
  `checkout_url` with `expo-web-browser` (behind a native-module check). An unknown result keeps the key
  and re-reads the top-ups; a later Pay replays that same key. 503, 429 and 422 are refusals shown
  inline. The return link `abotsari://credits/purchases/{id}` opens the root route
  `src/app/credits/purchases/[id].tsx`, which redirects to the top-up's page as a return; on Android
  the opener moves on itself only when the tab was closed (`openerNavigates`).
- **Still checking vs not finished.** A waiting top-up after the page sent the owner back is "still
  checking — don't pay again"; after the tab was closed, or when opened from the tag or history, it is
  "Payment not finished" with Continue paying (the same `checkout_url`) and Cancel this top-up. Cancel's
  409 `CREDIT_PAYMENT_IN_PROGRESS` swaps Continue paying for Check payment; an unknown cancel re-reads.
- **No celebration on money.** Banderitas over a top-up's page hang `still` and stamps land `still`;
  nothing animates on a payment outcome. The card hangs on its hook until the top-up is settled.
- **The estimate** is the week's `/earnings` average per parcel (rounded to the peso) × the card's
  credits, plus the small and medium fees from settings; payback is `ceil(price ÷ small fee)`. With no
  completed parcels it shows the fee range only. It is labelled an estimate, never a promise.
- **No sign of test mode.** `credit_checkout_test_mode` stays in the contract, but no page shows a
  test stamp or test copy (removed 2026-10-21 at the owner's request).
- **Buttons end the page (2026-10-21).** No credits page pins its buttons: Pay, Continue paying,
  Cancel, Try again, Browse credit packages and the rest come after the content, in the scroll. The
  awning starts under the status bar (`AppScreen` `inset` in `action.owner`) with Back on it; the
  hanging "ready / set aside" door and the rack's "less each than" pills were removed. Ticket stubs are
  a minimum width that grows with a three- or four-digit count.

## Store Owner earnings — 2026-10-21

The earnings half of `design/store-owner-canvas/redesign/earnings-credits.html` (notes: Part 1 and the
earnings rows of the functionality map). Routes: `/store-owner/earnings` (Day / Week / Month /
Custom), `/earnings/ledger`, `/earnings/breakdown`, `/earnings/methods`, `/earnings/example`,
`/earnings/calendar` and `/earnings/records/[id]`. Code: `src/features/store-owner/earnings/`.

### Tokens added

| Token | Value | Use |
| --- | --- | --- |
| `color.decor.notePaper` | `#FFFDF7` | The taped note's paper. `text.primary` on it is 16.8:1, `text.secondary` 7.3:1 |

Everything else maps to existing tokens: service coins `accent.peach` edged `booking.color.scheduled`,
conversion coins `map.color.mint` edged `map.color.teal`; the jar is `decor.kraft`; stickers are peach
with `decor.onCoin`, `booking.color.mint` with `map.color.teal`, and `tint-owner` with
`text.onOwnerTint`; type chips use the booking type tints. The mock's 30px tag total snaps to
`authTitle` so ₱12,345.00 fits beside the jar at Large text.

### Rules the pages keep

- **Every figure is served or a labelled sum of served ones.** Totals, parts, completed bookings and
  parcels, per-day coins (`days`), the split by how the booking was paid (`by_method`) and premiums
  (`deferred_cod_premium_total` / `_bookings`) come from `GET /store-owner/earnings`. Share %, the
  per-parcel average and the door's delta are derived on the phone and never summed from a list.
- **The comparison is the same stretch before**, never a target: yesterday, the same days last week or
  last month (cut at that month's last day), or the same number of days before a custom range. The
  banderitas hang only when the window beat it.
- **The ledger lists what the total counts.** `/store-owner/transactions?status=completed` filters on
  the day a booking ended, as `/earnings` does; its "Earned fees" is the server's total. A completed
  booking whose fee isn't confirmed reads "Not counted yet", with no amount.
- **Premiums are never inside the total.** Only premiums the shopper repaid (a `reimbursed` Deferred
  COD) are reported, beside the total and stamped "Not counted yet".
- **Still in your care** reads `/dashboard/summary` (held, on the way) and submitted payment receipts;
  its tags open Parcels and Bookings › Payments (`?tab=payments`).
- **The calendar** never offers a day after today; To before From, or more than 366 days, is an
  error at the field and Apply waits. The From and To fields open Android's date dialog.
- The owner bar shows on Earnings with My store lit; its My store tab goes back rather than stacking.


## Store Owner booking journey — 2026-11-06

The approved board `design/store-owner-canvas/redesign/owner-journey.html` (round 3, notes
`owner-journey.notes.md`, canvas extract "Owner booking journey" in `design/store-owner-canvas/DESIGN.md`)
is the visual reference for the owner booking flow, request to release. It is built in two halves:
the 27 booking-side states (`src/features/store-owner/booking-flow`) on 2026-11-06, and the 29
parcel-side states (`parcels/`, `scan/`) next. The kit is `src/features/store-owner/journey/journey-kit.tsx`;
`FlowPage` draws the journey frame when given `journey={(data) => ({ booking, turn })}`. Behaviour is
unchanged: `flowState()`, `useFlowMutation` and every condition look are as in "Store Owner booking flow".

### Tokens

None added. Reused: `color.decor.kraft` / `corkboard` / `onCoin` / `string`, `shape.parcelBox` (now
with a `size` and a `held` state: kraft with owner-rust tape), `shape.bottleCap`, `layout.stageCollapse.to`
(the 96 line), `layout.successRingSize` and `noticeMarkSize` (the waiting hero), `layout.stallWidth` (the
polaroid), `shadow.pinnedNote`. Off-scale board sizes snap: the 46 hero figure to `type.creditCount`, the
20 match amount and reference digits to `type.verificationCode`, the 22 sign name to `type.authTitle`,
16 bold lines to `type.cardTitle`. `Stamp` gains the `ink` (a record: accepted, confirmed) and `act`
(received) tones; `Bunting` gains `colors` so activation can leave out green.

### Rules the pages keep

- **The stage** comes from `ownerStage()` (`journey/owner-stage.ts`): pending, expired and declined are
  Request; payment_required is Payment; active is Arrival while any parcel is pending, then Pickup;
  completed is Done; cancelled ends where it stood (after acceptance: Payment, or Arrival when the booking
  settles at pickup). Ended bookings draw no stages after theirs.
- **Clocks are server fields only** (`booking-flow/turns.ts`): the reply window from
  `response_deadline_at` (no arc: no start is published), the payment window from `payment_deadline_at`
  with its arc from `accepted_at` (none while `is_paused`, when the band says "Deadline paused"), the
  correction window from `payment_correction_due_at` (no arc). Offline, a band says the time instead of
  counting. TalkBack hears the reply clock at 5, 2 and 1 minutes.
- **Nothing green before handover.** Activation is an ink "Confirmed" stamp and banderitas in rust, peach
  and amber; a confirmed wallet part is an ink tick.
- **Review and proof actions scroll after the content**; elsewhere the bar is pinned. A disabled primary
  has its reason above it; clipboard ticks start unticked.
- **Decorations are hidden from TalkBack** (line, boxes, shelf art, stamps); the sign's name is the page
  header, the line reads "Booking stage: …", the band is one summary or timer, the shelf one label.

### Parcel side (Half 2, 2026-11-07)

The 29 parcel-side states (`parcels/`, `scan/camera`, `scan/claim/[verification]`) are on the same
frame. New pieces live in `journey/parcel-kit.tsx`: `ParcelContainer` (a kraft box with rust tape when
held, a dashed space while coming; the courier waybill with a decorative barcode, ink-ruled cells,
a COD sticker, and the shopper's note as a taped slip), `Polaroid` (rust pin; empty dashed, dim while
replacing, locked), `ClaimTicket` + `TicketRow` (on `HungCard`), `HandOver` + `SegmentRing`,
`FestiveHero`, `FactsRow`, `PinnedParcel`. `ShelfStrip`
gained claimed slots (a green tag with the claim time, no AM/PM) and `drop` (the box just received
falls onto the plank once). `OwnerSign`/`JourneyTop` take a title for pages with no booking ("Scan
result"); offline is now a strip under the awning (`OfflineStrip`), not a notice in the body.

- **Turns** come from `parcelTurn(b)` (`booking-flow/turns.ts`): the courier's turn while any parcel is
  pending ("Both on the way", "Parcel 3 coming", with the space hold or courier window), the shopper's
  while parcels are held ("Ready for pickup", "2 to hand over"), and Done once completed.
- **The scan clock** is `verifyClock(v)`: `verified_at` (added to `ClaimVerificationResource`) to
  `expires_at`, with the arc. At zero the band says "This scan has expired", but the release button is
  not taken away: `CLAIM_VERIFICATION_EXPIRED` from the server stays the arbiter.
- **Green and banderitas only on release**: the full run (with teal) when the booking completes, the
  compact run for one parcel of several. Verified is a Hold stamp; the shelf's held boxes are rust.
- **No arrival-issue report in the app** (removed 2026-11-10, with `LabelCompare`, `markDiff()` and
  `QuietLink`): the Receive and photo-failed pages have no "Report it" link. The backend `/issues`
  endpoint and the admin review stay; a server `latest_issue` still shows as "Delivery issue reported".
- **Snaps:** waybill tracking 20 → `type.verificationCode`; ticket tracking 30 / 24 → `display` /
  `authTitle`; facts-row values 15 → `bodyOwner` with `p-2` cells so "Completed" fits at 360; the
  polaroid is `layout.stallWidth` with a `mapHeaderCompact` shot; the hand-over disc is
  `layout.successRingSize`. No tokens added.

## Tab pages ("Harap ng Tindahan") — 2026-11-12

The approved board `design/store-owner-canvas/redesign/tab-pages.html` (notes `tab-pages.notes.md`) is
the visual reference for the first screen of five tabs. It is built in two halves: the owner Home,
Bookings and Parcels pages (Half 1, 2026-11-12), then shopper Bookings, Alerts (both actors) and the
shopper nav's Alerts dot. The shared kit is `src/components/ui/tab-kit.tsx` (`TabAwning`, `TagTabs`,
`TabFade`, `GroupHead`, `TicketTear`, `AmountTag`, `TabEmpty` and its bare objects); Home's counter
objects are `src/features/store-owner/home-kit.tsx`; the owner awning with its bell is `OwnerAwning`
in `owner-chrome.tsx`.

### Tokens

None added. Reused: `decor.kraft` / `corkboard` / `notePaper` / `onCoin` / `string`, the booking type
tints (`booking.color.mint`, `scheduledTint`, `urgentTint`), `shape.priceTag`, `shape.parcelBox`,
`shadow.pinnedNote` / `hangingTag`. Snaps: the board's 30–34px lead and bin figures to `tallyCount`,
the shelf's free count to `creditCount`, ticket figures to `authTitle` (so ₱12,345.00 fits half a
360pt row), awning titles to `authTitle`.

### Rules the pages keep

- **The awning scrolls with the page** under `AppScreen` `inset={signInset(actor)}`; offline is an
  `OfflineStrip` under the valance. The owner bell's coin is `/notifications/unread-count`, capped 9+.
- **Banderitas** hang on Home only while `availability.is_bookable`, and in the clear lead. The door
  sign is `signFor(availability)` in both words and opens My store.
- **Every count is the server's.** A bin or yard count that did not load is "–", a tag tab's is "!".
  The requests lead counts requests (`pending_requests`), never shoppers.
- **History's day total** sums the rows' `earned.total` only when the day is complete (no next page,
  or an older day already loaded) and every row is counted; otherwise it is left off.
- **No perpetual motion**: sachet strips, slips and boards swing once (`Swing`); stamps land once;
  all still under reduced motion. Scenes, boxes, caps and stamps are hidden from TalkBack.
- **Unknown booking types** draw no cap (`isBookingType`), never a broken one.

### Shopper Bookings, Alerts and the nav dot (Half 2, 2026-11-12)

- **Shopper Bookings** opens under a teal `TabAwning` with `TagTabs` (Active carries `meta.total`;
  "!" when it did not load). An Active booking is a **line card**: the store medal, "#id · type ·
  time", a peach fee sticker, then a clothesline with one luggage tag per parcel from
  `parcel_summary` (Claimed, At store, Expired, Not yet; at most four, past that three and "+n"). The
  tag order never claims which parcel is which. The `chipFor` status tag hangs at the line's end only
  while two tags leave it room and the screen is not narrow (`useNarrow`); otherwise it drops under
  the line. The whole line is decoration: the card's label and `parcelLine` say the same in words.
  The buttons are still only the moves the server allows; with none, the card offers View details.
- **History** rows are stamped receipts (`Stamp small still`, so a list never lands four stamps):
  `ok` for Completed only, `bad` for cancelled, declined and expired, `off` for anything unknown. The
  store's `decision_reason` / `cancellation_reason` is quoted as written. The bottom is a `Valance`
  in the sheet's white.
- **Alerts** (`NotificationCenter`) is teal "Alerts" for the shopper and rust "Notifications" with
  the back disc for the owner. The All/Unread switch and "Mark all read" (online, unread > 0) sit
  under the valance. Notes group Today / Yesterday / Earlier by Manila day (`dayGroup`). A note is
  a tear-off slip: unread is pinned, tilted, on `decor.notePaper`, with NEW and an extrabold title
  (never colour alone); read lies flat on white. The family word (Booking, Payment, Parcel, Claim
  QR, Store, Update) sits over the server's title and message; the footer reads "Open booking #ref"
  when `booking_id` is set, otherwise "Open".
- **Bunting on Alerts** only when caught up: the Unread filter with nothing unread (`MailSlot
  bunting`). An empty All inbox shows the bare mail slot.
- **The shopper nav's Alerts dot** is the server's unread count, read only on the shopper tab pages
  while the app is in the foreground. The count is always in the name ("Alerts, 3 unread"); the
  peach dot is decoration and is not drawn while Alerts is the page showing.

## Store registration ("Pagtayo ng Tindahan") — 2026-11-13

The approved board `design/store-owner-canvas/redesign/store-registration.html` (round 2.3, notes
`store-registration.notes.md`, with `store-registration.states.js`) is the visual reference for the
owner's Home before approval, the registration wizard, Approved, the setup placard and the five setup
editors. The editors are the same screens My store opens (`setup/[section]`), so they share the look.
New pieces live in `src/features/store-owner/registration-kit.tsx` (`RegSign`, `RegStages`, `PreStoop`,
`ShopFront`, `ReviewFolder`, `Sampayan`, `CreditFan`, `CreditLine`, `RegaloCard`, `DocCard`) and
`setup-kit.tsx` (`Stage`, `StageSum`, `CardEdge`, `Paalala`, `Spot`, `BigDoor`, `WeekTags`, `DaySwitch`,
`TimeChip`, `ShelfUnit`, `ShopDoor`, `PayStandee`, `Drawer`, `MoneyRoute`). Behaviour is unchanged: the
application and settings hooks, idempotency keys and uncertain-result re-reads are as before.

### Tokens

None added. Reused: the owner map colours, `decor.kraft.*` / `corkboard` / `notePaper` / `string` /
`onCoin`, `accent.peach` / `amber`, `auth.ownerTint`, `booking.color.scheduled` (hold ink),
`overlay.scrim` (the kaha's compartments), `shadow.pinnedNote` / `hangingTag`, `map.layout.pinWidth`
(the owner pin, now the 64 x 84 awning-capped drop). Snaps: sign and stage-line titles to `authTitle`,
the Regalo and tag numerals to `creditCount`, the big door word to `tallyCount`, the wallet number to
`verificationCode`. `DoorSign` gains `wait` (amber Soon, In review) and `blank` (dashed, no word guessed).

### Rules the pages keep

- **Home before approval** follows `homeStateFor(GET /store-application)` under a rust `TabAwning` with
  no bell. The stoop door is Soon (dashed), Soon In review (`wait`), Sarado Not approved, or a blank
  "· · ·" while loading or for a status the app has no screen for. Leads use `LeadScene` (shop front,
  sampayan, review folder). The stage line has four stages (Details, Documents, Review, Open).
- **Welcome credits** are always the server's (`/me` before an application, `welcome_credits` on it after).
  Zero or null draws no ticket, line or Regalo card.
- **A paper is pegged only once its upload is confirmed**: faded while uploading, a red mark when the
  review rejected it. The paper just confirmed drops onto its peg once (kept under reduced motion, the
  board's one exception). Scenes and the sampayan in Home's lead are hidden from TalkBack; the words say it.
- **The wizard sign** letters the store name as it is typed (local state only). Field problems stay at
  their fields and the page scrolls to the first one; there is no toast for them. A refusal with no
  field, or an unconfirmed save, keeps its sticky notice.
- **Nothing green before handover**: approval raises banderitas in rust, peach, amber and kraft; only the
  Added stamp, the verified row and the hours BUKAS signs are green.
- **Setup editors**: each opens on a stage built live from the values being edited, with a summary line
  in the store's voice (`weekLine`, `paySummary`, `codSummary`). Save ends the page and names what it
  saves. Problems, client or 422, are a pinned **Paalala** note under the summary, one numbered row each
  with "Show me" (scrolls, moves TalkBack focus, rings the control once); an unconfirmed save is the amber
  note. The hours chips sit beside the day only from 390dp at 1x text (`CHIPS_BESIDE_DAY`).
- **No perpetual motion**: the door, tags and shelf tag swing once; COD coins slide twice; all still
  under reduced motion except the paper drop.
