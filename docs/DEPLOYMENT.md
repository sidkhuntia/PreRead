# Deployment and Data Serving Guide

How to run and deploy PreRead safely under the Cloud9 x JetBrains hackathon data licence, and how the architecture scales to a commercial multi-team product later.

## Synthetic focus preview

On `preview/focus-plan`, run `cd web && pnpm build:demo && pnpm check:demo` with Chrome installed. The check uses a local Vite preview, exercises the page at three sizes and rejects match API requests. Add `--screens` to the check command to refresh README images. Publish only `web/dist-demo` to the existing Pages project with `wrangler pages deploy dist-demo --project-name preread --branch preview/focus-plan` from the web directory. Open `/?mode=mirror`. Leave the production project branch, judge Worker and KV untouched.


## 1. Licence Constraints That Shape Deployment

Before deploying anything with real match data, keep these binding rules from `AGENTS.md` and `docs/LICENCE_NOTES.md` in mind:

1. **Never commit raw data or derived tables to git** (`.zst`, `.jsonl`, `.parquet`, `.sqlite`, `.duckdb`, trained weights, or copies of `meta/`). Run `bash scripts/check_no_data.sh` before every push.
2. **Never expose raw GRID files or bulk exports publicly.** Organisers confirmed on Discord (19 Nov, 9 Dec, 10 Dec) that:
   - A **password-protected judges' web demo** serving **derived aggregates** is allowed and encouraged (put the password only in the Devpost judge-only testing instructions, never in the public README).
   - A **public demo** may show derived aggregate outputs or synthetic demo data, never raw starter files or raw meta CSVs (`series.csv`, `games.csv`, `rosters.csv`).
   - Any hosted demo built from hackathon data must be torn down when the licence ends (currently the winners-announced date).
3. **`AGENTS.md` owner exception, recorded 13 Dec 2026:** `AGENTS.md` otherwise says derived data never leaves the owner's machine. The narrow exception covers only the curated aggregate snapshot, in ONE private Workers KV namespace (`preread-judge-aggregates`, free plan), served only by the password-gated Worker `preread-judge-r2`. It replaced the earlier R2 permission the same day; no R2 bucket is created. Anything else (raw files, Parquet, frames, replays, weights, caches) still never leaves the machine. `deploy/option-b/upload.sh --remote` refuses to run unless `PREREAD_EXCEPTION_RECORDED=yes` is set.
4. **Riot assets stay runtime-only:** Official VALORANT minimaps, callouts, and agent visuals load live in the browser from `valorant-api.com` (never committed). Keep the Riot non-endorsement footer visible on every deployment.

---

## 2. How to Serve the Data: Four Options Compared

PreRead's React frontend (`web/src/api.ts`) calls same-origin `/api/*` endpoints (`/api/leagues`, `/api/teams`, `/api/maps`, `/api/scout`, `/api/interpret`, `/api/windows`, `/api/radar`, `/api/mirror`), and falls back cleanly to synthetic demo data when `VITE_DEMO=1` or when `/api/*` is unreachable (never in the judges' build, `VITE_JUDGE=1`, which shows an error instead). That clean boundary gives us four deployment models.

| Option | Where Data Lives | Cost | Licence Risk | Supports Dynamic Game Stats / 2D Replay? | Best For |
|---|---|---|---|---|---|
| **A. Public Synthetic Demo** (Cloudflare Pages, `VITE_DEMO=1`) | Bundled synthetic fixtures only (zero GRID data) | $0 | Zero | Synthetic only | Public portfolio / Devpost landing link |
| **B. Password-Gated Aggregate Snapshot** (one Cloudflare Worker serving the web build and `/api/*` from private Workers KV) | Precomputed API responses in one pack (10.17 MB for the real snapshot, hard cap 60 MB), cut into 256 KiB chunks in a private KV namespace | $0 | Very low (aggregates only, no frames, no raw feeds, no Parquet, instant teardown) | Scoreboards and round summaries of the newest games per selected team. No 2D replay frames | **Recommended hackathon judges' demo** |
| **C. Password-Gated Dynamic FastAPI + Private R2 Parquet** (Cloudflare Pages/Worker + Fly.io / Railway) | Derived Parquet cache (~150 to 300 MB) in private R2 / mounted volume | ~$5/mo (1 GB RAM VM) | Low-medium (derived Parquet on private cloud host; delete after judging) | Full Game Stats across all games; curated or compact replay frames | **Recommended if judges need dynamic drill-down across all teams/games** |
| **D. Local-Only + Cloudflare Tunnel (`cloudflared`)** | 100% on your Mac (`STL_DATA_DIR` + `~/.cache/preread`) | $0 | Lowest (zero cloud upload) | Full raw Game Stats + on-demand 2D Replay across all 857 series | Live demos or strict zero-upload judging |

