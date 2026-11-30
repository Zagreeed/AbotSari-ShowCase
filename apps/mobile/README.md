# AbotSari Mobile

Android-first Expo SDK 57 app with authentication and development-only shopper map discovery. Store Owner home remains the foundation placeholder.

## Requirements

- Node 24 and npm 11
- Android Studio/emulator or an Android device
- An EAS Android development APK for MapLibre discovery; Expo Go supports non-map screens only

## Setup

```powershell
npm.cmd ci
Copy-Item .env.example .env.local
```

Set `EXPO_PUBLIC_API_BASE_URL` to an absolute URL ending in `/api/v1`. The URL must be reachable from the emulator or device. Android Emulator commonly reaches a backend on the host at `http://10.0.2.2:<port>/api/v1`; a physical device normally needs the host machine's LAN address.

Restart Metro after changing the URL: `npm.cmd start -- --clear`. Run the local Laravel server with `php artisan serve --host=0.0.0.0 --port=8080` from `apps/backend` and connect the phone to the same Wi-Fi. Update the URL if the computer's LAN address changes.

Missing or invalid configuration does not prevent routes from loading. Requests display a configuration error; a saved session offers retry or sign out. No fallback server receives credentials.

Only `.env.example` is committed. Never put credentials, Sanctum tokens, private media URLs, or payment/QR evidence in an Expo public environment variable.

## Development

```powershell
npm.cmd start
npm.cmd run android
```

These commands target the development client. Install the EAS development APK before opening Metro. MapLibre cannot run in Expo Go.

### Rebuild after adding native libraries

`npm.cmd start` starts Metro; it does not rebuild or replace the development APK.
Booking uses native date/time selection, clipboard and image selection. An APK
built before these dependencies were added does not contain `RNCDatePicker`,
`RNCTimePicker`, `ExpoClipboard` or `ExponentImagePicker`. Missing native modules
can cause misleading Expo Router ?missing default export? warnings when a route's
imports fail. The booking routes already have valid default exports.

From `apps/mobile`, build a new APK:

```powershell
npx.cmd eas-cli@latest build --profile development --platform android
```

**Install the resulting APK on the phone**, open that updated development app,
then restart Metro and reconnect:

```powershell
npm.cmd start -- --clear
```

Installing npm packages, restarting Metro, clearing its cache or downloading a
JavaScript update cannot add native modules to an existing APK. Booking native
packages now load only when requested and check their native modules first, so
older builds can open the booking routes and explain when an update is required.
Date/time selection and proof selection still require the rebuilt APK. Missing
clipboard support does not block reference-only payment or manual account copying.

The explicit development-client aliases are also available:

```powershell
npm.cmd run start:dev-client
npm.cmd run android:dev-client
```

Create the development build without committing native directories:

```powershell
npx.cmd eas-cli@latest build --profile development --platform android
```

If an earlier build failed with a missing `drawable/splashscreen_logo`, update to
the current `app.json` and start a fresh build without the stale native cache:

```powershell
npx.cmd eas-cli@latest build --profile development --platform android --clear-cache
```

EAS cannot resume a failed Gradle job in place; the new build reuses the Android
keystore already generated for this project.

The EAS configuration also provides an internal `preview` profile and a `production` profile. This repository does not submit or trigger builds automatically.

For supported non-map screens, use `npm.cmd run start:go` or `npm.cmd run android:go`.
Discovery shows a development-build explanation in Expo Go.

### Android Back navigation

`android.predictiveBackGestureEnabled` is explicitly `false`. Booking uses
focused React Native Back handlers to return through wizard steps before
leaving the route. This native compatibility setting disables predictive back
animations while retaining Android edge-swipe and navigation-button Back.

**A new development APK is required after changing this setting.** Build and
install it using the development build command above, then reconnect to Metro.
Reloading JavaScript or clearing Metro's cache cannot change the installed
Android manifest. Install over the existing app with the same signing key to
retain its data.

Before and after installing the APK, check the following on the affected phone:

- Record the phone model, Android version and APK build ID. Compare the
  top-left arrow with Android's edge swipe and navigation-bar Back button.
- Open a store booking from Home. Back should move through review, payment,
  parcel details (including the previous parcel), parcel count and booking type,
  then return to the previous route. Editing from review returns to review.
- Reopen the booking and verify its saved draft. Open booking details from the
  bookings list and return. Repeat with a cold booking deep link.
- Test Back while a keyboard or native dialog is open, during submission,
  after background/resume and after canceling a swipe. A canceled gesture
  must leave the current step intact. Submission must not be interrupted.
- Home and email verification retain their existing root exit behavior.

When Android platform-tools and USB debugging are available, capture a log
before reproducing the problem (stop with Ctrl+C afterward):

```powershell
adb devices
adb logcat -v threadtime > .expo/android-back-device.log
```

Inspect activity transitions and `AndroidRuntime`, `ReactNativeJS`, or native
fatal errors around the gesture. Returning to the launcher without a message
does not establish a crash. Keep logs local and remove credentials or personal
data before sharing them. Jest dispatch coverage and a successful JS export do
not verify gesture delivery or the native manifest in the installed APK.

## Shopper store discovery

