# What Broke and Why

Honest engineering notes on four real issues that broke during build and adversarial testing—and how each was fixed.

## 1. PostgreSQL `40P01` Deadlocks Under 20-Way Concurrent GiST Exclusion Checks

- **What broke:** When running our 20-simultaneous-request test (`Promise.all` firing 20 concurrent `POST /api/viewings` requests at the exact same slot), zero double bookings ever succeeded, _but_ 8 of the 19 losing requests failed with PostgreSQL error `40P01` (`deadlock detected` waiting on `ShareLock` while checking the GiST exclusion constraints) instead of `23P01` (`exclusion_violation`). That caused HTTP `500` responses for those 8 contenders and took ~8.8s waiting on `deadlock_timeout`.
- **Why:** `viewings` enforces two independent `EXCLUDE USING gist` constraints (`no_property_double_booking` and `no_agent_double_booking`). When 20 uncommitted transactions insert overlapping tuples concurrently, transactions can acquire tuple/index locks in opposite check order and trigger Postgres deadlock detection.
- **How we fixed it:** Before `INSERT`/`UPDATE` in `POST /api/viewings` and `PATCH /api/viewings/[id]`, we acquire transaction-scoped `pg_advisory_xact_lock` on `(property:{id}, agent:{id})` in **globally sorted key order**. All 20 contenders serialize cleanly in ~100ms, the winner commits, and every loser hits `23P01` (`exclusion_violation`) inside PostgreSQL. As defense-in-depth, the API also maps `23P01`, `40P01`, and `40001` to `409 Conflict`.

## 2. Node `en-US` Locale Returning `GMT+1` Instead of `BST`

- **What broke:** Our UK spring-forward unit test (`2026-03-29 10:00` in `Europe/London`) failed on `offsetName`: Luxon returned `'GMT+1'` instead of `'BST'`.
- **Why:** In Node.js under default `en-US` ICU locale, `DateTime.offsetNameShort` formats British Summer Time as `GMT+1` unless the locale is explicitly British English.
- **How we fixed it:** Pinned `.setLocale('en-GB')` inside `utcToLocalParts` (`src/lib/timezone.ts`) and `formatAuditTimestamp` (`src/lib/calendar-dates.ts`), ensuring `GMT` and `BST` render consistently in every container and browser environment.

## 3. Cross-Agent Diary Privacy vs. Property Availability in Smart Suggestions

- **What broke:** Strict RLS on `viewings` (`agent_id = app_user_id()`) properly blocks Agent A from opening Agent B's diary—but when Agent A ran Smart Suggestions for a property, they couldn't see that Agent B already had a viewing at that property, so Smart Suggestions could recommend an already-occupied property slot.
- **Why:** Querying `viewings` directly as Agent A only returns Agent A's rows due to `FORCE ROW LEVEL SECURITY`.
- **How we fixed it:** Added a narrow `SECURITY DEFINER` Postgres RPC `get_property_busy_slots(p_property_id, p_from, p_to)` that verifies the property belongs to `app_agency_id()` and returns _only_ non-PII `(starts_at, ends_at)` intervals—never applicant details or which colleague holds the booking.

## 4. Local Port `5432` Collisions & MapLibre v6 Worker Bundling

- **What broke:** Port `5432` on the host machine was already bound by another container, and MapLibre GL v6 requires Vite-style `?url` module worker imports that complicate Next.js standalone bundling.
- **How we fixed it:** Defaulted the host-side Postgres port mapping in `docker-compose.yml` to `${POSTGRES_PORT:-5436}:5432` while keeping internal Docker networking on `db:5432`, and pinned `maplibre-gl@^5.24.1` (inline Blob worker) with a clean SVG fallback if WebGL is unavailable.