### Recommended Setup for the Hackathon (Two-Tier)

1. **Public site (`preread.sidkhuntia.in`):** Deploy **Option A** (Cloudflare Pages built with `VITE_DEMO=1`). Anyone viewing the public repo or Devpost page can explore the full UI immediately with zero data-licence exposure.
2. **Judges' demo (`judge.preread.sidkhuntia.in`, password in Devpost testing instructions only):**
   - Use **Option B**: one Cloudflare Worker (`deploy/option-b/`) that asks for the judge password on every request, serves the web build built with `VITE_JUDGE=1`, and answers `/api/*` from a private Workers KV namespace holding precomputed aggregates for the selected Cloud9 and major teams. It is $0, cannot crash or run out of memory during judging, never uploads Parquet, raw `.jsonl.zst` files or replay frames, and teardown is one script.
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

### 3.3 Option B: Password-Gated Judges' Snapshot on Cloudflare (one Worker + private Workers KV)

Serves precomputed aggregate API responses only: no replay frames, no raw feeds, no Parquet, nothing committed to git. Code lives in `deploy/option-b/` (Worker `worker.js` and `lib.js`, KV layout `kv-layout.js`, staging `kv-pack.mjs`, `selection.toml`, `rehearse.sh`, `upload.sh`, `deploy.sh`, `teardown.sh`, `smoke.mjs`), the exporter in `src/preread/service/snapshot.py` and `scripts/export_aggregates.py`. KV replaced R2 on 13 Dec 2026 because R2 needs a payment method on the account and KV is free.

**How it fits together**

- The exporter calls the same API functions the local app uses and stores each answer under a key such as `scout/team=T1&map=lotus&side=attack`. All answers sit in one pack file plus `index.json` (key to byte range).
- KV has no range reads, so `kv-pack.mjs` cuts the pack into 256 KiB chunks (lossless, re-joined and compared before anything is written). KV keys: `s/<id>/c<n>` (chunks), `s/<id>/index`, `s/<id>/manifest` (chunk count and a SHA-256 per chunk, plus the pack and index SHA-256), and one pointer `active`. `<id>` is the first 16 hex characters of the index SHA-256. Every key except `active` is immutable.
- **Consistency.** KV is eventually consistent (up to about a minute). The uploader writes the new immutable keys, reads every one back through the API and compares bytes, and only then writes `active`. The Worker reads `active` (re-checked every 30 s per isolate), then the manifest and index (hash checked), then only the one or two chunks an answer needs (hash checked, up to 16 kept per isolate). A reader therefore sees the old complete snapshot, the new complete snapshot, or a 503 `snapshot_unavailable`, never a mix. A missing pointer, key, chunk, hash mismatch or missing binding is a 503; the password gate runs first and a missing password is a 503 for everything.
- **Free-plan budget.** An upload is 42 writes for the real snapshot (limit 1,000 a day); the script refuses above 900 writes. Storage 10.5 MB (limit 1 GB). Reads: at most about two KV reads per API request on a cold isolate and none when the chunks are cached (limit 100,000 a day). Each Worker request does a few milliseconds of CPU, inside the free 10 ms.
- The Worker checks the Basic Auth password on **every** request (web files and `/api/*`; no password set means 503, so it fails closed), then answers `/api/*` from KV and serves the web build from its assets binding. It handles `GET` and `HEAD` only.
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

