# Deployment and Data Serving Guide

How to run and deploy PreRead safely under the Cloud9 x JetBrains hackathon data licence, and how the architecture scales to a commercial multi-team product later.

## 1. Licence Constraints That Shape Deployment

Before deploying anything with real match data, keep these binding rules from `AGENTS.md` and `docs/LICENCE_NOTES.md` in mind:

1. **Never commit raw data or derived tables to git** (`.zst`, `.jsonl`, `.parquet`, `.sqlite`, `.duckdb`, trained weights, or copies of `meta/`). Run `bash scripts/check_no_data.sh` before every push.
2. **Never expose raw GRID files or bulk exports publicly.** Organisers confirmed on Discord (19 Nov, 9 Dec, 10 Dec) that:
   - A **password-protected judges' web demo** serving **derived aggregates** is allowed and encouraged (put the password only in the Devpost judge-only testing instructions, never in the public README).
   - A **public demo** may show derived aggregate outputs or synthetic demo data, never raw starter files or raw meta CSVs (`series.csv`, `games.csv`, `rosters.csv`).
   - Any hosted demo built from hackathon data must be torn down when the licence ends (currently the winners-announced date).
3. **`AGENTS.md` owner exception required first:** `AGENTS.md` currently enforces a stricter local-only rule ("never upload it anywhere outside the owner's machine"). Record a narrow owner exception in `AGENTS.md` and `designs.decisions.md` before uploading derived aggregates or Parquet tables to any cloud bucket or host.
4. **Riot assets stay runtime-only:** Official VALORANT minimaps, callouts, and agent visuals load live in the browser from `valorant-api.com` (never committed). Keep the Riot non-endorsement footer visible on every deployment.

---

## 2. How to Serve the Data: Four Options Compared

PreRead's React frontend (`web/src/api.ts`) calls same-origin `/api/*` endpoints (`/api/leagues`, `/api/teams`, `/api/maps`, `/api/scout`, `/api/interpret`, `/api/windows`, `/api/radar`, `/api/mirror`), and falls back cleanly to synthetic demo data when `VITE_DEMO=1` or when `/api/*` is unreachable. That clean boundary gives us four deployment models.

| Option | Where Data Lives | Cost | Licence Risk | Supports Dynamic Game Stats / 2D Replay? | Best For |
|---|---|---|---|---|---|
| **A. Public Synthetic Demo** (Cloudflare Pages, `VITE_DEMO=1`) | Bundled synthetic fixtures only (zero GRID data) | $0 | Zero | Synthetic only | Public portfolio / Devpost landing link |
| **B. Password-Gated Static Aggregate Snapshot** (Cloudflare Pages + Worker + private R2) | Precomputed JSON aggregates (~1 to 5 MB) in private R2 | $0 | Very low (no raw feeds, no Parquet, instant teardown) | Curated showcase games only (pre-exported) | **Recommended hackathon judges' demo** |
| **C. Password-Gated Dynamic FastAPI + Private R2 Parquet** (Cloudflare Pages/Worker + Fly.io / Railway) | Derived Parquet cache (~150 to 300 MB) in private R2 / mounted volume | ~$5/mo (1 GB RAM VM) | Low-medium (derived Parquet on private cloud host; delete after judging) | Full Game Stats across all games; curated or compact replay frames | **Recommended if judges need dynamic drill-down across all teams/games** |
| **D. Local-Only + Cloudflare Tunnel (`cloudflared`)** | 100% on your Mac (`STL_DATA_DIR` + `~/.cache/preread`) | $0 | Lowest (zero cloud upload) | Full raw Game Stats + on-demand 2D Replay across all 857 series | Live demos or strict zero-upload judging |

### Recommended Setup for the Hackathon (Two-Tier)

1. **Public site (`preread.sidkhuntia.in`):** Deploy **Option A** (Cloudflare Pages built with `VITE_DEMO=1`). Anyone viewing the public repo or Devpost page can explore the full UI immediately with zero data-licence exposure.
2. **Judges' demo (`judge.preread.sidkhuntia.in`, password in Devpost testing instructions only):**
   - Start with **Option B** (Cloudflare Pages + Worker password gate + private R2 bucket holding precomputed aggregate JSON). It is $0, loads in under 50 ms, cannot crash or OOM during judging, never uploads Parquet or raw `.jsonl.zst` files, and takes 10 seconds to delete after winners are announced.
   - If we ship the **Raw Game Stats Explorer + 2D Tactical Minimap Replay** before judging, either:
     - Pre-export compact JSON bundles for a curated set of showcase games (e.g., Cloud9 GC Lotus and Haven games) into the same private R2 bucket (stays on **Option B**, $0), OR
     - Switch the judge `/api/*` upstream to **Option C** (private Fly.io / Railway FastAPI container reading derived Parquet from private R2) for the judging window, and tear down the container + bucket immediately after winners are announced.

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

