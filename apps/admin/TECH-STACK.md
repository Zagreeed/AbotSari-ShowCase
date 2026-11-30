# AbotSari Admin Console: Tech Stack

The only source of truth for which technologies `apps/admin` uses. Agreed on 2026-10-30, before any admin code was written.

## Authority and change rule

- **Use only what this file lists.** A package, framework, or service that is not here is not part of the stack, even if it would be convenient.
- **To add or swap anything:** update this file first, with the reason and the alternative it beat, and get the user's approval. Then install it.
- **Versions:** this file fixes the package and its major version. Exact versions are pinned in `package.json` and the lockfile at scaffold time, and those win for exact numbers.
- **Related documents:**
  - Visual design: [`DESIGN.md`](DESIGN.md), a read-only copy of `design/store-owner-canvas/redesign/admin.DESIGN.md`. The design agent edits the original, and `.claude/hooks/sync-admin-design.mjs` copies it here after every Edit, Write or Bash call and at session start. Edits to the copy are blocked, so change the original. The board `admin.html` beside the original wins on any token disagreement.
  - Backend behaviour: the Laravel code, Pest tests and `contracts/openapi.json` (see CLAUDE.md "Sources of truth").
  - Known backend and auth problems: [`KNOWN-PROBLEMS.md`](KNOWN-PROBLEMS.md). Read the matching entry before touching auth, documents, admin mutations, exports, or any "Proposed" feature.

## Rendering model

- **Client-side rendering only.** It is a single-page app (SPA) served as static files that calls the Laravel API at `/api/v1/admin/*`.
- **Not used:** server-side rendering, React Server Components, Next.js, Remix, TanStack Start, or Inertia/Blade.
- **Target:** desktop browsers at 1280 to 1600 px, with a 1024 px tablet layout. Evergreen Chrome, Edge, Firefox and Safari.

## The stack

"User" marks the user's own picks; "Agreed" marks recommendations accepted in the 2026-10-30 session.

| Layer | Package(s) | Major | Origin | Used for |
|---|---|---|---|---|
| UI library | `react`, `react-dom` | 19.3+ | User | Components. 19.3 is the first release with stable `<ViewTransition>`, though we don't use it (see Motion). |
| Language | `typescript` | 5.9 | Agreed | Strict mode. Matches `apps/mobile`. |
| Build and dev server | `vite`, `@vitejs/plugin-react` | current stable | Agreed | Dev server and static build. |
| Styling | `tailwindcss`, `@tailwindcss/vite` | 4 | User (v4 agreed) | Tokens set in CSS with `@theme` in `src/theme/tokens.css`, copied from `DESIGN.md`. Dark mode is a `@custom-variant` on `[data-theme=dark]`. No raw colours or sizes in components. |
| Server state | `@tanstack/react-query` | 5 | User | Every API read and mutation. |
| Routing | `@tanstack/react-router`, `@tanstack/router-plugin` | 1 | Agreed | File-based routes, typed search params validated with zod, auth guard in `beforeLoad`. |
| Local UI state | `zustand` | 5 | User | UI preferences and drafts only (see State ownership). |
| API client | `openapi-fetch` (runtime), `openapi-typescript` (dev) | 0.14 / 7 | Agreed | A typed client generated from `contracts/openapi.json`, the same tools as mobile. |
| Accessible UI building blocks | `react-aria-components` | 1 | Agreed | Dialog, Modal (side sheet), Popover, Menu, Select, ComboBox, DateRangePicker (Period filter), Tabs, ToggleButtonGroup (segmented), Checkbox, Tooltip, Table (sort, selection, keyboard rows), GridList. Unstyled, styled with Tailwind through data attributes. |
| Forms | `react-hook-form`, `@hookform/resolvers`, `zod` | 7 / 5 / 4 | Agreed | Reject reason, store and account edit, credit plans, pricing policy. Same as mobile. zod also validates route search params. |
| Charts | `recharts` | 3 | Agreed | Charts with axes and tooltips: daily lines and areas, stacked bars by booking type or plan, the booking-mix donut, compare-to-previous-period bars. |
| Map | `d3-geo`, `topojson-client`, `d3-scale` | 3 / 3 / 4 | Agreed | The Explore map and the small maps, drawn as React SVG, including the barangay-level street map built from pre-generated OpenStreetMap files (see Map). No new package for the streets. |
| Animation | `motion` (import from `motion/react`) | current stable | Agreed | Layout animation (`layoutId` tab pill), `AnimatePresence` for dialogs, sheets and toasts, springs for stamps, viewBox tweening for the map camera, chart reveals. |
| Icons | `@phosphor-icons/react` | 2 | Agreed | Regular, fill and duotone weights, the same set as the board. |
| Font | `@fontsource-variable/plus-jakarta-sans` | 5 | Agreed | Self-hosted, with tabular figures set on the root. |
| Tests | `vitest`, `@testing-library/react`, `@testing-library/user-event`, `jsdom`, `msw` | current stable / 16 / 14 / current / 2 | Agreed | Unit and component tests. MSW fakes API responses shaped by the contract. |
| Lint and format | `eslint` (flat config), `typescript-eslint`, `eslint-plugin-react-hooks`, `prettier`, `prettier-plugin-tailwindcss` | 9 / 8 / current / 3 / current | Agreed | Same tools as mobile. |