0. **Owner exception.** Recorded 13 Dec 2026 in `AGENTS.md` and `designs.decisions.md` (private KV namespace, aggregates only, torn down when winners are announced). Without it only step 3 may run.
1. **Choose the selection.** `uv run --extra serve --extra analysis python scripts/export_aggregates.py --list-candidates`, then edit `deploy/option-b/selection.toml`. Warnings tell you if the app's opening view (Game Changers NA 2026) is missing.
2. **Export from the local cache** (default output `$PREREAD_CACHE/judge-snapshot/`, outside git; add `--emit-objects` for a per-entry audit with `jq`, `--strict` to fail on skipped entries):
   ```bash
   uv run --extra serve --extra analysis python scripts/export_aggregates.py
   uv run --extra serve --extra analysis python scripts/export_aggregates.py --verify "$PREREAD_CACHE/judge-snapshot"
   ```
   Read the report: `skipped` entries are views that could not be computed and will be 404 for judges.
3. **Rehearse locally with a synthetic league (no data, no network, no account).** `bash deploy/option-b/rehearse.sh` builds a synthetic cache, exports, builds the judge web app (with `tsc`), loads the pack into Wrangler's local KV simulation through `upload.sh --local`, starts `wrangler dev --local` with a throwaway password and runs `smoke.mjs` plus the real judge-mode loaders against it. Add `--keep` to browse it (the password is printed). It writes under `$TMPDIR/preread-rehearsal` and `deploy/option-b/.wrangler/` (gitignored). Remove both afterwards with `bash deploy/option-b/teardown.sh --local x` and `rm -rf "${TMPDIR:-/tmp}/preread-rehearsal" web/dist-judge`. The same local path can run the real snapshot: `upload.sh --local "$PREREAD_CACHE/judge-snapshot"` and `wrangler dev --local` with the password in a mode 600 `.dev.vars` (gitignored).
4. **Build the judge web app:** `cd web && pnpm install --frozen-lockfile && pnpm build:judge` (runs `tsc`, so type errors block the build).
5. **Upload the chunks, then activate** (creates the private namespace `preread-judge-aggregates` on first use after `wrangler login`; never gives it a public route; records every key in `uploaded-objects.txt`):
   ```bash
   PREREAD_EXCEPTION_RECORDED=yes bash deploy/option-b/upload.sh --remote "$PREREAD_CACHE/judge-snapshot"
   ```
6. **Deploy with the password in the same step** (the secret travels with the deploy through `--secrets-file`, so the Worker never exists without it; the password comes from a mode 600 file and is never printed or typed):
   ```bash
   bash deploy/option-b/deploy.sh ~/.config/preread/judge-password
   ```
   The Worker is `preread-judge-r2` on `workers.dev`. `deploy.sh` writes the real namespace id into the gitignored `wrangler.deploy.toml`; the committed `wrangler.toml` holds a placeholder. A custom domain such as `judge.preread.sidkhuntia.in` needs the commented `[[routes]]` block in `wrangler.toml` and `workers_dev = false`.
7. **Smoke test the live site** (the password comes from the environment, it is not printed): `JUDGE_PASS="$(cat ~/.config/preread/judge-password)" node deploy/option-b/smoke.mjs --base https://<worker-host> --requests "$PREREAD_CACHE/judge-snapshot/requests.json"`. It checks 401 without or with a wrong password for the page, the built assets and the API, every exported request, and the replay 404. Then check by hand at `1280x800`, `1440x900` and `390x844`.
8. **Share access safely:** the URL and credentials go only into the Devpost judge-only testing instructions.
9. **Update the data later:** repeat steps 2 and 5. A new export has a new `<id>`, so nothing is overwritten; `active` moves only after every new key reads back correctly. Old ids stay in KV until teardown (each upload adds about 11 MB, well inside 1 GB). The Worker re-reads `active` every 30 seconds.

**Teardown (after winners are announced, or earlier if the licence ends)**