The verified shopper home opens a real MapLibre streets-v4 map in development.
Set `EXPO_PUBLIC_MAPTILER_API_KEY` in `.env.local` alongside the API base URL.
The existing public MapTiler key supports both tiles and geocoding; no additional
mapping credential is required. Restart Metro after environment changes. Make
the public key available in the EAS development environment when cloud bundling;
ignored `.env.local` is not uploaded automatically.

Discovery shows only live stores from `GET /stores`; the app ships no sample
stores, bookings or owner simulator. The map and the store search wait for the
first location answer (the last known position when location is already allowed,
otherwise one fresh fix, at most about four seconds), so a located shopper opens
on their own area. The Quezon City default area is used only when location is
denied, disabled or unavailable. A map settle within 1 km of the searched area
reuses the loaded 5 km results; further moves search again, rounded to about
100 m, and the previous pins stay on the map until the new page lands. Long
camera moves jump instead of easing across provinces. **Return to my location**
(or **Return to default area** without a fix) clears search and filters.

The store sheet shows the store's administrator-approved storefront photo from
`GET /stores/{store}/photo` when `has_photo` is true, the owner's description,
today's and the week's hours, fees, payment methods and COD terms. The same photo
appears on nearby cards, the booking wizard's store card, the Bookings list and
the booking status page, falling back to the storefront or booking-type icon.
Bookings run end to end against Laravel: test the owner side on a Store Owner
account (`php artisan bookings:dev-seed <owner-email>` fills every state).

See [MAP_IMPLEMENTATION.md](./MAP_IMPLEMENTATION.md) for Brilliant frame IDs,
exported artwork, scoped visual exceptions, exact dependency versions, permission
boundaries, native build instructions, completed checks and the pending device pass.

## Store registration on a local backend

- **Email codes.** Sign-up email codes are queued notifications. Locally, set `QUEUE_CONNECTION=sync` in `apps/backend/.env` or run `php artisan queue:work`. With `MAIL_MAILER=log`, the codes land in `storage/logs`.
- **Document photos.** Uploads work with `PRIVATE_FILES_DISK=local`; Cloudinary isn't needed. PHP's GD extension needs WebP support.
- **PHP limits.** The API accepts photos up to 5 MB, and the PHP defaults (2 MB) are lower. In the serving `php.ini` (Herd: `~/.config/herd/bin/php84/php.ini`), set `upload_max_filesize = 10M`, `post_max_size = 12M` and `memory_limit = 256M`, then restart the server.
- **Review.** There is no administrator UI. Run `php artisan admin:provision` once, then use `php artisan store:dev-approve owner@example.com` after the owner submits. It approves the application and activates the listing. Pass `--changes="reason"` or `--reject="reason"` to test the other Home states.

## API contract

The Laravel-generated contract at `../../contracts/openapi.json` owns the public API shape.

```powershell
npm.cmd run api:generate
npm.cmd run api:check
```

`src/generated/api.ts` is generated and must not be edited manually. `src/lib/api-client.ts` exports the typed `openapi-fetch` client and generated `paths`/`components` types. The client is created lazily on the first request; its bearer token is read from SecureStore for each request.

## Quality checks

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run format:check
npm.cmd test -- --runInBand
npx.cmd expo install --check
npm.cmd run doctor
npx.cmd expo export --platform android
npx.cmd eas-cli@latest project:info
```

Tests cover environment validation, SecureStore token operations, English locale fallback, Query retry/connectivity behavior, Zod-backed React Hook Form validation, root rendering, NativeWind, Phosphor, and Expo Router integration.

## State and security boundaries

- TanStack Query owns remote/server state. Query retries are bounded; mutations are not retried automatically.
- The global Query cache is not persisted. Future slices may persist only non-sensitive, read-only data with explicit freshness metadata.
- Zustand owns local UI state and safe persisted preferences only.
- AsyncStorage never stores credentials or private evidence.
- Sanctum bearer tokens are stored only in Expo SecureStore.

## Deferred native features

MapLibre, foreground location and blur are included in shopper discovery. Notifications/FCM, camera, image picker and QR generation remain deferred. Native package/plugin changes require a new development APK; JavaScript/UI updates use Metro.

## Welcome and authentication

The eight selected Brilliant references now use the supplied logo/pattern assets and
NativeWind classes. The welcome action opens a full-page role picker. Both login
screens use email; registration connects to the corresponding backend endpoint and
opens email verification. Verified shoppers reach live store discovery,
with logout in Profile; Store Owner home retains its single logout button.
The server account role determines the destination.

Set EXPO_PUBLIC_API_BASE_URL to a reachable local Laravel API ending in /api/v1.
The Android emulator uses http://10.0.2.2:8000/api/v1; physical devices need the
development machine's LAN address. The local backend needs PHP >= 8.4.1 for the
installed dependencies, a local/test SQLite database, and working local mail/queue
configuration for receiving verification codes. No production configuration is needed.

Password recovery, legal-document viewing, email correction, and store setup remain
deferred and are labeled accordingly. Registration retains the backend's eight-character
password minimum, letter/number checks, and server password screening.

Runtime and Tailwind tokens share src/theme/tokens.json. UI text uses the English
ui namespace through the shared Text primitive; user email/code values bypass
translation. Direct native props use semantic tokens. The selected auth patterns
and intentional accessibility adaptations are recorded in DESIGN_SYSTEM.md.

See AUTH_UI_IMPLEMENTATION.md for the reference map, verification results, and
remaining device checks.
