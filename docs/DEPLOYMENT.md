# Deployment and Data Serving Guide

How to run and deploy PreRead safely under the Cloud9 x JetBrains hackathon data licence, and how the architecture scales to a commercial multi-team product later.

## 1. Licence Constraints That Shape Deployment

Before deploying anything with real match data, keep these binding rules from `AGENTS.md` and `docs/LICENCE_NOTES.md` in mind:

1. **Never commit raw data or derived tables to git** (`.zst`, `.jsonl`, `.parquet`, `.sqlite`, `.duckdb`, trained weights, or copies of `meta/`). Run `bash scripts/check_no_data.sh` before every push.
2. **Never expose raw GRID files or bulk exports publicly.** Organisers confirmed on Discord (19 Nov, 9 Dec, 10 Dec) that:
   - A **password-protected judges' web demo** serving **derived aggregates** is allowed and encouraged (put the password only in the Devpost judge-only testing instructions, never in the public README).
   - A **public demo** may show derived aggregate outputs or synthetic demo data, never raw starter files or raw meta CSVs (`series.csv`, `games.csv`, `rosters.csv`).
   - Any hosted demo built from hackathon data must be torn down when the licence ends (currently the winners-announced date).
3. **`AGENTS.md` owner exception required first, and until then everything stays local:** `AGENTS.md` currently enforces a stricter local-only rule ("never upload it anywhere outside the owner's machine"). Record a narrow owner exception in `AGENTS.md` and `designs.decisions.md` before uploading derived aggregates or Parquet tables to any cloud bucket or host. Until it is recorded, only the local rehearsal (section 3.3, step 3) may run: it uses a synthetic league and Wrangler's local simulation of R2 and the Worker, and nothing reaches Cloudflare. `deploy/option-b/upload.sh --remote` refuses to run unless `PREREAD_EXCEPTION_RECORDED=yes` is set.
4. **Riot assets stay runtime-only:** Official VALORANT minimaps, callouts, and agent visuals load live in the browser from `valorant-api.com` (never committed). Keep the Riot non-endorsement footer visible on every deployment.

---

## 2. How to Serve the Data: Four Options Compared

PreRead's React frontend (`web/src/api.ts`) calls same-origin `/api/*` endpoints (`/api/leagues`, `/api/teams`, `/api/maps`, `/api/scout`, `/api/interpret`, `/api/windows`, `/api/radar`, `/api/mirror`), and falls back cleanly to synthetic demo data when `VITE_DEMO=1` or when `/api/*` is unreachable (never in the judges' build, `VITE_JUDGE=1`, which shows an error instead). That clean boundary gives us four deployment models.

| Option | Where Data Lives | Cost | Licence Risk | Supports Dynamic Game Stats / 2D Replay? | Best For |
|---|---|---|---|---|---|
| **A. Public Synthetic Demo** (Cloudflare Pages, `VITE_DEMO=1`) | Bundled synthetic fixtures only (zero GRID data) | $0 | Zero | Synthetic only | Public portfolio / Devpost landing link |
| **B. Password-Gated Aggregate Snapshot** (one Cloudflare Worker serving the web build and `/api/*` from private R2) | Precomputed API responses in one pack (about 1 MB for the synthetic rehearsal, hard cap 60 MB) in private R2 | $0 | Very low (aggregates only, no frames, no raw feeds, no Parquet, instant teardown) | Scoreboards and round summaries of the newest games per selected team. No 2D replay frames | **Recommended hackathon judges' demo** |
| **C. Password-Gated Dynamic FastAPI + Private R2 Parquet** (Cloudflare Pages/Worker + Fly.io / Railway) | Derived Parquet cache (~150 to 300 MB) in private R2 / mounted volume | ~$5/mo (1 GB RAM VM) | Low-medium (derived Parquet on private cloud host; delete after judging) | Full Game Stats across all games; curated or compact replay frames | **Recommended if judges need dynamic drill-down across all teams/games** |
| **D. Local-Only + Cloudflare Tunnel (`cloudflared`)** | 100% on your Mac (`STL_DATA_DIR` + `~/.cache/preread`) | $0 | Lowest (zero cloud upload) | Full raw Game Stats + on-demand 2D Replay across all 857 series | Live demos or strict zero-upload judging |

### Recommended Setup for the Hackathon (Two-Tier)