```bash
bash deploy/option-b/teardown.sh --remote "$PREREAD_CACHE/judge-snapshot"   # asks first; deletes the Worker and the KV namespace with every key
bash deploy/option-b/teardown.sh --local x                                # removes local Wrangler state
rm -rf "$PREREAD_CACHE/judge-snapshot" web/dist-judge ~/.config/preread/judge-password
```

Then remove any custom domain or route in the Cloudflare dashboard, confirm Workers and KV are empty, and remove the password from the Devpost instructions.

**Checks:** `uv run --extra serve --extra analysis --extra dev pytest tests/test_snapshot.py tests/test_snapshot_worker.py` (selection, bounds including nested links, key parity between Python and the Worker, Worker routes, validation errors) and `cd deploy/option-b && node --test test/*.test.mjs` (gate, API parity, chunk spanning, integrity and fail-closed cases, staging).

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
| Public synthetic demo (Option A) | Live at https://preread-ilg.pages.dev (Cloudflare Pages project `preread`). Custom domain `preread.sidkhuntia.in` not yet attached. Untouched by the judges' deploy. |
| Judges' snapshot (Option B: Worker, private Workers KV, password) | **Live** on workers.dev as `preread-judge-r2` (free plan; the full URL is kept out of this public repo, see the owner Notes and the Devpost field). Snapshot id `297114c3cc229c43`: 2883 entries, 10.17 MB, 39 chunks of 256 KiB, 18 teams including Cloud9 and Cloud9 GC, 13 maps, 156 games. 42 KV writes, each read back and compared before `active` was written. Checked live on deploy day: 401 without the password or with a wrong one for the page, a built asset and the API; with it, the app shell, both built assets, all 2883 exported requests, the judge-mode loaders, and Cloud9 GC Lotus attack (Viper Toxic Screen, 42 of 76 rounds, 7 games, 18 placements). Scoreboard of a game: 10 players, 20 rounds. `/api/replay/*` is 404 `replay_not_in_snapshot`, and a view outside the snapshot is 404 `not_in_snapshot`. Not checked: the live site in a browser at 1280x800 and 390x844 (no web code changed for this deploy, and a browser login was not scripted). The password is in `~/.config/preread/judge-password` (mode 600). |
| Hugging Face Space plan (`Dockerfile`, `deploy/worker/`, `scripts/export_host_bundle.py`) | Superseded by Option B. Not to be uploaded. |

**Limits worth knowing.** KV is eventually consistent, so a re-upload takes up to about a minute to show everywhere; during that time a judge sees the previous complete snapshot or a 503, never a mix. A damaged or missing snapshot is a 503, not invented data. The free plan allows 100,000 KV reads a day and 1,000 writes a day, and the Worker needs 10 ms of CPU per request or less; a judging window is far below these. There is no replay in this build by design. A mobile and desktop visual pass of the live site is still to be done by hand.

## 6. Judges' build: owner steps

The Worker enforces the password on the web files and on `/api/*`, and the KV namespace has no public URL, so the derived aggregates in it are never public.

1. Done (13 Dec 2026): the narrow exception (private KV, replacing R2) is recorded in `AGENTS.md` and `designs.decisions.md`; the snapshot is uploaded and the Worker is live.
2. Put the URL and the password (from `~/.config/preread/judge-password`) into the Devpost judge-only testing instructions, Case 1 in `docs/DEVPOST.md`. Nowhere else.
3. Test from a private window: 401 without the password, the app with it, and `390x844` mobile.
4. After winners are announced: run the teardown in section 3.3 and remove the password from Devpost.

## 7. Pre-Deployment Checklist

- [ ] `bash scripts/check_no_data.sh` passes with zero matches.
- [ ] `pytest` and `cd web && pnpm test && pnpm build` pass cleanly.
- [ ] No secrets, tokens, passwords, or `.env` files are tracked in git.
- [ ] Riot non-endorsement footer is visible on every page.
- [ ] Tested at `1280x800`, `1440x900`, and `390x844` with zero horizontal overflow or clipped text.
- [ ] If hosting real derived aggregates (done: private KV namespace): narrow exception recorded in `AGENTS.md`, password placed only in Devpost judge-only instructions, and calendar reminder set to tear down after winners are announced.