**Type packages:** `@types/react`, `@types/react-dom`, `@types/d3-geo` and `@types/topojson-client` are installed as type-only companions of the packages above; they add no runtime code.

**Installed so far (2026-10-30, Login and Overview):** everything above except `d3-scale` (the map uses a fixed five-step ramp). `zustand` holds the theme choice (light, dark, or following the system), persisted in `localStorage`. Install `d3-scale` from this list when a page needs it.

**Built with the platform, no package:**

| Need | How |
|---|---|
| Custom range (Period filter) | Two native `<input type="date">` fields in a React Aria dialog, checked before sending (end on or after start, up to today, 366 days). It replaced the DateRangePicker, which would have needed `@internationalized/date` imported directly. |
| Dates and money formatting | `Intl.DateTimeFormat` / `Intl.NumberFormat` with `timeZone: 'Asia/Manila'` and `en-PH`. React Aria brings `@internationalized/date` for its pickers; use it only through those pickers. |
| Bars, share strips, funnels, receipts, sparklines without axes | HTML and CSS (or a small inline SVG path), exactly as the board draws them. |
| Hover swings, tag and tarp details, focus ring | CSS transitions and transforms. |
| "Export this view" PDF (phase 1) | A print route plus `window.print()` (see PDF). |
| Polling (system logs, Needs attention) | TanStack Query `refetchInterval`. |
| Private document images | `fetch` with the bearer token, then `URL.createObjectURL` (see KNOWN-PROBLEMS P7). |

## State ownership

The admin app follows the same "split by concern" rule as mobile. Don't cross these lines.

| State | Owner |
|---|---|
| Anything that came from the API | TanStack Query. Bounded retries on reads. Mutations are never auto-retried. The cache is not persisted. |
| Filters, tabs, map drill level, selected item, sort, page | **URL search params** (TanStack Router, validated with zod). That makes deep links and carried-over filters (for example `analytics-scoped`) work. |
| Theme, table density, rail collapsed, unsent drafts (reject reason, edits) | Zustand. Only theme, density and rail may persist (in `localStorage`). Report drafts are server rows, saved as the admin edits. |
| Bearer token and its `expires_at` | Module memory, mirrored to `sessionStorage`. **Never** `localStorage`, Zustand-persist, cookies, or the URL. See KNOWN-PROBLEMS P1. |

## API client rules

- `src/generated/api.ts` comes from `../../contracts/openapi.json` via `npm.cmd run api:generate`. Never edit it by hand. `api:check` fails when it is stale.
- `src/lib/api-client.ts` exports one lazily created `openapi-fetch` client. A middleware reads the token per request and adds `Authorization: Bearer …`. On a `401` it clears the token and sends the admin to `/login?redirect=…`.
- `VITE_API_BASE_URL` must be an absolute URL ending in `/api/v1` (dev: `http://127.0.0.1:8080/api/v1`). The browser calls the API directly, never through a proxy or rewrite on the static host (KNOWN-PROBLEMS P4).
- Admin mutations that take an `Idempotency-Key` header must follow KNOWN-PROBLEMS P8.
- When the design needs data the API lacks, the backend changes first through the CLAUDE.md contract flow. The frontend never fakes it (KNOWN-PROBLEMS P11).

