# AbotSari Frontend UI Agent Guide

## Scope

This guide governs agents designing Brilliant screens or implementing future Expo components for the Online Shopper and Sari-Sari Store Owner mobile experiences. It does not authorize an Administrator UI, Expo scaffolding, new dependencies, or changes to backend behavior.

The visual contract is [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md). Android is the first release target; components should remain portable to iOS through Expo. English is the first copy language, but layouts and component APIs must remain localization-ready. Tablets and dark mode are deferred.

## Required reading and source precedence

Before UI work, read:

1. `apps/mobile/DESIGN_SYSTEM.md` in full.
2. This guide in full.
3. `knowledge/01-product/ABOTSARI_APP_SPECIFICATION.md` and the relevant section of `apps/backend/ABOTSARI_UI_PAGES_AND_NOTIFICATION_SPECIFICATION.md`.
4. The relevant route, Form Request, API Resource, policy/action, Pest feature tests, and `contracts/openapi.json` operation for any implemented workflow.
5. The relevant final/canonical Brilliant frame in `main.bl` and its disposition in `apps/backend/ABOTSARI_UI_DESIGN_COVERAGE_AUDIT_AND_TASK_TRACKER.md`.

Apply this precedence when sources disagree:

1. Laravel code, Pest tests, migrations, and OpenAPI define behavior.
2. Final Brilliant frames define visual intent.
3. `DESIGN_SYSTEM.md` defines implementation tokens.
4. Previous-version, redesign, superseded, duplicate, and legacy frames are historical only.

Never infer executable behavior from a mockup. If the contract and executable sources disagree, stop UI implementation at that boundary, document the mismatch, and resolve it in the authoritative source before presenting a state as real.

## Required workflow

Use this sequence for every screen, flow, or reusable component:

1. Run a scoped Graphify query describing the screen, actor, API operation, and state transition. Use the result for navigation, then verify conclusions in source code, tests, migrations, configuration, or the OpenAPI contract.
2. Inspect only the relevant final/canonical Brilliant boards and frames. Do not use a previous-version screen as an implementation reference.
3. State the actor, user goal, entry condition, authoritative data, success result, non-success states, and recovery path.
4. Reuse an existing primitive or pattern before creating a new component. Extend a shared primitive through explicit variants when semantics match.
5. Apply semantic typography, color, spacing, radius, elevation, icon, and motion tokens from `DESIGN_SYSTEM.md`.
6. Implement accessibility: scaling, wrapping, targets, roles, names, states, focus, announcements, contrast, and reduced motion.
7. Render on target phone sizes and visually inspect actual pixels, including state variants, keyboard, safe areas, long copy, and 200% text scaling. Fix and render again until the screen passes.

For API-backed work, build UI from the generated contract and actual resource shape. A design may describe a field conceptually; it does not authorize a client-only field or transition.

## Actor boundaries

### Shopper

Shopper primary actions use `color.action.shopper`. Optimize for confident discovery, understandable fees, reliable booking status, safe payment submission, and clear claim recovery. Shopper navigation is Home, Bookings, Alerts, and Profile; History is nested under Bookings.

### Store Owner

