# What Broke and Why

Honest engineering notes on real issues that broke during build and QA—and how each was resolved.

## 1. PostgreSQL `40P01` Deadlocks Under 20-Way Concurrent GiST Exclusion Checks

- **What broke:** Firing 20 simultaneous `POST /api/viewings` requests at the same slot (`Promise.all`) prevented every double booking, _but_ 8 of the 19 losing requests failed with PostgreSQL error `40P01` (`deadlock detected` on `ShareLock`) instead of `23P01` (`exclusion_violation`), causing HTTP `500`s and ~8.8s `deadlock_timeout` waits.
- **Why:** `viewings` enforces two independent `EXCLUDE USING gist` constraints (`no_property_double_booking` and `no_agent_double_booking`), so concurrent transactions inserting conflicting tuples can acquire index locks in opposite order.
- **How we fixed it:** Before `INSERT`/`UPDATE`, transactions acquire `pg_advisory_xact_lock` on `(property:{id}, agent:{id})` in **globally sorted key order**. All 20 contenders serialize in ~1s (1× `201`, 19× `409 Conflict`), and `23P01`/`40P01`/`40001` are mapped cleanly to `409`.

## 2. Node `en-US` Locale Returning `GMT+1` Instead of `BST`

- **What broke:** Spring-forward unit tests (`2026-03-29 10:00` UK) returned `'GMT+1'` instead of `'BST'`.
- **How we fixed it:** Pinned `.setLocale('en-GB')` in `utcToLocalParts` (`src/lib/timezone.ts`) and `formatAuditTimestamp` (`src/lib/calendar-dates.ts`), guaranteeing consistent `GMT` / `BST` output across containers and browsers.

## 3. Cross-Agent Diary Privacy vs. Property Availability in Smart Suggestions

- **What broke:** Strict RLS (`agent_id = app_user_id()`) hides colleague viewings so well that Agent A's Smart Suggestions couldn't tell when Agent B already occupied a property slot.
- **How we fixed it:** Added a narrow `SECURITY DEFINER` RPC `get_property_busy_slots(p_property_id, p_from, p_to)` that verifies agency ownership and returns _only_ non-PII `(starts_at, ends_at)` busy windows.

## 4. Offline Docker Build Font Failures & Map Tile / WebGL Regressions

- **What broke:** `next/font/google` timed out during containerized Docker builds, OpenFreeMap's multi-hop vector `style.json` left slide-in route panels blank for 4–7s, Carto raster tiles returned `"API KEY REQUIRED"` watermarks, and `--disable-webgl` browsers dropped to a text box.
- **How we fixed it:** Self-hosted variable **Outfit** & **JetBrains Mono** `.woff2` files in `public/fonts/` for zero-network Docker builds, defaulted host Postgres to `5436:5432` to avoid `5432` collisions, moved MapLibre to an instant inline v8 Esri **Light / Streets / Hybrid Satellite** style (`src/lib/map-layers.ts`) with `ResizeObserver` camera refits, and added a 2D slippy-tile `FallbackTileMap` when WebGL is disabled.
