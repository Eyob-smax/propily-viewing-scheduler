# 5-Minute Live Demo Runbook

Quick presenter guide for demonstrating **Propily Viewing Scheduler** end-to-end.

- **Pre-recorded full-coverage HD walkthrough video:** [`docs/propily-walkthrough.mp4`](propily-walkthrough.mp4) (`53s`, covering `/login`, all 10 workspace steps including UK DST jump & Role Switcher, and the live `/v/[token]` Applicant Digital Pass)
- **Interactive in-app tour:** Click **Walk me through** at the top of `/login` or the workspace top bar at any time for a hands-free animated tour (press `Esc` or **Skip** to stop immediately).

---

## Pre-Demo Setup (30 Seconds Before)

```bash
docker compose up -d --build --wait
```

Have two browser windows ready:

1. **Window A (Staff — Desktop):** `http://localhost:3000/login`
2. **Window B (Applicant / Second Staff Screen — Mobile width or second tab):** `http://localhost:3000/v/demo-magic-kensington-sarah-2`

---

## Minute-by-Minute Script

### 0:00 – 0:45 · Login Autofill, Roles & Multi-Agency Separation

- Open `/login`: highlight the **8 click-to-autofill demo accounts** across **Kensington & Co** and **Camden Estates** (and mention the top **Walk me through** button / [`propily-walkthrough.mp4`](propily-walkthrough.mp4)).
- Click **Olivia Hart (Agency Admin · Kensington & Co)** → form auto-fills → click **Continue to Diary**.
- Briefly note: every query runs inside `withRls(...)` under non-superuser `app_user` (`NOBYPASSRLS`) with `FORCE ROW LEVEL SECURITY` on all 7 tables.

### 0:45 – 1:45 · Live Multi-Window Sync & Applicant Magic Link

- Show Window A (Kensington diary) next to Window B (`http://localhost:3000/v/demo-magic-kensington-sarah-2`).
- In Window B (passwordless Applicant Digital Pass), click **Confirm** or **Reschedule** → watch Window A immediately flash with the emerald live-sync ring via PostgreSQL `LISTEN/NOTIFY` + `/api/events` SSE **without refreshing**.
- Mention security: 32-byte random tokens stored only as SHA-256 hashes, scoped to a single viewing via `SECURITY DEFINER` RPCs; tampered (`404`), revoked (`410`), and expired (`410`) links fail safely.

### 1:45 – 2:45 · Drag-to-Expand Calendar, 3-Mode Maps & Smart Suggestions

- On the Week calendar: drag a viewing card's **bottom edge** down to expand duration (`15m`–`4h`, guarded by Postgres `btree_gist`) and open **Edit Slot** to show the synced duration drag slider.
- Toggle **Route Map** in the top bar: show daily London stops with travel gaps and switch live between **Light** (monochrome default), **Streets**, and **Satellite** (zero API keys + 2D non-WebGL fallback).
- Open **Smart Suggest**: pick a property and day → top 3 slots ranked by working hours, 30-min fit, and Haversine travel buffers on the map.

### 2:45 – 3:45 · UK DST Clock Changes, Role Switching & Audit Trail

- Click **29 Mar · BST** and **25 Oct · GMT** in the sidebar to show UK `Europe/London` DST handling (`GMT→BST` / `BST→GMT` tags, UTC storage, non-existent `01:30` spring gap rejected with `400`).
- Open **Audit Log** (Admin-only) to show database-trigger records for both staff and applicant changes with before/after JSON diffs.
- Use the bottom-left **Role Switcher** to jump to **Arthur Pendleton (Landlord)** (read-only banner, only his 3 properties) and **Marcus Cole (Camden Estates)** (completely isolated tenant data).

### 3:45 – 5:00 · Live Attack Proof (`npm test`) & Architecture Q&A

- In terminal, run:
  ```bash
  npm test
  ```
- Point out the live adversarial suite passing in ~4 seconds:
  - **20 simultaneous bookings on one slot** → `1× 201`, `19× 409 Conflict` (zero `40P01` deadlocks thanks to sorted `pg_advisory_xact_lock` + dual GiST exclusion constraints).
  - **Cross-agency Data Peek** (API `404` + direct SQL `0` rows under `withRls`).
  - **Wrong Role**, **Stolen/Expired Magic Link**, **UK DST Clock Change**, **Live SSE Tenant Filtering**, and **Variable-Duration Overlap Protection**.
- Close with why **2 containers (`postgres:16-alpine` + Next.js 15)** beats 12-container self-hosted Supabase for fast cold-starts while preserving 1-to-1 RLS/trigger/RPC parity for hosted Supabase.
