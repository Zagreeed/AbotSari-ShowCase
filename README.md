<div align="center">

<img src="apps/mobile/assets/abotsari-mark.png" width="96" alt="AbotSari logo">

# AbotSari

**Parcel pickup and cash-on-delivery, through the sari-sari store down the street.**

AbotSari turns neighborhood sari-sari stores in the Philippines into parcel pickup and COD points.
Shoppers book a nearby store and collect their parcel there. Store owners receive and release parcels and handle COD cash, and administrators run the network.

![Laravel](https://img.shields.io/badge/Laravel_13-FF2D20?logo=laravel&logoColor=white)
![React Native](https://img.shields.io/badge/React_Native_(Expo)-20232A?logo=react&logoColor=61DAFB)
![React](https://img.shields.io/badge/React_19-20232A?logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![MySQL](https://img.shields.io/badge/MySQL_8.4-4479A1?logo=mysql&logoColor=white)
![AWS](https://img.shields.io/badge/AWS_EC2-232F3E?logo=amazonwebservices&logoColor=white)
![Docker](https://img.shields.io/badge/Docker_Compose-2496ED?logo=docker&logoColor=white)

[Screenshots](#screenshots) · [Architecture](#architecture) · [Engineering highlights](#engineering-highlights) · [Run it locally](#run-it-locally)

</div>

---

## Screenshots

| Shopper: home | Shopper: bookings | Store owner: home | Store owner: parcels |
|:---:|:---:|:---:|:---:|
| <img src="docs/screenshots/shopper-home.png" width="200" alt="Shopper home: map of nearby pickup stores"> | <img src="docs/screenshots/shopper-bookings.png" width="200" alt="Shopper active bookings with claim QR"> | <img src="docs/screenshots/owner-home.png" width="200" alt="Store owner home: today's counter and parcel shelf"> | <img src="docs/screenshots/owner-parcels.png" width="200" alt="Store owner parcels in progress"> |

**Admin console: network overview**

<img src="docs/screenshots/admin-overview.png" alt="Admin overview dashboard">

<sub>Rendered from the project's design prototypes, which the current app implements, using demo data. Store names, people and figures are not real.</sub>

## At a glance

| | |
|---|---|
| **3 apps, 1 developer** | Android app (shoppers + store owners), React admin console, Laravel REST API. 70+ commits since Aug 2026 |
| **209 API operations** | Versioned under `/api/v1`, described by a generated OpenAPI contract |
| **1,600+ automated tests** | 762 Pest (backend) · 765 Jest (mobile) · 126 Vitest (admin) |
| **19 concurrency tests** | Run in CI against a real MySQL server |
| **Production** | AWS EC2, Docker Compose, HTTPS, queue worker, scheduler, nightly backups |

## Architecture

```mermaid
flowchart LR
    subgraph Clients["Clients"]
        M["Mobile app<br/>Expo · React Native<br/>TanStack Query · Zustand"]
        A["Admin console<br/>React · Vite"]
    end
    C[["contracts/openapi.json<br/>generated, typed clients"]]
    subgraph AWS["AWS EC2 · Docker Compose"]
        W["web<br/>Laravel 13 API · FrankenPHP (HTTPS)"]
        Q["queue worker"]
        S["scheduler"]
        DB[("MySQL 8.4")]
    end
    M -->|Sanctum bearer token| W
    A -->|Sanctum bearer token| W
    C -.->|types| M
    C -.->|types| A
    W --> DB
    Q --> DB
    S --> DB
    Q --> FCM["Firebase Cloud Messaging"]
    W --> CL["Cloudinary<br/>private media"]
    Q --> RS["Resend<br/>email"]
    M --> MT["MapTiler / OpenStreetMap<br/>MapLibre maps"]
```

**Backend layering:** thin controllers → Form Requests (validation) → Policies (authorization) → `Actions` (one mutation each, wrapped in DB transactions) → `Services` (domain logic) → API Resources. Models are never returned as raw JSON.

## Engineering highlights

### Money and parcel custody stay correct under concurrent requests
COD cash, refunds, and parcel handoffs can't double-count. When two requests race (two devices, a retry, or a scheduled job running at the same moment as a user action), exactly one of them wins:
- State-changing operations on more than one table run inside **DB transactions with row locks**.
- Claim completion uses **idempotency keys**, so a retried request replays the original result instead of claiming twice.
- `tests/Feature/Concurrency/MySqlCriticalMutationTest.php` starts separate PHP worker processes that wait at a shared barrier, then fire the same operation at a real MySQL database at the same moment. Among the 19 scenarios:
  - a refund settled twice at once pays out **once**
  - competing payment allocation plans never **over-allocate** an obligation
  - cash and digital reimbursement confirmed at the same moment lock to **exactly one** method
  - a payment confirmation racing its expiry job never loses a submitted payment

### State machines, not status strings
Bookings, payments, disputes, COD, claims and courier settlements move through statuses defined by **40 PHP enums**. Every Action re-reads its row with `lockForUpdate()` and checks the current status before changing it. An out-of-order change (for example, accepting a booking that has already expired) is rejected on the server; nothing relies on the UI to prevent it.

### One API contract, three apps
The Laravel API generates `contracts/openapi.json`, and the mobile and admin clients generate their typed API layers from that file. CI runs `api:check`, so if the backend changes a response shape the clients fail at build time instead of in production.

### Reliable notifications
Push notifications go through a **transactional outbox**: the event is written in the same transaction as the business change, then delivered to FCM by the queue worker with bounded retries. A rolled-back booking never sends a notification.

### Mobile security boundaries
Bearer tokens live only in Expo SecureStore. AsyncStorage never holds credentials, OTPs, QR credentials or payment evidence. Private images (ID documents, payment proof) are stored as Cloudinary authenticated media and are only streamed through authorized backend routes.

## Testing and CI

| Suite | Tool | Tests |
|---|---|---|
| Backend feature + unit | Pest | 762 |
| Mobile | Jest + React Native Testing Library | 765 |
| Admin console | Vitest + MSW | 126 |
| Concurrency (real MySQL) | Pest `--group=mysql-concurrency` | 19 |

GitHub Actions runs the MySQL concurrency suite, and runs the mobile type check, lint, format check, API-contract check and Jest suite.

## Tech stack

- **Backend:** PHP 8.4, Laravel 13, Sanctum, Pest, Pint, MySQL 8.4
- **Mobile:** Expo SDK 57, React Native, Expo Router, TanStack Query, Zustand, MapLibre, Jest
- **Admin:** React 19, Vite, TanStack Query, Recharts, Vitest, MSW
- **Infra:** AWS EC2, Docker Compose, FrankenPHP, GitHub Actions, Cloudinary, Firebase Cloud Messaging, Resend, MapTiler

## Repository layout

```
apps/backend   Laravel 13 REST API (/api/v1)
apps/mobile    Expo / React Native app (Android first)
apps/admin     React admin console
contracts/     Generated OpenAPI contract shared by both clients
scripts/geo    Builds PSGC map boundaries shared by the API and admin map
```

## Run it locally

```bash
# Backend
cd apps/backend
cp .env.example .env && composer install && php artisan key:generate
php artisan migrate && php artisan serve --port=8080
php artisan test --compact

# Admin console
cd apps/admin && cp .env.example .env && npm ci && npm run dev

# Mobile (needs a development build; MapLibre does not run in Expo Go)
# Push notifications need your own Firebase google-services.json in apps/mobile
cd apps/mobile && cp .env.example .env.local && npm ci && npm run android
```

---

Built by **Danley Galan** ([LinkedIn](https://www.linkedin.com/in/danley-galan-abb26b392/) · [GitHub](https://github.com/Zagreeed)) as a BSIT capstone project at the University of Cebu.
This repository is a public snapshot. Development history and deployment configuration are kept in a private repository.