1. **Public site (`preread.sidkhuntia.in`):** Deploy **Option A** (Cloudflare Pages built with `VITE_DEMO=1`). Anyone viewing the public repo or Devpost page can explore the full UI immediately with zero data-licence exposure.
2. **Judges' demo (`judge.preread.sidkhuntia.in`, password in Devpost testing instructions only):**
   - Use **Option B**: one Cloudflare Worker (`deploy/option-b/`) that asks for the judge password on every request, serves the web build built with `VITE_JUDGE=1`, and answers `/api/*` from a private R2 bucket holding precomputed aggregates for the selected Cloud9 and major teams. It is $0, cannot crash or run out of memory during judging, never uploads Parquet, raw `.jsonl.zst` files or replay frames, and teardown is one script.
   - Option B has **no 2D replay**: `/api/replay/*` answers 404 `replay_not_in_snapshot` and the app says so. If judges must see replays, use **Option D** for a live session, or **Option C** (private Fly.io / Railway FastAPI container reading derived Parquet from private R2) for the judging window, and tear it down right after winners are announced.
   - The earlier private Hugging Face Space plan (`Dockerfile`, `deploy/worker/`, `scripts/export_host_bundle.py`) is superseded by Option B and is not the plan. Do not upload it.

---

## 3. Step-by-Step Deployment Guides

### 3.1 Local Full-Data Setup (Development and Clean-Machine Judge Run)

Requirements: Python 3.12+, Node 20+, pnpm (or npm), ~300 MB free disk for cache, and the licensed starter repo cloned alongside this repo.

```bash
# 1. Clone starter data outside the repo
git clone <official-starter-repo-url> ../stl-hackathon-2026-grid-starter

# 2. Install Python package with serve + analysis extras
python3 -m venv .venv
source .venv/bin/activate
pip install -e ".[dev,serve,analysis]"

# 3. Extract Parquet tables once into local cache (~/.cache/preread)
export STL_DATA_DIR=../stl-hackathon-2026-grid-starter
export PREREAD_CACHE=~/.cache/preread
python scripts/extract.py

# 4. Run the local FastAPI backend (port 8000)
uvicorn preread.service.api:app --host 127.0.0.1 --port 8000

# 5. In a second terminal, run the Vite frontend (port 5173, proxies /api -> 8000)
cd web && pnpm install && pnpm dev
```

Verify the API is alive: `curl http://127.0.0.1:8000/api/health` should return `{"ok":true}`.

---

### 3.2 Option A: Public Synthetic Demo on Cloudflare Pages (`preread.sidkhuntia.in`)

Zero real data, zero backend server, safe to keep public permanently.

1. Build locally to verify:
   ```bash
   cd web
   pnpm install
   VITE_DEMO=1 pnpm build
   ```
2. Create a Cloudflare Pages project connected to `sidkhuntia/preread`:
   - **Root directory:** `web`
   - **Build command:** `pnpm install --frozen-lockfile && pnpm build`
   - **Build output directory:** `dist`
   - **Environment variables:** `VITE_DEMO=1`, `NODE_VERSION=20`
3. Attach custom domain `preread.sidkhuntia.in` in Cloudflare Pages.
4. Every screen will display the amber **"Synthetic demo data"** badge automatically.

---

### 3.3 Option B: Password-Gated Judges' Snapshot on Cloudflare (one Worker + private R2)

Serves precomputed aggregate API responses only: no replay frames, no raw feeds, no Parquet, nothing committed to git. Code lives in `deploy/option-b/` (Worker `worker.js` and `lib.js`, `selection.toml`, `rehearse.sh`, `upload.sh`, `teardown.sh`, `smoke.mjs`), the exporter in `src/preread/service/snapshot.py` and `scripts/export_aggregates.py`.

**How it fits together**

- The exporter calls the same API functions the local app uses and stores each answer under a key such as `scout/team=T1&map=lotus&side=attack`. All answers sit in one pack file plus `index.json` (key to byte range). Only those two files are uploaded.
- The Worker checks the Basic Auth password on **every** request (web files and `/api/*`; no password set means 503, so it fails closed), then answers `/api/*` with range reads from private R2 and serves the web build from its assets binding. It handles `GET` and `HEAD` only.
- The web build is made with `VITE_JUDGE=1` (`pnpm build:judge`, output `web/dist-judge`, gitignored). In that build there is no synthetic fallback: a missing or invalid answer shows a plain-language error instead of invented numbers.
- A view that was not exported answers 404 `not_in_snapshot`. `/api/replay/*` always answers 404 `replay_not_in_snapshot`, so replays show as unavailable.

