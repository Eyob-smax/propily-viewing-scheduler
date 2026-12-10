# Propily Viewing Scheduler

Multi-tenant property viewing scheduler built with **Next.js 15**, **TypeScript**, and **PostgreSQL 16**—engineered so agencies never double-book a property or agent, never leak data across tenants or roles, and stay live across every screen.

## One-Command Start

```bash
docker compose up --build
```

Open **[http://localhost:3000](http://localhost:3000)**. Migrations and synthetic demo data for two London agencies (**Kensington & Co** and **Camden Estates**) run automatically on startup.

> If you need to override the host ports (`3000` for app, `5436` for Postgres), set `APP_PORT` or `POSTGRES_PORT` in `.env`.

---

## Video Walkthrough & Live Guided Tour

- **Full-Coverage HD Walkthrough Video:** [`docs/propily-walkthrough.mp4`](docs/propily-walkthrough.mp4) (`1280×720`, 30 fps H.264, `53s`) — captures the complete 3-route hands-free tour across `/login` credential autofill & automatic sign-in, live UK diary, drag-to-move & drag-to-expand durations, 3-mode London Route Map (`Light · Streets · Satellite`), Smart Route Suggestions, booking drawer, Viewing Inspector + live Edit duration bar, Split Portfolio Map, Immutable Audit Log, live UK DST jump (`29 Mar · GMT→BST`), Multi-Agency Role Switcher, and the passwordless **Applicant Digital Viewing Pass** (`/v/token`) + live zero-PII Reschedule slot picker.
- **Interactive In-App Walkthrough:** Click **Walk me through** at the top of `/login`, the workspace top bar, or `/v/[token]` to watch the live app guide itself across every screen hands-free (with Pause, Prev/Next, and instant `Skip` / `Esc`).
- **5-Minute Live Demo Script:** See [`docs/DEMO_RUNBOOK.md`](docs/DEMO_RUNBOOK.md) for the presenter checklist covering all 8 features and 6 judge attacks.

---

## Why Plain PostgreSQL 16 Instead of 12-Container Self-Hosted Supabase?

Supabase _is_ PostgreSQL underneath (paired with GoTrue, PostgREST, Kong, Realtime, Meta, Studio, Storage, etc.). Self-hosting the full Supabase Compose stack requires 12+ containers, heavy image pulls, and slow cold-starts during evaluation.

Running **`postgres:16-alpine` + Next.js 15 (2 containers)** gives us a ~5-second `docker compose up` while enforcing the **exact same database-layer guarantees**:

- Dedicated non-superuser runtime role (`app_user` with `NOBYPASSRLS`) + `FORCE ROW LEVEL SECURITY` on every table.
- Transaction-scoped `SET LOCAL app.agency_id / app.user_id / app.role` inside `withRls(...)`.
- PostgreSQL `btree_gist` exclusion constraints (`no_property_double_booking`, `no_agent_double_booking`).
- `SECURITY DEFINER` RPCs for authentication and scoped Applicant Magic Links.
- `AFTER INSERT OR UPDATE` triggers for immutable `audit_logs` and real-time `pg_notify` broadcasts.
- 1-to-1 portable to hosted Supabase in production by swapping `app_user_id()` / `app_agency_id()` to `auth.uid()`.

---

## Demo Logins (Click-to-Autofill & Hands-Free Walkthrough on `/login`)

All 8 seeded sandbox accounts across both agencies are listed immediately on `/login`—click any row to auto-fill both email and password into the form (zero copy-pasting) or press **Sign in** for 1-click entry. You can also click **Walk me through** at the top of `/login` or the workspace top bar to launch an animated, hands-free tour across every page and feature.

Shared synthetic demo password: **`PropilyDemo2026!`**

| Agency              | Name             | Role           | Access Scope                                | Email                                  |
| :------------------ | :--------------- | :------------- | :------------------------------------------ | :------------------------------------- |
| **Kensington & Co** | Olivia Hart      | `agency_admin` | Full agency calendar, properties, audit log | `olivia.hart@kensington-demo.co.uk`    |
| **Kensington & Co** | Sarah Jenkins    | `agent`        | Own diary only + agency property booking    | `sarah.jenkins@kensington-demo.co.uk`  |
| **Kensington & Co** | James Chen       | `agent`        | Own diary only + agency property booking    | `james.chen@kensington-demo.co.uk`     |
| **Kensington & Co** | Arthur Pendleton | `landlord`     | Read-only on own 3 properties               | `arthur.pendleton@landlord-demo.co.uk` |
| **Camden Estates**  | Marcus Cole      | `agency_admin` | Full agency calendar, properties, audit log | `marcus.cole@camden-demo.co.uk`        |
| **Camden Estates**  | Hannah Brooks    | `agent`        | Own diary only + agency property booking    | `hannah.brooks@camden-demo.co.uk`      |
| **Camden Estates**  | David Okafor     | `agent`        | Own diary only + agency property booking    | `david.okafor@camden-demo.co.uk`       |
| **Camden Estates**  | Elena Rossi      | `landlord`     | Read-only on own 4 properties               | `elena.rossi@landlord-demo.co.uk`      |

**Sample Applicant Magic Link (no password required):**
`http://localhost:3000/v/demo-magic-kensington-sarah-2`

---

## Architecture Overview

```mermaid
flowchart LR
  UI["Desktop Calendar & Mobile Agenda"] -->|"HTTP + Cookie JWT"| API["Next.js 15 App Router API"]
  Portal["Applicant Magic Link (/v/token)"] -->|"Scoped Token (SHA-256)"| API
  API -->|"SSE /api/events (Agency & Role Filtered)"| UI
  API -->|"withRls(): BEGIN + SET LOCAL + COMMIT"| DB[("PostgreSQL 16 (app_user NOBYPASSRLS)")]
  DB -->|"FORCE RLS + Composite FKs"| Isolation["Tenant & Role Isolation"]
  DB -->|"btree_gist Exclusion Constraints"| NoDouble["Zero Double Bookings"]
  DB -->|"AFTER INSERT/UPDATE Trigger"| Audit["audit_logs + pg_notify"]
```

---

## Features & Attack Defenses

| Requirement / Attack                | How It Works                                                                                                                                                                                                                                                                                                                                                                  |
| :---------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Three Roles**                     | `agency_admin` (full agency + audit log), `agent` (own diary only), `landlord` (read-only own properties).                                                                                                                                                                                                                                                                    |
| **The Data Peek**                   | Every multi-tenant table enforces `FORCE ROW LEVEL SECURITY` (`agency_id = app_agency_id()`). Cross-agency IDs return `404` via API and `0` rows directly in SQL.                                                                                                                                                                                                             |
| **The Double Click**                | Two `EXCLUDE USING gist` constraints prevent overlapping property or agent slots (`WHERE status <> 'cancelled'`), paired with sorted `pg_advisory_xact_lock` so 20 simultaneous requests produce 1 winner (`201`) and 19 `409 Conflict`s.                                                                                                                                     |
| **Live Multi-Window Calendar**      | Interactive Day & Week views with drag-and-drop rescheduling, **drag-to-expand viewing duration** (`15m`–`4h` on cards, empty-slot range drag, and book/edit sliders), live UK time line, and `/api/events` SSE (backed by Postgres `LISTEN/NOTIFY`) showing an animated sync glow across screens—strictly filtered by `agencyId`, `role`, and `userId`.                      |
| **Smart Suggestions + Hybrid Maps** | Ranks top 3 slots by agent working hours, 30-min fit, and Haversine road-adjusted travel buffers, paired with interactive London maps (**Light** (Spotter monochrome default), **Streets**, and **Hybrid Satellite** via zero-key Esri layers + automatic 2D non-WebGL fallback) across the Calendar Route View, Smart Suggestions Studio, Portfolio tab, and Applicant Pass. |
| **Animated Hands-Free Walkthrough** | Click **Walk me through** at the top of `/login` or the workspace header to auto-demo demo-account autofill, sign-in, calendar drag/expand, 3-mode maps, Smart Suggestions, booking, Applicant Pass, Portfolio, and Audit Log without touching the page—instantly pausable or skippable (`Esc`). Recorded in [`docs/propily-walkthrough.mp4`](docs/propily-walkthrough.mp4).  |
| **The Clock Change (UK DST)**       | All instants stored as `TIMESTAMPTZ` (UTC) and projected via Luxon `Europe/London` (`en-GB`). Tested across `2026-03-29` (23h `GMT→BST`) and `2026-10-25` (25h `BST→GMT`); non-existent `01:30` spring gap returns `400`.                                                                                                                                                     |
| **The Stolen Link**                 | 32-byte random tokens stored only as SHA-256 hashes; scoped via `SECURITY DEFINER` RPCs to `confirm`, `reschedule`, or `cancel` that single viewing. Tampered (`404`), revoked (`410`), and expired (`410`) links fail safely.                                                                                                                                                |
| **Small Screen**                    | Thumb-first `375px` mobile agenda with a Next Viewing hero card, travel-gap connectors, 1-tap Call/Maps links, slide-over drawers, and a floating bottom dock.                                                                                                                                                                                                                |

---

## Automated Tests & Quality Gates

Run the full unit and adversarial integration test suite against PostgreSQL:

```bash
docker compose up -d db --wait
npm run db:migrate
npm run db:seed
npm test
```

Includes:

- **20-request concurrent booking test** (same property + same agent across properties)
- **Cross-agency RLS data-peek test** (API + direct SQL under `withRls`)
- **Wrong-role test** (Landlord read-only + cross-landlord isolation; Agent diary isolation)
- **Magic-link security test** (tampered, rotated/revoked, expired, post-cancel)
- **UK DST clock-change test** (`2026-03-29` and `2026-10-25`)
- **Live SSE `LISTEN/NOTIFY` & tenant-filtering tests** (staff + magic-link broadcasts)
- **Variable duration & expansion conflict test** (60m booking, 90m resize, duration preserved on move, `409` on overlapping expansion via GiST)
- **Smart suggestions & calendar-date unit tests**
- Self-hosted variable **Outfit** & **JetBrains Mono** fonts in `public/fonts/` (zero external CDN required for Docker builds)

Quality checks & CI:

- `npm run lint`, `npm run format:check`, `npm run typecheck` (also enforced by `.husky/pre-commit`)
- GitHub Actions workflow in [.github/workflows/ci.yml](.github/workflows/ci.yml)

---

## What Broke and Why

See [docs/WHAT_BROKE_AND_WHY.md](docs/WHAT_BROKE_AND_WHY.md) for detailed post-mortems on:

1. PostgreSQL `40P01` deadlocks under 20-way concurrent GiST exclusion checks
2. Node `en-US` vs `en-GB` `BST`/`GMT+1` formatting on UK DST transition days
3. Cross-agent diary privacy vs. property occupancy in Smart Suggestions
4. Offline Docker font timeouts, map tile/WebGL regressions, and local `5432` port collisions