Store Owner primary actions use `color.action.owner`, not the lighter brand orange. Use the 15/22 Owner body role (`type.bodyOwner`, the owner mocks' body size), 56-high critical actions, visible icon-plus-label controls, and one operational task per screen. Make financial exposure, capacity, custody, and release consequences explicit.

### Administrator

Do not design or implement Administrator screens, navigation, deep links, or a hidden admin mode. Administrator operations are an authorized REST API surface only. A future web client requires explicit new scope.

## Non-negotiable implementation rules

Do not:

- Put raw color values in a component or screen; use semantic theme tokens.
- Add arbitrary spacing, radii, elevation, icon sizes, or one-off text styles.
- Mix icon libraries, use emoji as structural icons, or use unlabeled critical Store Owner icons.
- Invent business states, enum labels, deadlines, eligibility, totals, permissions, or state transitions.
- Treat mock copy, a local timer, cached data, a push message, or a wallet screenshot as proof of server success.
- Expose public or guessed URLs for private store documents, receipt images, proof-of-receipt images, payment QR images, or dispute evidence. Load private files only through authorized backend endpoints and short-lived access supplied by the contract.
- Generate QR validity, tokens, expiry authority, or claim success in the client. Render only server-issued credentials and refresh authoritative status.
- Automatically repeat a financial, booking, receipt, custody, reimbursement, QR, or parcel-release mutation after timeout or connection loss. An unknown result requires status lookup before another submission.
- Discard form input after validation, network, upload, or server failure.
- Use color as the only status signal, hint-only field labels, disabled font scaling, or truncation of critical text.
- Invent routing, server-state, form, validation, or testing dependencies before Expo scaffolding.

Centralize mappings between backend enum values and UI label, icon, tone, and recovery action. Unknown enum values must render a safe neutral fallback and trigger diagnostics; they must not silently map to success.

### Validation and required fields

A screen whose primary action sits in a fixed footer cannot report a problem by writing it into
the scroll region. The person pressing that button is at the bottom of the page; the message is at
the top. Both of the reported defects in this class were exactly that.

When a local validation check stops an action:

- Raise the app-wide notice — `warn(message, { sticky: true, action })` from
  `src/stores/alert-store.ts`. It is a centred modal over a scrim (`AlertToast`), and `sticky`
  keeps it there until the person answers it rather than removing it after `motion.toast`.
- Give it an `action` whenever there is a control to return to: `{ label: 'Take me there',
  onPress }` dismisses the notice and scrolls or focuses that control. The X, the scrim and
  Android back all still close it — waiting for someone is never the same as trapping them.
- Keep the message at the control as well, through `FormField`'s error or an `InlineNotice`. That
  is what the person reads while correcting it, and the modal must never be the only copy.
- Do not also write it into the page-level `Notice` when the control already shows it: the same
  sentence twice on one screen is not twice as clear. Reserve the page notice for a problem that
  belongs to the step rather than to a field.
- **Name the record.** "Choose how parcel 2's COD will be funded," not "a field is required."
  With five parcels a generic message does not say which group is still open.

Server results never use this channel. A notice that one press removes must not be the only
account of what the server did — those belong in `Notice`, `InlineNotice` or the shared `Recovery`
section, which persist.

### Text is measured before it is drawn

React Native does not shrink a string that is wider than its column. It wraps it, and **when a
single word is wider than the column it breaks that word in half** — `Received` renders as
`Receive` over `d`. Whether a string fits is arithmetic, and it is checked, not eyeballed:

- Every string the app draws has an entry in `apps/mobile/__tests__/text-fits.test.ts`, or a
  logged exemption in `__tests__/text-budgets.json`. `npm run text:check` finds the ones that do
  not, and a `PostToolUse` hook runs it on every edited file. A string with no entry is not
  finished.
- A budget is the screen width minus every piece of chrome sharing the row — gutters, each
  surface's padding, icons, nodes, selection columns, and every `gap-*` between them. Write the
  subtraction in the comment; a budget with no derivation is a guess.
- Measure the classes the component renders, through `resolve()` in `scripts/measure-text.js`, not
  a role name. `text-body-shopper` carries the size and a neighbouring `font-jakarta-semibold`
  carries the weight; reading the token alone measures SemiBold as Regular.
- A string's longest word must fit the budget, not merely its line count. A line-count budget
  cannot see a mid-word break.
- A two-column primitive has a width floor. `Line`'s default form needs `budget.detailRow` (296 at
  360pt); nested in anything narrower it uses `variant="compact"`.

`app-text.tsx` reports a real mid-word break to the console in development, which is the half
static measurement cannot cover: server text, translations and 200% font scaling. Walk a changed
screen and watch Metro.

The `text-fit-check` skill is this procedure as a runnable checklist.

