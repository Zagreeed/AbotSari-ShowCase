# Shopper map and store previews

Implemented 2026-09-08 as a fixture preview; since 2026-10-09 discovery reads only
live stores from Laravel (`GET /stores`, `/stores/{store}`, `/stores/{store}/photo`).
The demo stores, demo booking API and owner simulator were removed. Sections below
that describe the original fixtures are kept as history of the visual slice.

## Visual sources and scoped exceptions

Brilliant `main.bl` was inspected directly and all three frames were exported
for visual reference:

| State    | Frame              | Measured composition                                                                                                                        |
| -------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Nearby   | `bbcd8b910f500d0b` | 390 × 844; 16-point outer gutter; translucent floating header; 226-point nearby panel; 157-point horizontal cards; 60-point teal navigation |
| Selected | `532fb22cf6d118c0` | 646-point cream sheet; 28-point top corners; 350 × 260 artwork; title, rating, address, capacity, hours, fee, actions                       |
| Expanded | `d35e07335fb92f0b` | Sheet begins at y=76; 350 × 120 artwork; two-column details; payment badges; informational booking options; fixed actions                   |

The actual storefront illustration nodes `e0857ba78d8fde32` and
`ae786ad5681034ec` were exported at 3× to
`assets/discovery/aling-nena-selected.png` and `aling-nena-expanded.png`.
They are not recreated drawings. The other demo stores use Phosphor storefront
icons, so Aling Nena’s branded artwork never labels a different store.

These user-selected frames supersede older visual restrictions and the onboarding
StyleSeed lock **only inside shopper discovery**: map blur, mint/teal navigation,
filled storefront markers, cream sheets, 28-point corners, detailed information
tiles, and pill actions are deliberate. The existing authentication token values
remain unchanged. `theme.map` centralizes reference colors, sizes, typography,
and shadow measurements; NativeWind consumes the same source. Plus Jakarta Sans
is retained even where older Brilliant text used Manrope.

Real streets-v4 geography replaces fictional mockup roads. Background, park,
building and water fills are subdued while the provider’s road/label hierarchy,
source URLs and credits remain intact. Legal attribution is placed above the
overlays, with a bundled official MapTiler logo and linked MapTiler/OpenStreetMap
credits. The source SVG and its lossless string module are both local assets.

Accessibility adaptations take precedence over literal pixels: 48-point controls,
56-point primary actions, a reachable handle with tap and accessibility actions,
accessible dismissal, text scaling, safe-area gutters and a scrolling sheet body. The selected
sheet is capped below its reference height when needed to keep its marker above
the overlays. Attribution height is measured, including wrapped large text, and
reserved in camera padding. Expanded previews retain enough map height for the
selected storefront marker and credits; the selected marker omits its redundant
slot caption. Compact or enlarged-text previews hide the header and use more
height for scrolling content. Short landscape layouts put filters in search.
The map stays mounted through nearby → selected → expanded transitions. Native
gesture/blur layering and exact proportions still require device acceptance.

## Live data and interactions

Stores come from `useLiveStores` (`GET /stores`, 5 km radius, 30 per page) and are
adapted by `storePreview`. The search area starts at the shopper's last known or
first fresh location; the default `[121.062, 14.616]` is used only without one.
A settle within 1 km keeps the area (the loaded results already cover it); further
settles search again, rounded to about 100 m. `keepPreviousData` keeps the prior
pins mounted while the next area loads, and `StoreMarker` is memoised, so markers do
not flash on pan or zoom. Glyph requests cancelled by a pan
(`stream was reset: CANCEL`) are handled silently and never reload the map.

Filters combine with OR; no filters means all states. Pins and cards receive one
collection and one selected ID. Results are within 5 km of the search area.
Distances use a foreground fix when available and otherwise explicitly say
"Distance from search area."

Store names match locally. Address search starts after 3 characters and a 350 ms
debounce. Superseded/closed/unmounted requests are aborted, and responses to
aborted requests cannot replace current results. Address requests time out after
10 seconds. Picking an address moves the camera, clears the name query, and
updates the search area. Settled user map gestures reverse-geocode the area;
programmatic camera moves for sheets do not change it. Empty results expose
filter/search reset and Return to my location (or the default area).

Discovery requests foreground permission without waiting to display the map.
One balanced-accuracy fix is obtained through a temporary watch, removed after
the fix, failure, 12-second GPS timeout, backgrounding, or unmount. No background
permission, service, persistence, or tracking is used. Locate me retries the fix
and recenters; denial and disabled GPS leave search browsing in the default area.

Pins/cards select the same store. The accessible handle and upward sheet gestures
expand it. Android Back unwinds expanded → selected → nearby. A downward drag can
pass through preview to dismissal in one gesture. The arrow returns to the map
focused on that store after the exit animation. Book this store checks live
availability and opens the five-step wizard. Payment and booking tiles are
information only. Home restores discovery; Bookings, Alerts and the bell
explain their unavailable status. Profile presents the signed-in account and the
existing logout action.

## Native configuration and development build

### Map UI refinement — 2026-09-09