### 3.3 Option B: Password-Gated Judges' Demo on Cloudflare (Pages + Worker + Private R2)

Serves real derived aggregates only (never raw feeds, never Parquet, never committed to git).

**Prerequisite:** Owner records a narrow exception in `AGENTS.md` allowing derived aggregate JSON in a private, password-gated Cloudflare R2 bucket for judging, to be deleted after winners are announced.

1. **Precompute aggregate JSON locally (from `~/.cache/preread`):**
   - Build a small local exporter script (e.g., `scripts/export_aggregates.py`, kept in repo; outputs written to `~/.cache/preread/export/`, outside git) that calls `api.leagues()`, `api.maps()`, `api.mirror()`, `api.teams(...)`, `api._scout_cached(...)`, `api.interpret_for(...)`, `api.windows(...)`, and `api._radar_cached(...)` for the target leagues (e.g., Game Changers NA 2026 + Cloud9 VCT 2025) and writes deterministic JSON keys:
     - `leagues.json`
     - `maps.json`
     - `mirror.json`
     - `teams/{map}__{league}__{year}.json`
     - `scout/{team}__{map}__{side}.json`
     - `interpret/{map}__{team}.json`
     - `windows/{team}__{map}.json`
     - `radar/{team}__{map}__{side}__{ref}__{cur}.json`
2. **Upload aggregate JSON to a private Cloudflare R2 bucket (`preread-judge-aggregates`):**
   - Keep public bucket access **disabled**.
   - Upload locally via `wrangler r2 object put` (or `rclone` pointed at `~/.cache/preread/export/`).
3. **Deploy the frontend + Worker gate (`judge.preread.sidkhuntia.in`):**
   - Build `web/dist` **without** `VITE_DEMO=1`.
   - Protect the entire site (both static assets and `/api/*`) with either **Cloudflare Access** (email OTP / service token) or a **Cloudflare Worker** enforcing HTTP Basic Auth (`JUDGE_USER` / `JUDGE_PASS` stored as Wrangler secrets, never committed).
   - Map each `/api/*` route in the Worker to the matching object key in the private R2 bucket and return `application/json` with `Cache-Control: private, max-age=300`.
4. **Share access safely:**
   - Put the URL and judge credentials **only** in the Devpost judge-only testing instructions field.
   - Verify the live site at `1280x800`, `1440x900`, and `390x844`.
5. **Post-judging teardown:**
   - Delete all objects in `preread-judge-aggregates`, delete the R2 bucket, and disable the `judge.preread.sidkhuntia.in` Worker route once winners are announced.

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
| Judges' build (private Hugging Face Space + Worker) | Code ready: `Dockerfile`, `deploy/worker/`, `scripts/export_host_bundle.py`. Not uploaded: needs the AGENTS.md exception and owner accounts, see section 6. |

## 6. Judges' build: owner steps

The Worker enforces Basic Auth and adds the Hugging Face token, so the Space can stay private and the derived data in it is never public.

1. Record the narrow exception in `AGENTS.md` and `designs.decisions.md`: derived aggregate tables may be uploaded to a private Hugging Face Space for judging and deleted when winners are announced.
2. `uv run python scripts/export_host_bundle.py` (writes `~/.cache/preread/host/`).
3. Create a **private** Docker Space. In its repo put `Dockerfile`, `pyproject.toml`, `src/`, `web/` from this repo, and the contents of `~/.cache/preread/host/` as `data/`. Add a Space README header with `sdk: docker` and `app_port: 7860`.
4. In `deploy/worker/wrangler.toml` set `SPACE_HOST` to the Space host. Then from `deploy/worker/`: `wrangler secret put JUDGE_PASS`, `wrangler secret put HF_TOKEN` (read token), optionally `JUDGE_USER`, then `wrangler deploy`.
5. Test from a private window: 401 without the password, app with it, and 390x844 mobile.
6. After winners are announced: delete the Space, run `wrangler delete`, and remove the Pages preview if it carried real data (it does not).

## 7. Pre-Deployment Checklist

- [ ] `bash scripts/check_no_data.sh` passes with zero matches.
- [ ] `pytest` and `cd web && pnpm test && pnpm build` pass cleanly.
- [ ] No secrets, tokens, passwords, or `.env` files are tracked in git.
- [ ] Riot non-endorsement footer is visible on every page.
- [ ] Tested at `1280x800`, `1440x900`, and `390x844` with zero horizontal overflow or clipped text.
- [ ] If hosting real derived aggregates: narrow exception recorded in `AGENTS.md`, password placed only in Devpost judge-only instructions, and calendar reminder set to tear down after winners are announced.