## Standard state catalogue

These states come from the final UI-P0-07/CMP-13 Brilliant catalogue and apply to both actors.

| State | Required presentation | Required recovery |
| --- | --- | --- |
| Empty | Explain what is absent and whether it is expected | Relevant primary action, filter reset, or safe navigation |
| Loading / skeleton | Stable layout, busy semantics, no false data | Wait; cancel only when cancellation is safe |
| Inline error | Message beside the affected field/control; preserve input | Correction guidance and resubmit |
| Full-page error | Plain-language cause when known; never imply success | Retry plus return to a safe page |
| Offline cached | Offline label, last-known freshness, read-only distinction | Reconnect/refresh and safe cached navigation |
| Retry | State whether the previous operation definitely failed | Explicit retry only when duplication is safe |
| Unknown result | Explain that the server result is not yet known; block duplicates | Refresh authoritative status, then expose an allowed next action |

Every non-success state needs a recovery path. If there is no immediate recovery, say what will update the state and provide a safe exit or support route.

For payments, receipts, booking acceptance/activation, COD settlement, Deferred COD reimbursement, parcel receipt, QR verification, and parcel release, uncertain completion always routes to an authoritative-status refresh. Never convert a timeout into a failure or success guess. Preserve entered values and uploaded-file metadata until the server has returned a definitive result or the user explicitly discards them.

## Component behavior

### Props and variants

Component props express semantics, not styling escape hatches. Prefer props such as `actor`, `status`, `size`, `emphasis`, `loading`, `disabled`, `error`, and `onRetry`. Do not expose arbitrary color, margin, font-size, or icon-library props in product components.

Every interactive component defines:

- Default, pressed/focused, loading, disabled, and error behavior where relevant.
- A stable layout across interaction states.
- Accessibility role, label, value/state, and optional hint.
- Long-copy and 200% font-scaling behavior.
- Reduced-motion behavior.
- Safe duplicate-submit behavior.

### Forms and uploads

Use persistent labels and inline validation. Keep the user's text, selection, and preview after failure. Show upload progress, accepted formats from the API, cancellation where safe, and a retry that does not duplicate a completed upload. Private media previews must use authenticated access and must not log URLs or secrets.

### Lists and server state

Render loading, empty, populated, refreshing, pagination, offline-cached, and error states. Keep current data visible during a safe refresh. Do not clear a list merely because refresh failed. Announce meaningful count or status changes without moving focus unexpectedly.

### Financial and custody actions

Display the exact affected booking/parcel, amount and allocation, consequence, and server-backed status. Require confirmation for irreversible or high-risk actions. Separate platform/service revenue from held, reimbursed, refunded, or courier-bound money. Do not hide COD Cash-Conversion Fee inside another line item.

### QR display and scanning

QR display shows server-issued purpose, expiry, reference, and status. Scanner outcomes include permission denied, invalid, expired, used, wrong store/state, reimbursement blocked, offline, and server unavailable. A successful decode is not a successful verification; only the backend result enables release.

## Copy rules

- Use short, concrete, casual-but-polite English and direct verbs.
- Name the record or action: “Refresh booking status,” not “Try again,” when specificity improves recovery.
- Explain consequences before destructive, financial, or custody confirmation.
- Keep copy localization-ready: no string concatenation, fixed-width labels, embedded layout characters, or assumptions about word order.
- Format dates, time zones, currency, pluralization, and names through centralized locale-aware utilities when the app exists.
- Do not expose internal enum names, stack traces, storage paths, secret identifiers, or raw API error payloads.

## New-screen checklist

