# AbotSari Admin Console: Known Problems

Problems and hazards found on 2026-10-30, while choosing the admin console's tech stack. Each entry says when it applies, what the problem is, where the evidence is, and what to do. If the work in hand touches an entry's trigger, read the entry before writing code, so no one has to guess.

- **Tech choices:** [`TECH-STACK.md`](TECH-STACK.md).
- **Backend behaviour:** the Laravel code, Pest tests and `contracts/openapi.json` (CLAUDE.md "Sources of truth"). This file explains them; if it disagrees with the code, the code wins, and this file gets fixed.
- **Status values:**
  - **Rule:** the frontend must always follow it.
  - **Backend gap:** a backend change is needed when the trigger is hit.
  - **Decided:** settled; don't reopen it without the user.

## Quick index

| ID | Problem | Status | Trigger |
|---|---|---|---|
| P1 | Browser token storage and XSS | Decided | Login, token handling, any storage code |
| P2 | Token expires after 8 hours, no refresh | Rule | API client, guarded routes, long forms |
| P3 | Cookie / stateful auth breaks the backend's model | Decided | Any idea of "use cookies", CSRF, Sanctum SPA mode |
| P4 | IP-bound login codes and per-IP rate limits behind proxies | Fixed 2026-11-04 + Rule | Deploy, hosting, API base URL, proxy or rewrite rules, login errors |
| P5 | CORS allows every origin | Fixed 2026-11-04 | First deploy, a separate static host |
| P6 | Expired tokens are never pruned | Fixed 2026-10-30 | Admin auth work, scheduler work |
| P7 | Private documents need a fetch with the token | Rule | Application document viewer, any evidence image |
| P8 | Admin mutations require `Idempotency-Key` | Rule | Any admin POST, PATCH or DELETE |
| P9 | The console shows text written by others (XSS and CSV injection) | Rule | Rendering any API text, SVG labels, the print route, spreadsheet export |
| P10 | Login must never reveal who is an admin | Rule | Login screen copy and errors |
| P11 | The design needs data the API doesn't have ("Proposed") | Backend gap | Any page or state marked Proposed on the board |

---

## P1. Browser token storage and XSS

**Status:** Decided. **Trigger:** login, logout, `src/lib/token.ts`, anything that reads or writes storage.

**Nature:** the admin API uses Sanctum bearer tokens. Mobile keeps its token in Expo SecureStore, but browsers have nothing like it. Any JavaScript running on the page can read a token in web storage, so an XSS bug (P9) would leak it. The token is narrow and short-lived, which limits the damage:
- It carries only the `admin` ability and lasts 8 hours.
- It works only while the account is an active, verified administrator with a profile.

**Evidence:**
- `apps/backend/app/Services/Admin/AdminAuthenticationService.php:62-65` (8 hours, `['admin']` ability).
- `apps/backend/app/Http/Middleware/EnsureAdministrator.php` (role, active, verified, profile, `tokenCan('admin')`).
- Password login and reset both refuse administrators, so the email code is the only way to get an admin token (`apps/backend/app/Services/Auth/AuthenticationService.php:57,64,74`).

**Do:**
- Keep the token and its `expires_at` in module memory, mirrored to `sessionStorage`, so a refresh survives and closing the tab clears it.
- Expose it only through `src/lib/token.ts`.
- On sign-out, call `POST /admin/auth/logout` (it deletes the token server-side), then clear storage.
- Set a strict Content-Security-Policy on whatever serves the app (no inline scripts, `connect-src` limited to the API origin).

**Don't:**
- Use `localStorage`, Zustand persist, cookies, IndexedDB, or URL parameters for the token.
- Log the token, or send it to any origin other than `VITE_API_BASE_URL`.

## P2. Token expires after 8 hours, no refresh

**Status:** Rule. **Trigger:** the API client middleware, the `_console` route guard, long forms (report builder, reject reason, store edit).