## Auth (decided)

- **Flow:**
  1. The admin enters an email: `POST /admin/auth/login {email}` returns `202 {challenge_id, expires_at}` for **any** email.
  2. The admin enters the code: `POST /admin/auth/verify-otp {challenge_id, otp, device_name}` returns the user, `token` and `expires_at` (8 hours).
  3. Sign-out: `POST /admin/auth/logout`, then clear the token.
- **Defaults:**
  - `device_name` is `AbotSari Admin (<browser name>)`.
  - Sanctum bearer tokens only. No cookie or session auth (KNOWN-PROBLEMS P3).
- Token storage and expiry handling: KNOWN-PROBLEMS P1 and P2.

## Map

Updated 2026-11-01 for the barangay street map. The visual source is the board states `analytics-barangay`, `analytics-barangay-street`, `analytics-barangay-crowded` and `analytics-barangay-crowded-street` in `design/store-owner-canvas/redesign/admin.html`, with the rules in `DESIGN.md` ("Explore map"). How it was decided: `redesign/admin.notes.md`, "Barangay map: an actual street map with store dots".

- **Drawing:** SVG paths from `d3-geo` and `topojson-client`, rendered by React. Each area is a focusable link with an accessible name, coloured with CSS variables from the token ramp. There are no street tiles, no tile provider and no WebGL. The barangay level does have a street layer, but it is our own SVG drawn from pre-built files (below), so it themes with CSS variables like everything else.
- **Projection:** one shared projection for every level, fitted once to the Philippines. The drill camera relies on this, because it converts viewBoxes exactly between levels. Match the board: equirectangular with x scaled by the cosine of the middle latitude (about 0.978). The street files use the same projection.
- **Boundary data:** TopoJSON from [faeldon/philippines-json-maps](https://github.com/faeldon/philippines-json-maps) (MIT, PSGC codes). Boundaries come from OCHA COD-AB and are credited to NAMRIA and PSA, which must appear in the map caption.
  - Static files under `public/geo/`, built with the backend's boundaries by `scripts/geo/build-geo.mjs` from faeldon's `latest/` files (PSGC 3Q 2026):
    - `regions.topo.json`: every region (low-res)
    - `regions/<region>.topo.json`: a region's provinces, NCR its districts (low-res)
    - `provdists/<province>.topo.json`: a province's cities and towns (low-res)
    - `municities/<city>.topo.json`: a city's barangays, used at the city level (low-res)
    - **New for the street map:** `municities-med/<city>.topo.json`, a city's barangays at **medium resolution**, from `latest/topojson/municities/medres/bgysubmuns-municity-<city>.topo.0.01.json` (Cebu City is 28 KB). Only the barangay level draws these. The low-res Inayawan is a triangle, and real store pins fall outside it; the medium-res one has 7 points and holds all 15 dev pins. Sparse-clone `medres` next to `lowres` before running the build.
  - Measured on 2026-11-01: 25 MB in `public/geo` (3,403 files: 13 MB of low-res levels, 12 MB of medium-res barangays for all 1,642 cities, 2.2 MB of street files for 12 barangays); the backend's gzipped rings and place index are 5.9 MB in `apps/backend/resources/geo` (the backend stays on low-res).
  - The regions load with the page. Each level's file loads when the admin drills in, and is kept for the session.
  - **Which barangay a store belongs to** comes from the store's `barangay_code` (the backend locator, which uses the low-res rings), never from the drawn outline. A pin that sits just outside the medium-res outline still counts for its barangay, and the camera frames the pins too.
- **Street data (barangay level only):** streets, coast, rivers and landmarks from OpenStreetMap, pre-built into static files. The browser never calls OpenStreetMap, Overpass, Nominatim or any map service.
  - **Files:** `public/geo/streets/<barangay>.json`, one per barangay that has stores. Fields, as on the board's generated `redesign/admin-streets.js`, plus `credit`, `built` and `origin`:
    - **Coordinates:** integers in 1e-6 shared map units (about 0.11 m) from `origin`, which is in the shared projection; the console draws them under one `translate(origin) scale(1e-6)` group. Raw degrees don't work: SVG path numbers are float32 in the browser, and near 123.85 that is about 0.8 m, a pixel at the street stop, so streets would wobble.
    - `roads`: path strings for four classes. `major` is motorway, trunk, primary, secondary and their links. `mid` is tertiary. `minor` is unclassified, residential, living street and pedestrian. `lane` is service roads, which draw at street level only.
    - `names`: up to 14 named major or tertiary roads, each the longest stretch of that road, drawn left to right so the text never runs upside down.
    - `sea` and `land`: the sea polygon, closed from the mainland coastline (OSM keeps land on the left of a coastline way), and coastline islands as land.
    - `water`: rivers and streams. `coast`: the coastline as a line.
    - `marks`: named schools, places of worship, markets and town halls, as `{x, y, name, kind}`.
    - The board's file is about 95 KB for Inayawan with a margin around it.
  - **Build:** `node scripts/geo/build-streets.mjs <faeldon>/latest <barangayCode>...` (codes: `select distinct barangay_code from stores`; `OSM_CACHE=<dir>` keeps the raw Overpass answers), following the board's reference generator `design/store-owner-canvas/redesign/admin-streets.build.mjs` (it writes one board file in the Cebu City projection; the console version writes one file per barangay in the shared projection). The query is an Overpass bbox around each barangay, padded so the street-level camera never runs out of streets. It fetches `way[highway]`, `way[natural=coastline]` (a wider bbox, so the coast closes), `way[waterway]`, and `nwr[amenity~school|place_of_worship|marketplace|townhall]`. Simplify paths to about 0.5 m.
    - The sea closes inside a box just past the street box. Coastline ends within 30 m join (OSM has small gaps), rings the box cuts are clipped from a point outside it, and strays under 200 m are dropped. If a long coastline piece still ends inside the box, the file gets the coast line but no sea fill, and the script warns.
    - **Gotcha:** the simplifier has to handle closed rings. Their first and last points are the same, so a plain Douglas-Peucker measures against a zero-length chord and collapses the whole ring. That is what blanked the board's first try.
    - Commit the generated files, like the boundary files. Re-run when a barangay first gets a store, or when streets change; the street map isn't live data.
  - **Licence and credit:** OpenStreetMap data is ODbL. Wherever streets show, the key row must say "Streets © OpenStreetMap contributors", with a link to `https://www.openstreetmap.org/copyright`, next to the PSGC boundary credit. Each generated file carries the same credit and its build date in a header field.
- **Camera:** the map camera is a Motion tween of the SVG `viewBox`. The design forbids free pan and zoom, so there is no `d3-zoom`. The barangay level has **two fixed camera stops**, reached by a + and − control and a chip ("Zoom to the N stores" / "All of Inayawan"):
  - **Overview:** the whole barangay outline, padded 6%.
  - **Street level:** fitted to the store pins, padded 28%, and at least about 380 m tall, so stores that sit a few metres apart still separate.
  - Both stops are URL state like the drill level (for example a `zoom=street` search param), so a deep link opens at either.
- **Store dots:** stores appear only at barangay level, one dot per store from `GET /admin/analytics/areas`. The contract already returns every field a dot needs (`id`, `name`, `latitude`, `longitude`, `listed`, `low_credit`, `near_full`, `matches`, `credits_available`, `bookings`), so no backend change is needed.
  - **Drawing:** dots go in a pixel layer over the map (SVG `<g>` scaled by 1/k, or HTML), so they stay a fixed size at any camera: 9 px at the overview and 12 px at street level.
  - **Colour:** listed is teal, low on credits amber, near full owner orange. Not listed is a hollow grey ring, so shape carries status too.
  - **Same spot:** dots within one dot of each other fan out on a small ring, so each stays clickable.
  - **Labels:** at street level, names sit beside dots wherever they collide with nothing. Landmarks give way to store names.
  - **Interaction:** each dot is a focusable link labelled "name: status, N bookings, N credits. Open store". Hover or focus shows the tooltip; a click opens the store.
  - **Store filter:** stores that don't match fade to 30%.
- **Shoppers:** not drawn on any map. The API has no shopper coordinates, only a free-text `default_address`. A shopper layer would first need the backend to store locations through the contract flow, and it must never show single-home precision (aggregate cells only). The shopper count stays in the figures strip.
- **Breaks:** fixed printed thresholds per measure (no `d3-scale`), kept as constants in `features/analytics/ExploreMap.tsx`.

## Motion

- Wrap the app in `<MotionConfig reducedMotion="user">`. Every motion needs a reduced-motion version: no flight, no growth, at most a 200 ms fade.
- `?capture` in the URL, and the print route, turn every animation off (from the design rules).
- Recharts' built-in animation stays off (`isAnimationActive={false}`). Chart reveals use Motion or CSS, so reduced motion is one switch.

## PDF reports

- **Phase 1 (build now):** "Export this view" opens a print route styled as resibo paper (`@page`, `break-inside: avoid`) with the current filters. It reuses the same SVG charts and calls `window.print()`, so it adds no package.
- **Phase 2 (built 2026-11-02):** Reports drafts, history and schedules render on the server with `spatie/laravel-pdf` v2 in the queued job `RenderReport`. The page is one Blade document (`apps/backend/resources/views/reports`) of fixed A4 sheets; each section's charts are inline SVG drawn in PHP. The console previews the same HTML in a sandboxed `srcdoc` iframe, so the preview is the PDF.
  - **Driver:** the PDF driver is an env switch (`LARAVEL_PDF_DRIVER`).
    - Local development uses `chrome`: `chrome-php/chrome` drives the installed Chrome (`LARAVEL_PDF_CHROME_BINARY`, `LARAVEL_PDF_CHROME_OPERATION_TIMEOUT=120000`).
    - Production uses **`cloudflare`** (decided 2026-11-04): Cloudflare Browser Rendering, so the 512 MB Render container carries no browser. It works because the report HTML is self-contained (fonts and logo are data URIs). Gotenberg remains the fallback.
    - **Not** the DomPdf driver: it only supports CSS 2.1 and can't reproduce the resibo look.
  - **Mixed orientation:** landscape sheets use a named `@page landscape`. Portrait stays the default unnamed page, because naming it too makes Chrome add blank pages.
  - **Chrome print rules learned the hard way:** never `overflow: hidden` on a sheet (Chrome's printToPDF fails with "Printing failed"), and give every chart SVG a box with its own height (`aspect-ratio`), since an auto-height SVG makes Chrome add a blank page. The `pdf-chrome` Pest test prints every section with real Chrome and checks one sheet per page.
  - **Queue:** a worker must run for PDFs to build. Restart long-running workers after a `composer install`.
  - **Files:** PDFs are kept as private files (`PrivateFileStore`, 5 MB Cloudinary cap) and downloaded with the bearer token.

## Folder structure

```
apps/admin/
  TECH-STACK.md           # this file
  KNOWN-PROBLEMS.md
  DESIGN.md               # synced copy of redesign/admin.DESIGN.md; never edit here
  package.json            # own package, like apps/mobile; no root workspace
  index.html
  vite.config.ts
  .env.example            # VITE_API_BASE_URL
  public/geo/             # TopoJSON by level; municities-med/ (barangay outlines, medium-res) and streets/ (OSM, per barangay)
  src/
    main.tsx
    routeTree.gen.ts      # generated by the router plugin; never edit
    routes/               # __root.tsx, login.tsx, _console.tsx (guarded layout), _console/<page>.tsx
    features/<domain>/    # auth, overview, applications, stores, shoppers, analytics, reports, plans, audit, system
                          #   each owns its queries, mutations, types and components
    components/           # shared design pieces: Tarp, PriceTag, Desk, Sticker, Stamp, IconTile, Storefront, PhMap
    lib/                  # api-client.ts, query-client.ts, token.ts, format.ts
    generated/api.ts      # from ../../contracts/openapi.json; never edit
    theme/tokens.css      # @theme tokens, light and dark
```

## Commands

```powershell
npm.cmd ci
npm.cmd run dev            # Vite on :5173
npm.cmd run build
npm.cmd run preview
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run format:check
npm.cmd test
npm.cmd run api:generate   # regenerate src/generated/api.ts from ../../contracts/openapi.json
npm.cmd run api:check
```

## Hosting

**Decided 2026-11-04:** a **Render static site** (`abotsari-admin` in the repo-root `render.yaml`; steps in `DEPLOYMENT.md`). It rewrites `/*` to `/index.html` for client routes (not an API proxy, P4), sends the CSP header (`script-src 'self'`, `connect-src` limited to the API host: `*.sslip.io` until the AWS Elastic IP exists, then that exact host), and CORS on the API is narrowed to its origin (P5). The API itself runs on AWS (`deploy/aws`, 2026-11-07). Change the CSP in `render.yaml` if the console starts loading anything new.

The build is a static folder. The two options that were weighed:

- **A separate static host** (for example Cloudflare Pages). This needs restricted CORS (KNOWN-PROBLEMS P5) and the admin domain's CSP header.
- **Laravel serves it** from `public/admin`. Same origin, so no CORS. CSP is then set by Laravel.

Either way, the CSP needs no third-party map origin: the street and boundary files are same-origin static files under `geo/`.

## Rejected or deferred

Don't add these without changing this file first.

| Not used | Why | Revisit when |
|---|---|---|
| Next.js, Remix, TanStack Start, React Server Components, Inertia | The console is client-rendered by decision | Never, for this console |
| MapLibre, Leaflet, OpenLayers / any tile or WebGL map | The barangay street map is pre-built OSM data drawn as SVG (decided 2026-11-01 over a tile map). Tiles would add a provider, its terms, runtime network calls and a CSP origin, and wouldn't take the console's CSS-variable colours or light and dark themes. A canvas map also can't give per-area keyboard links | Never, for this design |
| Runtime calls to OpenStreetMap, Overpass, Nominatim or any geocoder | Streets are built ahead of time and served as static files; the console only calls its own API | Never |
| `react-simple-maps` | Upkeep unclear, and the same d3-geo underneath | Never |
| ECharts | Canvas, so no CSS-variable colours or accessible SVG | A chart has over ~10k points |
| visx, Nivo | visx means building every chart from scratch. Nivo is heavier, with a fixed look | Never, unless Recharts can't draw a needed chart |
| Radix UI, Base UI, shadcn/ui, Headless UI | No date-range picker, a SaaS default look, and a second set of building blocks | Never; one set of building blocks |
| TanStack Table | Sorting and paging are on the server, and React Aria Table covers selection and keyboard rows | Client-side column logic (pivot, grouping) is needed |
| TanStack Virtual | Server pagination keeps lists short | A list renders over ~500 rows at once |
| Redux, Jotai, MobX | Zustand + Query + URL already own every kind of state | Never |
| Axios, ky | `openapi-fetch` is the typed client | Never |
| date-fns, dayjs, Moment, Luxon | `Intl` plus React Aria's dates cover it | Never |
| i18next | Console copy is English | The console needs Filipino copy |
| CSS-in-JS, CSS Modules, Sass | Tailwind v4 with tokens | Never |
| `d3-zoom` | The design forbids free pan and zoom. The barangay map's two camera stops (overview, street level) are the same Motion `viewBox` tween as the drill | Never, for this design |
| React `<ViewTransition>` | Motion already covers it and can also move the map camera | Never; one animation tool |
| Laravel Reverb / WebSockets | Polling covers logs and attention items | Live updates under ~5 s are required |
| `@react-pdf/renderer`, jsPDF, html2canvas | Phase 1 is print CSS and phase 2 is server-side | Never |
| Playwright | Not needed yet | End-to-end flows need a regression guard |
| Cookie / Sanctum stateful (SPA) auth, `localStorage` token | See KNOWN-PROBLEMS P1 and P3 | Never, without a security review |