- [ ] Requirement ID, actor, user goal, entry condition, and authoritative completion condition are recorded.
- [ ] Relevant product specification, OpenAPI operation, Laravel source/tests, and canonical Brilliant frame were inspected.
- [ ] Shopper or Store Owner accent is correct; no Administrator UI was introduced.
- [ ] Screen uses the shared shell, existing primitives, and semantic tokens without raw values.
- [ ] Loading, empty, inline-error, full-page-error, offline-cached, retry, unknown-result, and relevant terminal states are designed.
- [ ] Every non-success state has a recovery path and failed forms retain input.
- [ ] Uncertain payment, receipt, booking, QR, reimbursement, custody, or release state refreshes authoritative status before resubmission.
- [ ] Primary action and destructive/financial consequences are explicit; critical Owner actions use icon plus label.
- [ ] Content clears safe areas, fixed navigation, and the keyboard in portrait and landscape.
- [ ] Small (320–359), standard (360–419), and large compact (420–599) phone widths were reviewed.
- [ ] Copy wraps, is localization-ready, and remains usable at 200% text scaling.
- [ ] Screen-reader order, focus behavior, labels, announcements, target sizes, and non-color status cues were reviewed.
- [ ] Reduced motion was reviewed; no dark or tablet UI was invented.
- [ ] Actual rendered screenshots were inspected for the normal and risk-critical states.
- [ ] Every string added or reworded has a measured width budget; `npm run text:check` is clear and
      the debt count did not rise.
- [ ] A validation failure raised from a fixed footer raises the sticky notice and keeps its
      message at the control.

## Expo-component checklist

- [ ] Component purpose and owning primitive are clear; duplication was avoided.
- [ ] Props are typed and semantic, with supported variants documented.
- [ ] Default, pressed/focused, loading, disabled, error, and success/terminal behavior are implemented where relevant.
- [ ] Loading and disabled states block duplicate press handlers and expose native accessibility state.
- [ ] Accessibility role, label, value/state, hint, focus order, and live announcement behavior are appropriate.
- [ ] `allowFontScaling` remains enabled; labels and values wrap and work through 200% scaling.
- [ ] Touch area is at least 48 by 48; primary and critical Owner actions are at least 56 high.
- [ ] Copy is passed as complete localization-ready messages; no sentence fragments are concatenated.
- [ ] Semantic tokens control color, typography, spacing, radius, elevation, icons, and motion.
- [ ] Reduced-motion mode removes non-essential movement and shimmer.
- [ ] Safe-area and keyboard behavior are owned at the correct component/screen boundary without double insets.
- [ ] Async operations distinguish definitive failure from unknown result and refresh server status before retrying sensitive mutations.
- [ ] Private files use authorized backend access; QR credentials and validity originate on the server.
- [ ] Rendered screenshots were reviewed on Android at small and standard widths, plus the relevant large/landscape state.
- [ ] Tests cover semantics and behavior appropriate to the future repository's selected testing stack.
- [ ] Every drawn label has a width budget, and its longest word fits that budget.

## Approved implementation stack and state ownership

The mobile foundation uses Expo SDK 57, React Native, strict TypeScript, Expo Router, NativeWind v4 with Tailwind CSS v3, and Phosphor React Native. Plus Jakarta Sans 400, 500, 600, and 700 are bundled through Expo Font. Gesture Handler, Reanimated, Safe Area Context, Screens, and Worklets provide the retained SDK-native base. Use development builds for native capabilities; Expo Go is not the release runtime.

TanStack Query owns remote/server state. Its connectivity follows NetInfo, its focus follows AppState, query retries are bounded, and mutations are never retried automatically. Do not persist the global Query cache. A future feature may selectively persist non-sensitive, read-only server data only when it also defines freshness metadata and an explicit offline presentation.

Zustand owns local UI state and explicitly safe persisted preferences only. AsyncStorage may store those preferences, but never Sanctum tokens, passwords, OTPs, QR credentials, private file URLs, payment evidence, or other credentials. Sanctum bearer tokens belong only in Expo SecureStore.

Use React Hook Form with Zod and `@hookform/resolvers` for non-trivial forms. Use i18next and react-i18next for complete localization-ready messages; English is the only seeded locale and the fallback language. Use `openapi-typescript` to generate `src/generated/api.ts` from `contracts/openapi.json` and `openapi-fetch` for the shared typed client. Never manually edit generated API types.