The user's `search-bar-design.png` supersedes the original oversized discovery
header: one 48-point search row holds the AbotSari logo, input, and search/filter
control; the availability filter hangs below it as two door tags. Since 2026-10-14
availability is binary (`is_bookable`): Bukas (Available) is green and Sarado
(Unavailable) red across tags, stalls and pin badges; there is no Busy or Full.
The pin stands (`pinOffset` puts its tip on the coordinate) and the location dot
lies flat on a peach mat, drawn first so pins stand above it.
Attribution uses one continuous compact frosted pill (`map.color.glass` with a
`map.color.border` hairline, matching the nearby panel), aligned left, with linked
credits in `map.color.label` and the official logo. Its 48-point touch regions remain
usable; the visible pill is only 24 points tall at the default text size.

Store markers are pins (2026-09-23): one SVG teardrop path, head and tail together, in
the availability fill with a continuous white `map.layout.markerStroke` outline, a
storefront icon and a glyph badge (check, clock, cross) so status never rests on colour
alone. The `Marker` is anchored at `bottom`, so the tail's tip is the store's coordinate.
The selected pin grows to `map.layout.markerSelectedSize`, sits in a soft teal
`map.color.halo` and names the store above itself in a teal chip.
Pins follow the zoom (2026-10-14): the marker sizes are the close-up size, and
`markerScale` scales the pin down about its tip as the shopper zooms out (0.55 at zoom
12, 0.85 at the default 15.5, 1 at 18; the selected pin stops at 0.85). The zoom is a
Reanimated shared value written from `onRegionIsChanging`, so pinching never re-renders
or flashes a marker. The native press area keeps the unscaled size.

Nearby stores use a panel of `map.layout.nearbyHeight` (232) holding claim-ticket
cards of `map.layout.cardWidth` (232): store and rating above a dashed perforation,
price and availability below it. Its heading toggles a
48-point collapsed control; pin selection, filters, and reopening remain available.
Text scaling and short screens adapt these measurements.

Store selection opens a 380-point preview (plus bottom inset, capped to the
available height). One full-height sheet stays mounted; a UI-thread translation
reveals the existing content. Both states use the same 350 × 120 artwork, and
neither Full details nor the bottom Collapse button is rendered. The handle's
tap and screen-reader actions remain as alternatives to dragging. The close
button has been removed at the user's request. Swipe, Android Back, return-to-map,
and the handle's accessible dismissal action remain available.

The pan gesture covers the whole sheet. Expanded content scrolls normally;
downward movement at the content's top transfers to sheet dragging. The handle
and footer can drag even when content is scrolled. Releases use position and
velocity to settle at preview, expanded, or closed. Exit completion removes the
selection; cancellation returns to the current position's state. Reduced motion
uses immediate state changes. No new dependency or backend/API change is needed.

Native visual and frame-rate acceptance remains pending: no Android SDK, emulator,
or connected device is available in this workspace session. Recheck scroll-to-drag
handoff, reversals, full downward dismissal, short landscape, large text, and
reduced motion in the development build.

Verification for this refinement: TypeScript and changed-file formatting pass;
76 Jest tests across 23 suites pass, including continuously mounted details,
whole-sheet drag settlement, nearby collapse/reopen, Back order, and deferred
unmount after animation completion. Current discovery UI files pass uncached
ESLint; existing Jest mock `require()` imports retain two lint warnings when the
test files are checked directly. The scoped Impeccable detector reports no findings.
The Android development Metro export is generated in
`.expo/map-ui-refinement-export`; this is bundle verification, not an APK/device run.

Follow-up refinement: the search/filter group has no shared shadow or background.
Status chips use a single tinted surface with smaller padding and dots; selected
chips retain a colored outline. The tab's selected tint is limited to the icon's
44 × 28-point capsule, with its label below and full-sized touch area preserved.
Collapsed nearby stores become an opaque, centered `Nearby stores · count`
control with storefront and upward-chevron icons, separated from the tab bar by
8 points. Expanded nearby content retains its scrolling cards.

Pinned additions: `@maplibre/maplibre-react-native` **11.3.10**,
`expo-location` **57.0.16**, `expo-blur` **57.0.2**. Expo SDK **57** and React
Native **0.86.3** are retained. MapLibre uses the v11 named `Map`, `Camera`, and
`Marker` APIs, `center`/`zoom`, `easeTo`, and `event.nativeEvent`.

`app.json` enables the MapLibre and foreground-only location plugins. Android
uses `androidView="texture"`. Both floating surfaces share a `BlurTargetView`;
`dimezisBlurViewSdk31Plus` blurs on Android 12+ and falls back to translucency on
older Android versions. Native pixels must be checked in the APK.

The Expo splash plugin supplies `assets/abotsari-logo-mobile.png` explicitly.
Expo's Android splash theme always references `drawable/splashscreen_logo`; a
background-color-only plugin entry does not generate that drawable and causes
`:app:processDebugResources` to fail during EAS builds.