**What is included (all set in `deploy/option-b/selection.toml`, unknown keys are errors)**

- Teams: every team whose name starts with `Cloud9` (GC and VCT) plus the top teams by games in each listed league and year (default: Game Changers NA 2026 top 10, VCT Americas 2025 top 8; add more majors the same way). `include_ids` and `exclude_ids` adjust it.
- Maps: every map the selected teams played, or only those in `[maps] include`.
- Per team and map: scouting for both sides, interpret evidence, windows and Change Radar for the newest windows, game list and the scoreboard of each included game.

**Bounds (the export fails loudly instead of silently dropping or oversizing)**

| Limit | Default | Effect |
|---|---|---|
| `max_teams` | 24 | Export fails above it. |
| `max_games_per_team` | 12 | Newest games per team that get a scoreboard and round summary. |
| `radar_windows` | 4 | Newest windows kept; radar is exported for every pair of them. |
| `max_refs_per_placement` | 25 | Caps the round links behind a placement **and behind its nested sequence** (`rounds_refs`, `sequence.roundRefs`). Links to games without a scoreboard in the snapshot are dropped, so every remaining link opens. Counts stay complete, `roundsRefsTotal` gives the full number. |
| `max_total_mb` | 60 | Export fails above it. |

The export also refuses an output directory inside the repo, rejects any `frames`, `keyframes` or `events` field and any replay entry, and checks the pack SHA-256 and every entry range (`scripts/export_aggregates.py --verify DIR`).

**Setup**

`$PREREAD_CACHE` below defaults to `~/.cache/preread`.

0. **Owner exception (owner action).** Record the narrow exception in `AGENTS.md` and `designs.decisions.md`: derived aggregates may sit in a private, password-gated Cloudflare R2 bucket for judging and are deleted when winners are announced. Until then do only step 3.
1. **Choose the selection.** `uv run --extra serve --extra analysis python scripts/export_aggregates.py --list-candidates`, then edit `deploy/option-b/selection.toml`. Warnings tell you if the app's opening view (Game Changers NA 2026) is missing.
2. **Export from the local cache** (default output `$PREREAD_CACHE/judge-snapshot/`, outside git; add `--emit-objects` for a per-entry audit with `jq`, `--strict` to fail on skipped entries):
   ```bash
   uv run --extra serve --extra analysis python scripts/export_aggregates.py
   uv run --extra serve --extra analysis python scripts/export_aggregates.py --verify "$PREREAD_CACHE/judge-snapshot"
   ```
   Read the report: `skipped` entries are views that could not be computed and will be 404 for judges.
3. **Rehearse locally with a synthetic league (no data, no network, no account).** `bash deploy/option-b/rehearse.sh` builds a synthetic cache, exports, builds the judge web app, loads the pack into Wrangler's local R2 simulation, starts `wrangler dev --local` with a throwaway password and runs `smoke.mjs` plus the real judge-mode loaders against it. Add `--keep` to browse it (the password is printed). It writes under `$TMPDIR/preread-rehearsal` and `deploy/option-b/.wrangler/` (gitignored). Remove both afterwards with `bash deploy/option-b/teardown.sh --local` and `rm -rf "${TMPDIR:-/tmp}/preread-rehearsal" web/dist-judge`. The full script passed on 13 Dec 2026 with no typecheck bypass, including 569 local synthetic requests. Nothing was hosted or uploaded.
4. **Build the judge web app:** `cd web && pnpm install --frozen-lockfile && pnpm build:judge` (runs `tsc`, so type errors block the build).
5. **Create the private bucket** (owner, after step 0): `wrangler login`, then `wrangler r2 bucket create preread-judge-aggregates`. Never enable public access or a custom domain on it.
6. **Upload the pack, then the index** (the script orders them so no visitor sees an index without its pack, and records every key in `uploaded-objects.txt` for teardown):
   ```bash
   PREREAD_EXCEPTION_RECORDED=yes bash deploy/option-b/upload.sh --remote "$PREREAD_CACHE/judge-snapshot"
   ```