Jest 29 through `jest-expo` and React Native Testing Library are the approved component and integration test stack. Do not add `react-test-renderer` directly. ESLint, Prettier, and the Tailwind class-sorting plugin define code and class formatting.

MapLibre, foreground location and blur are authorized in the development-only shopper discovery slice described below. The image picker serves payment proofs and store documents, and `expo-camera` (2026-10-05) serves the Store Owner QR scanner only, behind a native-module check. `expo-notifications` (2026-10-13) receives FCM pushes on Android through the native FCM token, behind a native-module check in `src/features/notifications/use-push.ts`; a push only triggers a re-read and is never proof of a transition. Client QR generation remains deferred. MapLibre and Android remote-notification work require development builds rather than Expo Go.


## Completion gate

Before handing off UI work, confirm that the rendered artifact matches the source precedence, both mobile actors are supported where the pattern is shared, all relevant states recover safely, and no API behavior or package choice was invented. A frame or component is not complete merely because its populated success state looks polished.

## Approved welcome/auth implementation ? 2026-09-05

The user explicitly selected the two **Previous Version** welcome/role frames plus
the Final sign-in, registration, and email-verification frames. For this slice,
those references override the historical-frame restriction above. This is a scoped
exception, not a change to reference precedence elsewhere.

The implementation uses NativeWind v4 className utilities, the bare full-colour mark on the
solid cream canvas (2026-09-23; the pattern artwork and role overlays are retired, see
DESIGN_SYSTEM.md), Plus Jakarta Sans, accessible actor actions, and responsive native
controls. Static styles belong in classes; inline styles are limited to runtime
safe-area/layout values and required native props. Theme values live in
src/theme/tokens.json and are shared by Tailwind and native props.

Welcome leads to a full-page role picker, then role-specific sign-in. Both roles
sign in with email using the existing backend. Registration issues a secure session
and leads to email verification; successful verification opens the appropriate
empty home. Each home has exactly one Log out button. Server-returned roles determine
routing, including when a user chose a different role at sign-in.

Legal documents and authenticated email changes are still deferred; sign up says the
Terms "aren't published yet". Password recovery (forgot, reset sent, reset) and store
onboarding are built (2026-10-13 and 2026-10-02): see "Account access" in
DESIGN_SYSTEM.md. Do not add fake success handlers or promise role switching in
Settings. Do not persist tokens, passwords, codes, or private server state in AsyncStorage.

## Approved shopper discovery implementation — 2026-09-08

The user selected Brilliant frames `bbcd8b910f500d0b`, `532fb22cf6d118c0` and
`d35e07335fb92f0b`. These exact frames override older visual restrictions and the
onboarding StyleSeed lock for this slice. No Figma conversion or StyleSeed redesign
applies. See [MAP_IMPLEMENTATION.md](./MAP_IMPLEMENTATION.md) for inspection and
export provenance, accessibility adaptations and the device checklist.

The dedicated `src/features/discovery` owns internal store-preview, coordinate and
discovery-state types. Development fixtures never extend generated API resources
or introduce backend availability rules. No booking, payment, directions,
background tracking, offline downloads or seeds belong in discovery. The app ships no
sample stores, sample bookings or owner simulator: every store, booking and owner
decision on screen comes from the API.

Use the v11 named MapLibre APIs behind the lazy runtime/configuration boundary.
Never add top-level native map evaluation to an Expo route or eager credential
validation. Missing configuration and Expo Go must preserve authentication and
provide recovery. Use foreground-only location with cancellation and watch cleanup.
MapLibre and the two floating blur surfaces share Android texture rendering and a
BlurTargetView. Keep attribution visible and inspect native layering in the APK.

Shopper logout is now in the Profile account panel during development. Store Owner
logout is on the My store page (2026-10-01); the owner Home no longer carries it. Preserve server-role redirects,
session restoration, email verification and the existing authentication design.
