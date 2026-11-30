# Welcome and authentication implementation

## Approved references

Source: the open Brilliant main.bl canvas and the matching screenshots in
C:/Users/USER/Documents/AbotSari-Assets. Base frame size: 390 x 844.

| Screen                                       | Brilliant frame                       |
| -------------------------------------------- | ------------------------------------- |
| Shared ? Welcome Screen ? Previous Version   | b908df64a24408c5                      |
| Shared ? Choose Your Role ? Previous Version | 62cc2ea46ced1323                      |
| Shopper ? Sign In ? Final                    | 9567f7a8052e9d1b                      |
| Store Owner ? Sign In ? Final                | 6369925cd5ca4ec8                      |
| AbotSari Shopper Registration                | Shopper frame within d66e80a862dca86a |
| AbotSari Store Owner Registration            | Owner frame within d66e80a862dca86a   |
| Shopper ? Verify Email ? Final               | b185059c76290976                      |
| Store Owner ? Verify Email ? Final           | fd265bb8d6b73d2c                      |

The user explicitly selected the two Previous Version frames. They override the
historical-reference restriction only for this slice.

## Assets and deliberate adaptations

assets/abotsari-logo.png is the supplied AbotSari_logo.png. assets/shopper-pattern.png
is AbotSari-Splash-design.png; assets/owner-pattern.png is splash-pattern2.png.
They are bundled locally, not loaded from the developer's Documents directory.

The implementation preserves full-screen artwork, role overlays, logo framing,
light panels, pill actions, role cards, registration fields, and six visible code
cells. Runtime Plus Jakarta Sans, accessible dark owner orange, 48-point targets,
56-point primary actions, keyboard scrolling, and font scaling intentionally differ
from the screenshots. Registration names stack on small screens and at large text
scales. Full-screen artwork respects native safe areas at the content boundary.

## Behavior and boundaries

- Welcome ? Choose your role ? role-specific sign-in or registration.
- Login uses email. The server-returned role determines the destination.
- Registration ? email verification ? the corresponding empty home.
- Home contains only Log out. Logout clears SecureStore and private query data and
  returns to the matching sign-in screen. Offline revocation is reported honestly.
- Session restoration checks /me before rendering an authenticated destination.
- Expired sessions, inactive accounts, offline restoration, storage failures,
  server field errors, invalid/expired codes, and resend throttling have recovery.
- The six-digit code supports paste/autofill and is never prefilled or persisted.
- The 60-second resend UI cooldown honors longer Retry-After responses. Code expiry
  and verification remain server-authoritative.
- Password reset, legal viewing, email correction, and store onboarding are deferred.
- No backend/public contract or dependency changes are part of this implementation.

## Skills and sources

Graphify was used for scoped navigation. ui-ux-pro-max guided native forms,
keyboard behavior and accessibility. using-laravel-standards guided backend source
inspection. Brilliant frames, the supplied screenshots, FRONTEND_UI_AGENT_GUIDE.md,
DESIGN_SYSTEM.md, Laravel requests/services/resources/tests, and the generated
OpenAPI contract were reconciled before implementation.

## Verification

Completed automated checks (2026-09-05):

- Full Jest suite: 12 suites, 45 tests passed. The final status-bar adjustment also
  passed the targeted welcome/role render tests (2 tests).
- TypeScript: tsc --noEmit passed.
- ESLint: source, tests and Tailwind configuration passed.
- Prettier: the complete configured formatting check passed.
- api:check: generated TypeScript matches contracts/openapi.json; the public contract
  has no diff.
- Android production export: passed with one Metro worker, including all three
  supplied assets and the four bundled Plus Jakarta Sans weights. Output is in
  ignored dist/auth (Hermes bundle and metadata); this is not an installable APK.
- No StyleSheet.create remains in src. Static screen/component styling uses
  NativeWind; runtime safe-area calculations and imperative native props remain.

The API and navigation tests use mocked responses, so they do not establish a live
backend/email delivery result.
Native screenshots and the live local API flow require an Android device/emulator
and a PHP >= 8.4.1 backend runtime. Neither was available in this execution session.
The installed PHP found in XAMPP is 8.0.30; the repository's documented Herd PHP 8.4
path is not available. No production database or service was used.

Device acceptance remains open: compare all eight screens at 390 x 844, then check
320/360/430-point widths, landscape, keyboard-open forms, 200% font scaling, TalkBack
order/announcements, and both complete registration/login/logout flows with local
email delivery. An Android bundle is not evidence of pixel-level visual approval.

## Expo Go configuration regression

The API client now initializes on the first request, so a missing or invalid
EXPO_PUBLIC_API_BASE_URL cannot throw while Expo Router imports route modules.
Configuration failures become an explicit auth error; saved sessions retain the
retry/sign-out gate. The API URL remains required before network requests.

A local ignored .env.local was configured for this computer's Wi-Fi address on
port 8000. That address must be updated if the LAN address changes. The backend
was not listening at that endpoint during verification; live authentication still
requires the local Laravel server. README includes the startup commands.

Verification: 49 tests across 13 suites passed, including real route loading with
no API URL, configuration failure without network traffic, saved-session recovery,
and a request using the configured endpoint. TypeScript, lint, and formatting passed.
Android production export also passed with EXPO_NO_DOTENV=1 and the API variable unset.