Set `EXPO_PUBLIC_MAPTILER_API_KEY` in `apps/mobile/.env.local`. Configuration reads
the direct Expo-supported `process.env.EXPO_PUBLIC_MAPTILER_API_KEY` expression
only when used. Missing configuration does not throw during route imports.
The key is a public client key bundled into the app. No extra mapping credential
is required. EAS cloud builds must receive the same public value through the
development EAS environment; `.env.local` is ignored and is not an EAS secret
transport. Metro reads the existing local file for connected development sessions.

From `apps/mobile`:

```powershell
npm.cmd ci
npx.cmd eas-cli@latest build --profile development --platform android
# Install the internal development APK, then:
npm.cmd start -- --clear
# Or launch the connected device/emulator:
npm.cmd run android
```

The `development` EAS profile explicitly produces an APK. Rebuild after native
package/plugin changes; use Metro for subsequent JavaScript/UI updates. No EAS
build was submitted by this implementation task.

## Other native packages needing the same rebuild

`lottie-react-native` (booking confirmation motion) was added after the map and
carries native code, so an APK built before it cannot render the animation no
matter how many times Metro reloads. It follows the same lazy-boundary rule as
the map: `src/features/booking/booking-celebration.tsx` defers the require until
after the route transition and falls back to a static success mark when the
module is missing or the native view fails, so the confirmation screen stays
complete on an older development APK. Rebuild to see the animation.

After a failed build that reported a missing `drawable/splashscreen_logo`, use a
fresh EAS job and discard the prior native cache:

```powershell
npx.cmd eas-cli@latest build --profile development --platform android --clear-cache
```

A failed Gradle job cannot continue from its last task. EAS retains the managed
Android keystore, so do not generate or upload a different key for this rebuild.

`start`, `android`, and `ios` now select the development client. The explicit
`start:go`, `android:go`, and `ios:go` scripts retain Expo Go access for supported
non-map screens. Discovery in Expo Go explains the required development build.
`MapBoundary` delays native module evaluation until runtime/config checks pass;
native import/render failures and style/tile failures offer retry. An import retry
creates a fresh lazy loader, so it is not stuck on a rejected module promise.

## Verification and remaining device findings

Completed on 2026-09-09:

- TypeScript: `npm.cmd run typecheck` passed.
- ESLint: `npm.cmd run lint` passed with no warnings.
- Formatting: `npm.cmd run format:check` passed. Existing files needed only
  CRLF-to-LF normalization; their code content is unchanged.
- Full Jest suite: `npm.cmd test -- --runInBand` passed **73 tests in 22 suites**.
  Two existing auth assertions were updated to the already-shipped registration
  label and phone-number format; authentication UI and validation did not change.
- Generated API: `npm.cmd run api:check` passed after regenerating checkout line
  endings; neither generated type content nor OpenAPI changed.
- Expo compatibility: `npx.cmd expo install --check` passed.
- Expo Doctor: **21/21 checks** passed.
- Expo Android prebuild passed and generated `splashscreen_logo.png` in all five
  Android density directories from the configured AbotSari splash image.
- Metro Android development export passed, including MapLibre and both
  illustrations (`npx.cmd expo export --platform android --dev --output-dir
.expo/map-development-export`).
- Impeccable scoped detector: no findings in the discovery screen and sheet.

Tests exercise real route imports, missing map configuration, Expo Go and native
module failure, role protection, filtered pin/card selection, Back/sheet states,
deferred actions, search cancellation/timeouts, location failures/watch cleanup,
and the v11 map adapter against a mocked native bridge. They do not prove a native
binary is crash-free.

Visual QA not available in this environment. Implementation requires manual
device/emulator review before merge. Brilliant frame exports were visually
inspected; no rendered Android implementation screenshot is claimed. Android SDK,
emulator, and connected device were unavailable. Device findings are **pending**:

- First launch, map/tile loading, recovery after offline/invalid-key/native failure.
- Permission grant, denial, approximate location, disabled GPS, timeout, background,
  resume, recenter; no fabricated location marker.
- Store-name/address search, superseded requests, address selection, reverse area
  label, empty results, reset and Return to my location.
- All availability combinations and each store; synchronized pin/card selection.
- Selected and expanded artwork/layout against the three Brilliant IDs; texture
  rendering and blur composition; attribution visible above every overlay.
- Whole-sheet gestures, scrolling-to-drag handoff, interrupted/reversed drags,
  continuous dismissal, Back order, fixed actions, nearby collapse/reopen, keyboard.
- Home, deferred destinations, account panel/logout, restored sessions and role links.
- TalkBack reading/focus, 200% text, 320/390/430-point widths, landscape, system
  insets and reduced motion. Check that no action or final content is covered.

## References

- [MapLibre Expo setup](https://maplibre.org/maplibre-react-native/docs/setup/expo/)
- [MapLibre v11 migration](https://maplibre.org/maplibre-react-native/docs/setup/migrations/v11/)
- [Expo SDK 57 blur](https://docs.expo.dev/versions/v57.0.0/sdk/blur-view/)
- [MapTiler attribution](https://docs.maptiler.com/guides/map-design/attribution/add-attribution/)
- [Worklets Jest resolver](https://docs.swmansion.com/react-native-worklets/docs/guides/testing/)