**Nature:** there is no refresh endpoint. After 8 hours every call returns `401`, and the admin must sign in again with a new email code. Also, closing the tab without signing out leaves the token valid on the server until it expires; that is accepted.

**Do:**
- On any `401`, clear the token and redirect to `/login?redirect=<current URL>`.
- Keep unsent drafts in Zustand, so they survive the trip to the login page.
- In the route guard, treat `expires_at` in the past as signed out, before making a call.

**Don't:**
- Silently retry the failed request after re-login. A mutation must be re-confirmed by the admin (see P8).

## P3. Cookie / stateful auth breaks the backend's model

**Status:** Decided (don't do it). **Trigger:** any proposal to use cookies, HttpOnly session cookies, CSRF tokens, `SANCTUM_STATEFUL_DOMAINS`, or `statefulApi()`.

**Nature:** CLAUDE.md fixes the API on Sanctum personal access tokens with no browser session or cookie auth. Cookie auth would mean turning on Sanctum's stateful middleware in `bootstrap/app.php`. That changes how **every** API route behaves for the listed domains (sessions, CSRF), not just admin routes. Today `bootstrap/app.php` `withMiddleware` is empty, so the `stateful` list in `config/sanctum.php` has no effect.

**Do:** keep bearer tokens.

**Don't:**
- Add `statefulApi()`.
- Add the admin domain to `SANCTUM_STATEFUL_DOMAINS` expecting cookies to work.
- Store the token in a cookie.

Reopening this needs a security review and a CLAUDE.md change.

## P4. IP-bound login codes and per-IP rate limits behind proxies

**Fixed 2026-11-04 (trusted proxies):** the host is Render, which sits behind Cloudflare. `X-Forwarded-For` there is `client, cloudflare-edge`, and Render doesn't strip what the client sends, so neither end of it can be trusted. `ResolveClientIp` (prepended global middleware) replaces `X-Forwarded-For` with the `TRUSTED_CLIENT_IP_HEADER` value (`True-Client-IP` on Render, which Cloudflare overwrites) or drops it when that is unset. `bootstrap/app.php` trusts forwarded For/Proto/Port from any peer, which is safe only because of that rewrite. Test: `tests/Feature/ClientIpBehindProxyTest.php`. The Rule below still applies. **2026-11-07:** the API moved to AWS EC2, where Caddy terminates TLS itself. There, `TRUSTED_CLIENT_IP_HEADER` is blank, so the connecting address is the client, and `ResolveClientIp` also drops client-sent `X-Forwarded-Proto/Port`.

**Status:** Backend gap (trusted proxies) plus Rule (no API proxying). **Trigger:** deploying the backend or the admin app, setting `VITE_API_BASE_URL`, adding rewrite or proxy rules, or reports of "cannot be used from this address" or unexpected `429`s.

**Nature:**
- **The IP binding.** The login code is tied to the IP that requested it, and verifying from another IP fails (`AdminAuthenticationService.php:53`, error "This administrator login challenge cannot be used from this address.").
- **The rate limits.** Both admin limits count partly per IP: `admin-login` allows 10 per minute per IP, and `admin-verify-otp` allows 20 per minute per IP (`apps/backend/app/Providers/AppServiceProvider.php:132-147`).
- **No trusted proxies.** No trusted proxies are configured (nothing in `bootstrap/app.php` or `config/`). So if requests reach Laravel through a proxy (a load balancer, or a static host's `/api/*` rewrite), `$request->ip()` is the proxy's address. Then:
  - Login and verify can arrive from different edge IPs and fail.
  - All admins share one rate-limit bucket, so one person can lock everyone out.
- The missing trusted proxies also affect mobile's per-IP limits today, so it is not only an admin problem.
- **Legitimate IP changes.** An admin on mobile data (CGNAT) can change IP between the two steps.

**Do:**
- The browser calls the API origin directly.
- When the backend host is known, configure trusted proxies for that host in `bootstrap/app.php` (`$middleware->trustProxies(...)`), with a Pest test.
- On the IP error, the login UI shows "Start again" and returns to the email step. No auto-retry.

**Don't:**
- Proxy or rewrite API calls through the static host or Vite in production.
- Use `trustProxies(at: '*')` without knowing the host's proxy setup. It lets any client fake its IP through `X-Forwarded-For`.

## P5. CORS allows every origin

**Status:** Backend gap. **Trigger:** first deploy, or hosting the admin app on a different origin from the API.

**Nature:** the backend has no `config/cors.php`, so Laravel's default applies: any origin may call `api/*`. With bearer tokens this is low risk, because browsers don't attach the token by themselves. It is still looser than production should be.

**Fixed 2026-11-04:** `allowed_origins` reads the comma-separated `CORS_ALLOWED_ORIGINS` env var (default `*` for local dev). `render.yaml` asks for it at deploy, set to the admin site's origin.

**Partly done 2026-10-30:** `config/cors.php` is published with `exposed_headers: ['Retry-After']` (so the sign-in page can count down a 429) and `supports_credentials` false. `allowed_origins` is still `*` until the admin host is known.

**Do:**
- At the first deploy, narrow `allowed_origins` in `config/cors.php`.
- Set `allowed_origins` to the admin origin, plus `http://localhost:5173` in local env only.
- Keep `supports_credentials` false (P3).
- Check that mobile still works: native apps don't send `Origin`, so CORS doesn't affect them.

**Don't:**
- Set `supports_credentials` true.
- Set `allowed_origins` to `*` in production.

## P6. Expired tokens are never pruned

**Fixed 2026-10-30:** `routes/console.php` now schedules `sanctum:prune-expired --hours=24` daily.

**Status:** Backend gap (small). **Trigger:** any admin auth work or scheduler (`routes/console.php`) change.

**Nature:** each admin login creates a `personal_access_tokens` row. Closed tabs leave rows behind. Expired tokens are already rejected, so this is table growth, not a security hole. `routes/console.php` schedules only the heartbeat.

**Do:** add `Schedule::command('sanctum:prune-expired --hours=24')->daily();` in `routes/console.php`.

## P7. Private documents need a fetch with the token

**Status:** Rule. **Trigger:** the application document viewer (filmstrip and big document), and any evidence image.

**Nature:** `GET /admin/store-applications/{application}/documents/{document}` streams the file through the API, and only with the bearer token. It sends `Cache-Control: private, no-store` (`apps/backend/app/Services/Files/PrivateFileResponse.php:36`). A plain `<img src>` can't send the header. Store documents are images only (jpg, png, webp, max 5 MB: `apps/backend/app/Http/Requests/StoreApplication/StoreDocumentRequest.php:40`), so no PDF viewer is needed.

**Do:**
- `fetch` with the token, then `URL.createObjectURL(blob)` for the `<img>`.
- Revoke the URL on unmount or when the document changes.
- Run it as a TanStack Query query with `gcTime: 0` and no persistence.

**Don't:**
- Put the token in the image URL.
- Cache documents in storage or a service worker.
- Ask the backend for public or signed links to dodge this.

## P8. Admin mutations require `Idempotency-Key`

**Status:** Rule. **Trigger:** any admin POST, PATCH or DELETE.

**Nature:** the admin decision endpoints take an `Idempotency-Key` header, so a replayed request doesn't apply twice. Controllers using it: `AccountOversightController`, `CreditPlanManagementController`, `CreditPurchaseReviewController`, `PaymentDisputeController`, `PricingPolicyManagementController`, `StoreApplicationReviewController`, `StoreManagementController` (all in `apps/backend/app/Http/Controllers/Admin/`). Check the contract for which operations require it.

**Do:**
- Create one key (`crypto.randomUUID()`) when the admin starts a decision (opens the dialog or presses Shift+A). Keep it for that decision only.
- If the admin re-submits the same decision after a network error, reuse the same key.
- After a timeout or unknown result, first refetch the item's authoritative status, then let the admin decide again.

**Don't:**
- Auto-retry a mutation. TanStack Query mutations keep `retry: 0`.
- Create a new key for a re-send of the same decision.

## P9. The console shows text written by others (XSS and CSV injection)

**Status:** Rule. **Trigger:** rendering any API text, SVG labels on the map or charts, the print route, the report preview, toasts, tooltips, and any spreadsheet export.

**Nature:** store names, addresses, review text, rejection and change reasons, and account names are typed by shoppers and store owners, so they are untrusted. An injected script in the admin console would steal the admin token (P1). Spreadsheet formulas in an exported file would run on the admin's machine.

**Do:**
- Render text through React (JSX text or SVG `<text>{value}</text>`), which escapes it.
- Build map and chart labels as React elements.
- In an Excel export (openspout), write user text as an explicit `StringCell`, never through `Cell::fromValue()`, which turns a leading `=` into a live formula. In any CSV export, prefix cells that start with `=`, `+`, `-`, `@`, tab or carriage return with `'`.

- Show the report preview (`GET /admin/reports/{id}/preview`, server-escaped Blade HTML) only in `<iframe sandbox srcdoc>` with an empty `sandbox`: no scripts and an opaque origin, so the page can never reach the token (`features/reports/shared.tsx` `PreviewFrame`).

**Don't:**
- Use `dangerouslySetInnerHTML`, `innerHTML`, or string-built SVG or HTML with API data. The design board builds HTML strings; don't port that pattern.
- Use `eval` or `new Function`, or put API data in `href="javascript:…"`.

## P10. Login must never reveal who is an admin

**Status:** Rule. **Trigger:** login screen copy, errors, and analytics events.

**Nature:** `POST /admin/auth/login` returns the same `202 {challenge_id, expires_at}` for every email. Only active admins actually get a code; unknown emails get a challenge that exists nowhere (`AdminAuthenticationService.php:21-27`). Verify then fails like an expired code.

**Do:**
- After the email step, always say "If this email belongs to an administrator, a code is on its way." and show the code step.
- Show the verify errors as the API words them.

**Don't:**
- Show "no such admin" or anything else that tells a real admin email apart from an unknown one.
- Shorten the flow for unknown emails.

## P11. The design needs data the API doesn't have ("Proposed")

**Status:** Backend gap. **Trigger:** building any page or state that carries a dashed "Proposed" mark on the board, or any data the routes in `apps/backend/routes/api.php` (admin group) don't return.

**Nature:** the board draws some features before their backend exists. The app must not fake them. When one is built, the backend changes first through the CLAUDE.md flow (implementation, validation, policy, resource, Pest tests, regenerated contract), then the frontend uses it. The gaps known as of 2026-10-30. The Login-to-Overview slice also added `GET /admin/attention` (every Needs attention check and server health) and `sort=oldest` on `/admin/store-applications`:

| Gap | Needed in the backend | Board areas waiting on it |
|---|---|---|
| Geo data (closed 2026-10-31: stores carry `region_code`, `province_code`, `city_code` and `barangay_code`, placed from the pin by `PsgcLocator` on every save and by `stores:locate`; `GET /admin/analytics/areas` returns any scope's children and, at barangay level, its stores with coordinates; `GET /admin/analytics/places` feeds the Location picker. Built by `scripts/geo/build-geo.mjs`.) | — | — |
| Analytics scope (closed 2026-10-31: `level`/`area`, `store_status`, `shopper_status` and `types` on every scoped analytics endpoint and record list, through `AnalyticsScope`; every scoped endpoint also returns the previous same-length range. Shoppers have no location, so shoppers by area mean "Online Shoppers who booked here".) | — | — |
| Money analytics (closed 2026-10-31: `/admin/analytics/money` adds credit sales by plan and by day per plan, store fees split into service and conversion fees, COD paid to couriers by payment day, and Deferred COD principal still owed as of now, split not yet due, past due and defaulted. Never summed.) | — | — |
| Shopper split (closed 2026-10-31: counts on `/admin/analytics/overview` since 10-30; `/admin/accounts` now checks `role`, adds `filter`, `sort`, `page`, `ids`, booking counts and overdue Deferred COD; `/admin/accounts/counts` and `/export` added) | `/admin/analytics/overview` returns one `accounts` total, and `/admin/accounts` mixes every role. Needs a split by role and a role filter. | Online Shoppers page and counts, analytics-shoppers |
| Findings (closed 2026-10-31: `GET /admin/analytics/findings` returns up to five rule-based findings with their evidence: near_full, unanswered_on_demand, shoppers_outgrowing_stores, fastest_growing_type, low_credit. No "for N days" findings: nothing records capacity history. No report hooks until Reports exists.) | — | — |
| Manual credits (closed 2026-10-31: `POST /admin/stores/{store}/credit-adjustments`, 1 to 500 credits, `why` and `reason`, approved stores only, never counted as revenue; ledger read at `GET …/credit-ledger`) | `POST /admin/stores/{store}/credit-adjustments` with a reason, an idempotency key, an audit entry and a transaction (`CreditLedgerEntryType::AdjustmentCredit`/`AdjustmentDebit` exist, unused). | store-credits, store-credits-added, store-credits-error |
| Editing (closed 2026-10-31: `PATCH /admin/stores/{store}` for name and address, never the pin; `PATCH /admin/accounts/{account}` for a shopper's name and mobile, never the email, and the shopper is emailed) | A PATCH for store profile fields and for shopper account fields (today only deactivate and reactivate). | store-edit, account-edit and their saved states |
| Reports (closed 2026-11-02: `/admin/reports` drafts, `preview` (the server's page HTML), `generate` (queued `RenderReport`, spatie/laravel-pdf), `pdf`; `/admin/report-schedules` (mail a link, never the file) and `/admin/report-pins`. 22 sections in `ReportCatalogue`, Partner and Investor rules enforced on the server.) | — | — |
| System info (partly closed 2026-11-01: the System page's activity log filters by type and time through `role` and a comma list of action prefixes in `type` on `/admin/system-activity` and `/admin/audit-logs`; audit rows carry `actor.name` and `subject_label`; refused admin changes are written as `outcome=refused` rows with the error code, by `RecordAdminRefusal` from the `BusinessRuleException` renderer) | Still open: request and traffic metrics (nothing records requests), and a location filter (audit rows carry no place). | The System page's Traffic panel and Location filter (left out of the app) |
| Queues and search | "Claimed by" or assignment on queue items, and cross-entity search, if those features stay in the design. | Applications queue ownership, the search palette |
| Applications page (closed 2026-10-30) | Built: typed documents, history (with actor), reviewer, hours and parcel space on `AdminStoreApplicationResource`; comma-list `status`, `city`, `sort=oldest\|newest\|reviewed` and `page` on the list; `GET /admin/store-applications/cities` and `/export` (styled Excel `.xlsx` since 2026-10-31, owner text written as string cells only). The approve "Undo, 10 s" is a client-side hold: nothing is sent until it runs out. Listing stays a separate step (`POST /admin/stores/{store}/reactivate`). | — |

The full gap history lives in `design/store-owner-canvas/redesign/admin.notes.md` ("Backend gaps", "Backend check", "Backend check (round 3)"). Check it and the current admin routes before trusting this table, since the backend may have moved on.

**Do:**
- Build against the real endpoints.
- Until a gap is closed, leave the dependent part out of the app, or show an honest empty state that says the data isn't available yet.

**Don't:**
- Hard-code sample data.
- Compute geo or money aggregates in the browser from paged lists.
- Show the board's Proposed mark as product UI.