7. **Deploy and set the password** (secrets are never written to the repo or a file):
   ```bash
   cd deploy/option-b
   wrangler deploy
   wrangler secret put JUDGE_PASS      # required; the Worker serves 503 until it exists
   wrangler secret put JUDGE_USER      # optional, default "judge"
   ```
   The Worker is `preread-judge-r2` on `workers.dev`. A custom domain such as `judge.preread.sidkhuntia.in` needs the commented `[[routes]]` block in `wrangler.toml` and `workers_dev = false`.
8. **Smoke test the live site** (the password comes from the environment, it is not printed): `JUDGE_PASS=... node deploy/option-b/smoke.mjs --base https://<worker-host> --requests "$PREREAD_CACHE/judge-snapshot/requests.json"`. It checks 401 without or with a wrong password for the page, the built assets and the API, every exported request, and the replay 404. Then check by hand at `1280x800`, `1440x900` and `390x844`.
9. **Share access safely:** the URL and credentials go only into the Devpost judge-only testing instructions.
10. **Update the data later:** repeat steps 2 and 6. Index and pack are versioned together; an old pack stays in R2 until teardown (it is listed in `uploaded-objects.txt`). The Worker caches the index for 60 seconds.

**Teardown (after winners are announced, or earlier if the licence ends)**

```bash
bash deploy/option-b/teardown.sh --remote "$PREREAD_CACHE/judge-snapshot"   # asks first; deletes uploaded objects, the bucket and the Worker
bash deploy/option-b/teardown.sh --local                                  # removes local Wrangler state
rm -rf "$PREREAD_CACHE/judge-snapshot" web/dist-judge
```

Then remove any custom domain or route in the Cloudflare dashboard, confirm R2 and Workers are empty, and remove the password from the Devpost instructions.

**Checks:** `uv run --extra serve --extra analysis --extra dev pytest tests/test_snapshot.py tests/test_snapshot_worker.py` (selection, bounds including nested links, key parity between Python and the Worker, Worker routes, validation errors) and `cd deploy/option-b && node --test test/*.test.mjs`.

---

### 3.4 Option C: Password-Gated Dynamic FastAPI Backend + Private R2 Parquet (Fly.io or Railway)

Use this option if judges need dynamic queries across all 857 series (for example, dynamic Game Stats Explorer across every team and map).

**Prerequisite:** Same narrow owner exception in `AGENTS.md` for derived Parquet tables in private storage, with post-judging teardown.

1. **Upload only derived Parquet tables to a private R2 bucket (`preread-judge-cache`):**
   - Upload `~/.cache/preread/{rounds,casts,kills,damages}.parquet` plus a minimal stripped lookup JSON (team ID -> display name, series ID -> event/date; do not expose raw `meta/*.csv` verbatim).
   - Never upload `val/*.jsonl.zst` or `val-ability-supplements/*.jsonl.zst` unless you specifically need on-demand raw stream replay for all series.
2. **Containerise the FastAPI service (`Dockerfile`, ~1 GB RAM VM):**
   - Base image: `python:3.12-slim`
   - Install package: `pip install --no-cache-dir ".[serve,analysis]"`
   - Entrypoint downloads the Parquet files from private R2 into `/tmp/preread-cache` at container boot using scoped read-only R2 secrets (`R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `PREREAD_CACHE=/tmp/preread-cache`), then launches:
     ```bash
     uvicorn preread.service.api:app --host 0.0.0.0 --port 8000 --workers 1
     ```
   - Use `--workers 1` so the in-memory `lru_cache` tables (`casts`, `rounds`, `_scout_cached`, `interpret_for`) are loaded once instead of duplicated across workers (keeps RAM around 500 to 800 MB).
3. **Lock down the backend:**
   - Require a shared secret header (`X-PreRead-Edge-Token`) on FastAPI so nobody can hit the Fly.io / Railway URL directly.
   - Put a Cloudflare Worker on `judge.preread.sidkhuntia.in` that enforces judge Basic Auth / Cloudflare Access and forwards `/api/*` with `X-PreRead-Edge-Token` to the backend.
4. **Teardown after judging:** Destroy the Fly.io/Railway app, delete its volume, and empty/delete the private R2 bucket.

---

### 3.5 Option D: Zero-Upload Live Demo via Cloudflare Tunnel (`cloudflared`)

If you want 100% of data to stay strictly on your Mac (zero cloud upload) for a live demo session:

1. Start FastAPI (`uvicorn preread.service.api:app --host 127.0.0.1 --port 8000`) and build/serve `web/dist` (or Vite preview proxying `/api`).
2. Run a named Cloudflare Tunnel (`cloudflared tunnel run preread-demo`) pointing `demo.preread.sidkhuntia.in` at your local port, protected by Cloudflare Access.
3. Stop the tunnel as soon as the live session ends. (Avoid relying on a tunnel alone for asynchronous judging, since laptop sleep or Wi-Fi drops break access.)

---

## 4. Path to Commercial Multi-Team Deployment (Post-Hackathon)

When PreRead moves beyond hackathon data to commercial team-licensed or scrim data:

- **Ingest pipeline:** Async background worker (e.g., Celery / Temporal / Cloudflare Queues + Python container) that ingests new match feeds or scrim logs into per-organisation Parquet partitions on R2/S3 and refreshes DuckDB / Postgres metadata.
- **Storage isolation:** Every table partitioned by `org_id` and `dataset_scope` (`public_pro` vs `private_scrims`) with row-level tenant isolation so Cloud9's private scrims never mix with another customer's cache.
- **API and Caching:** FastAPI behind Cloudflare Workers edge auth (JWT / org RBAC) with Redis or R2-backed precomputed placement/radar snapshots invalidated only when a new match is ingested.
- **Frontend:** Same React + TypeScript app on Cloudflare Pages, unchanged API contract.

---

## 5. Status (13 Dec 2026)

| Piece | State |
|---|---|
| Public synthetic demo (Option A) | Live at https://preread-ilg.pages.dev (Cloudflare Pages project `preread`). Custom domain `preread.sidkhuntia.in` not yet attached. |
| Judges' snapshot (Option B: Worker, private R2, password) | **Not live.** The owner exception is recorded in `AGENTS.md` and `designs.decisions.md` (13 Dec 2026). The real snapshot (2883 entries, 10.17 MB, 18 teams including Cloud9 and Cloud9 GC, 13 maps, 156 games; Cloud9 GC Lotus attack 42 of 76 rounds) is exported and verified in `$PREREAD_CACHE/judge-snapshot`. The judge web build passes with the type check. The real snapshot passed a local rehearsal (Wrangler local R2 and Worker, throwaway password): 401 without or with a wrong password for page, assets and API, all 2883 exported requests answered, replay 404. **Blocked at the bucket:** R2 is not enabled on the owner's Cloudflare account (`wrangler r2 bucket list` fails with error 10042), and enabling it is a dashboard action that asks for a payment method. Nothing was uploaded, no bucket or Worker exists. The judge password is in `~/.config/preread/judge-password` (mode 600). Remaining steps are in the Notes item "ACTION: enable R2 on Cloudflare, then finish the judges' deploy". |
| Hugging Face Space plan (`Dockerfile`, `deploy/worker/`, `scripts/export_host_bundle.py`) | Superseded by Option B. Not to be uploaded. |

## 6. Judges' build: owner steps

The Worker enforces the password on the web files and on `/api/*`, and R2 stays private, so the derived aggregates in it are never public.

1. Done (13 Dec 2026): the narrow exception is recorded in `AGENTS.md` and `designs.decisions.md` (step 0 in section 3.3).
2. Steps 1 to 4 of section 3.3 (selection, export, local rehearsal, judge build) are done for the real snapshot. Enable R2 in the Cloudflare dashboard, then run steps 5 to 8 (bucket, upload, secret, deploy, smoke test). Set the secret before `wrangler deploy` so the Worker never runs without a password, and use `wrangler secret put JUDGE_PASS < ~/.config/preread/judge-password` so the password is never typed or printed.
3. Test from a private window: 401 without the password, the app with it, and `390x844` mobile.
4. After winners are announced: run the teardown in section 3.3 and remove the password from Devpost.

## 7. Pre-Deployment Checklist

- [ ] `bash scripts/check_no_data.sh` passes with zero matches.
- [ ] `pytest` and `cd web && pnpm test && pnpm build` pass cleanly.
- [ ] No secrets, tokens, passwords, or `.env` files are tracked in git.
- [ ] Riot non-endorsement footer is visible on every page.
- [ ] Tested at `1280x800`, `1440x900`, and `390x844` with zero horizontal overflow or clipped text.
- [ ] If hosting real derived aggregates: narrow exception recorded in `AGENTS.md`, password placed only in Devpost judge-only instructions, and calendar reminder set to tear down after winners are announced.
