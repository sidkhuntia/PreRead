---
sessionId: session-261211-161656-rf5g
---

# Requirements

### Overview & Goals
Add a **Replay & Stats** experience to PreRead so VALORANT coaches and analysts can move directly from high-level utility scouting (Rehearsed placements, Last 10 to 20 seconds, Change Radar) down to the exact match scoreboard, round outcomes, and a 2D tactical minimap replay of every round.

Today, every scouted placement in PreRead lists concrete rounds under "Rounds to watch", but those round chips are static text and the "Watch rounds in VOD" button is disabled while Gate 4 (VOD timestamp sync) remains open. Because GRID feeds carry all 10 players' coordinates, health, armor, inventory, abilities, and combat events at every round event (~50 keyframes per round), PreRead can turn every scouted round into an immediate, zero-VOD-sync 2D tactical replay alongside a full match and round stats explorer.

### Scope

#### In Scope
- **Fourth top-level tab ("Replay & Stats")** integrated into the existing filter bar (`map`, `league`/`year`, `team`, `scout`/`mirror` mode).
- **Game Browser**: list of games played by the selected team on the selected map (or all games on the map), showing opponent, final score, date/event, and round count.
- **Match Scoreboard & Round Strip**: per-game 10-player box score (agent, K/D/A, ADR, HS%, first kills, utility casts) and an interactive horizontal round strip showing round winners, sides, and spike plant/defuse icons.
- **Interactive 2D Tactical Minimap Replay**: smooth 60fps interpolated 10-player playback over the official VALORANT minimap (`MapView`), with:
  - Interpolated 10-player markers (agent portrait, attack/defense ring, HP bar, spike carrier badge, death X).
  - Ability casts pulsing on the map with 3D-to-2D aim rays from the ability supplement, highlighting any deep-linked scouted cast.
  - Brief kill tracer lines, damage indicators, and spike plant/defuse/detonation markers on the map and timeline scrubber.
  - Live 5v5 Roster HUD (HP, armor, primary weapon, ultimate points, ability charges) and a synced Round Event Feed.
  - Playback controls: play/pause, speed (`0.5x`, `1x`, `2x`), timeline scrubbing, step previous/next event, and keyboard shortcuts (`Space`, `ArrowLeft`, `ArrowRight`).
- **Deep-linking from "Rounds to watch"**: clicking any round chip (or the new "Watch in 2D replay" button) in `PlacementInspector` opens the Replay & Stats tab straight to that `(series, game, round)` with a 2-second lead-in before the scouted cast and highlights that cast.
- **Offline / Public Synthetic Demo Parity**: a complete, clearly labelled synthetic Lotus game scoreboard and playable 2D round replay when `VITE_DEMO=1` or when the local API is unavailable.
- **Static Export Helper**: a local CLI script to export compact replay JSON bundles for curated showcase games into `PREREAD_CACHE/export/` so Option B hosted judge demos (`docs/DEPLOYMENT.md`) can serve replays without raw feeds.

#### Out of Scope
- External video VOD sync (Gate 4 remains tracked separately).
- Free-drawing / telestrator annotation tools on top of the replay canvas.
- Multi-round ghost trails or heatmaps layered simultaneously during replay playback.
- Live real-time match streaming.

### User Stories
- **As a Cloud9 coach**, I want to click any round chip under "Rounds to watch" on a scouted lineup so that I immediately see where all 10 players were positioned and what happened right before and after that cast.
- **As a VCT or Game Changers analyst**, I want to browse an opponent's recent games on a map, inspect the match scoreboard (K/D/A, ADR, HS%, utility casts), and jump to any round from a round strip so that I can verify utility context against economy and round outcomes.
- **As a judge evaluating the public synthetic demo**, I want to test the full Game Stats and 2D Replay player without needing licensed GRID data on my machine, with clear labels indicating synthetic data.

### Functional Requirements
1. **Game List & Scoreboard**:
   - Filtering by map and team returns matching games sorted newest first, displaying teams, final score, map, event/date, and round count.
   - Selecting a game loads its 10-player scoreboard (grouped by team) with agent, kills, deaths, assists, ADR, HS%, first kills, and total utility casts, plus a round-by-round strip (`R1..RN`) with winner, attack/defense side, and plant/defuse status.
2. **2D Round Replay**:
   - Selecting a round loads all 10 players' timeline keyframes, ability casts (with aim vectors where available in the ability supplement), kills, damage ticks, and spike events.
   - Positions interpolate linearly between event keyframes while a player is alive, and lock to the death coordinate once killed.
   - Players show agent portrait, team color coding (Attack vs Defense), HP indicator, spike icon when carrying the spike, and an X overlay when eliminated.
   - Ability casts render a pulsing marker plus directional aim ray (`aimRayEndpoint`) for ~2.5s around the cast timestamp; a deep-linked scouted cast receives a persistent accent ring and marker on the scrubber.
   - Kill events draw a brief directional tracer line (~2.0s) from killer to victim and appear in both the timeline scrubber and live event feed.
   - Spike state transitions cleanly between carried, planted (with site location on map), defusing, defused, and exploded.
   - Live HUD shows round clock, current score, side-by-side 5v5 rosters (HP, armor, primary weapon, ult points, ability charges), and an auto-scrolling event feed synced to playback time.
3. **Deep-Linking & URL State**:
   - Every round chip in `PlacementInspector` is an accessible `<button>` that switches to the Replay & Stats tab, loads the target game and round, seeks to `max(0, clockMs - 2000)` (or buy phase start if `clockMs < 0`), and highlights the target cast.
   - Active tab and replay selection (`tab=replay&series=...&game=...&round=...&t=...`) synchronize with URL query parameters so coaches can reload or share local links.
4. **Honesty & Data Limit Badges**:
   - Display a clear badge noting that player paths are interpolated between GRID event keyframes (not continuous server ticks).
   - Display the existing `1 Hz positions (VCT 2025)` badge when the game's casts come from the low-rate VCT 2025 feed.
   - Display the amber `Synthetic demo data` badge when rendering demo fixtures.

### Non-Functional Requirements
- **Performance**: On-demand series replay extraction completes in under 500ms on first load (~0.23s measured on local zstd feeds) and under 20ms on cache hit; frontend playback maintains smooth 60fps via `requestAnimationFrame` without React re-rendering static map layers unnecessarily.
- **Data Licence Compliance**: All extracted Parquet tables (`player_games.parquet`) and cached replay JSON files live strictly in `PREREAD_CACHE` (outside git). Never expose raw `meta/*.csv` files verbatim. All automated tests use synthetic fixtures only, and `scripts/check_no_data.sh` must pass.
- **Accessibility & UI Standards**: Follow existing tactical dark theme tokens in `web/src/styles.css`, WCAG AA contrast, keyboard playback controls, visible focus states, named 140-240ms transitions, `prefers-reduced-motion` support, and clean responsive layout at `1280x800`, `1440x900`, and `390x844`. No em dashes anywhere in UI copy, code comments, or docs. Keep the Riot non-endorsement footer visible.

# Technical Design

### Current Implementation
- **Ingestion (`src/preread/ingest/series.py`, `scripts/extract.py`)**: Streams zstd-compressed GRID VALORANT feeds (`val/events_{sid}_grid.jsonl.zst`) and ability supplements (`val-ability-supplements/{sid}.jsonl.zst`) into four Parquet tables under `PREREAD_CACHE`: `rounds`, `casts`, `kills`, and `damages`. Rolled-back games (`grid-invalidated-game`) are excluded. Full-state player box-score totals and intermediate event-by-event 10-player positions are currently discarded during extraction.
- **API (`src/preread/service/api.py`)**: FastAPI app serving `/api/leagues`, `/api/teams`, `/api/maps`, `/api/mapshape`, `/api/scout`, `/api/interpret`, `/api/windows`, `/api/radar`, and `/api/mirror` from cached Parquet tables. `/api/scout` already attaches `rounds_refs: [{series, game, round, clockMs}]` to each placement.
- **Frontend (`web/src/`)**: React 18 + TypeScript + Vite app with three tabs (`scout`, `window`, `radar`) in `App.tsx`, a shared zoomable SVG minimap component (`MapView.tsx`), game-space to 0..100 minimap projection (`maps.ts`), aim-ray geometry (`aim.ts`), and automatic synthetic fallback (`api.ts`, `data.ts`). Currently `fromApi()` strips `series`, full `game` ID, and `clockMs` from `roundRefs`, and `PlacementInspector` renders static spans plus a disabled VOD button.

### Key Decisions
1. **On-demand zstd streaming + local cache for 2D replay frames**: Stream the single requested series `.jsonl.zst` and its ability supplement on demand (~0.23s per series), parse all rounds in the target game in one pass, and cache the resulting compact game replay JSON in memory (`lru_cache`) and on disk (`PREREAD_CACHE/replays/{series_id}_{game_id}.json`). Also check `PREREAD_CACHE/export/replays/` first so hosted static bundles (Option B in `docs/DEPLOYMENT.md`) work seamlessly through the same route. *Rationale*: Avoids bloating `PREREAD_CACHE` with multi-GB frame Parquet files across 857 series while giving sub-second local replay across every match and a clean path to static hosted demos.
2. **Compact `player_games.parquet` for Game Stats**: Extend `extract_series` and `scripts/extract.py` to emit a lightweight `player_games.parquet` (~10 rows per game, ~25k rows total) capturing per-game player box scores (kills, deaths, assists, damage dealt, headshots, first kills, casts, team scores, names, agents) alongside existing Parquet tables. *Rationale*: Gives instant match browsing and accurate K/D/A, ADR, and HS% across all games without exposing or depending on raw `meta/*.csv` files at runtime, while degrading gracefully to existing `rounds`/`kills`/`damages`/`casts` if `player_games.parquet` is not yet generated.
3. **Shared `MapView` SVG + `requestAnimationFrame` controller**: Render 2D replay layers (players, aim rays, kill tracers, spike) as SVG children inside the existing `MapView.tsx`, driven by a pure frame interpolator and `useReplayClock` (`requestAnimationFrame`) hook. *Rationale*: Reuses official minimaps, site anchors, 3x vector zoom, and focus controls with zero duplication, while keeping DOM nodes tiny (~10 players + a handful of active effects per frame) so SVG easily sustains 60fps.

### Proposed Changes
1. **Game Stats Pipeline**:
   - In `src/preread/ingest/series.py`, track per-game final `seriesState` player stats (`kills`, `deaths`, `killAssistsGiven`, `damageDealt`, `headshots`, `firstKill`, `name`, `character`) and team scores during `extract_feed()`, returning a `player_games` list from `extract_series()`.
   - In `src/preread/service/stats.py`, join `player_games.parquet` with `rounds.parquet`, `kills.parquet`, `damages.parquet`, and `casts.parquet` to build match lists (`list_games`) and match details (`game_detail` with scoreboard + per-round summary including plant/defuse/outcome). Provide a fallback path computing basic K/D, ADR, and casts from the 4 existing tables if `player_games.parquet` is absent.
2. **Replay Extraction & Caching**:
   - In `src/preread/ingest/replay.py`, stream a single series feed (`zstandard.open`) and ability supplement, tracking session resets (`grid-started-feed`) and rolled-back games just like `series.py`.
   - For the requested `game_id`, record a keyframe on every round event where any player position or combat/inventory state changes, storing compact per-player snapshots (`id`, `x`, `y`, `alive`, `hp`, `armor`, `weapon`, `hasSpike`, `ult`, `abilities`).
   - Record discrete round events: `cast` (joined to the ability supplement by `grid_event_id` or nearest `(player_id, ability, occurred_at)` within 250ms for 3D `x, y, aim`), `kill`, `damage`, `plant`, `defuse_start`, `defuse_stop`, `defuse_complete`, and `explode`.
   - Normalize timestamps inside each round to `tMs` relative to `freeze_end_ts` (so negative `tMs` is buy phase and `0` is live round start, matching `casts.parquet` and `Placement.roundRefs.clockMs`).
   - Cache the extracted game payload in `PREREAD_CACHE/replays/{series_id}_{game_id}.json` plus an in-memory LRU cache (`maxsize=16`).
3. **Frontend Playback & Deep-Linking**:
   - Preserve full round reference metadata (`seriesId`, `gameId`, `round`, `clockMs`) in `Placement.roundRefs` so `PlacementInspector` round chips can navigate directly into `ReplayTab` with a `ReplayTarget` (`{ seriesId, gameId, roundNo, seekMs, highlightAbility, highlightAgent }`).
   - Drive playback via `useReplayClock` (`requestAnimationFrame`) feeding pure interpolation functions in `web/src/replay.ts`.
   - Keep `ReplayLayers` lightweight inside `MapView`: project raw `(x, y)` through `resolvePoint(mapMeta, fallbackMx, fallbackMy, x, y)` so coordinates align with official VALORANT minimaps, and fall back cleanly to `shape_for(map)` normalized coordinates if `mapMeta` is unavailable.
   - Ship a realistic, clearly labelled synthetic Lotus match + round replay in `web/src/demoReplay.ts` for `VITE_DEMO=1` and offline mode.

### Data Models / Contracts

#### Derived Parquet Table: `player_games.parquet`
| Column | Type | Notes |
|---|---|---|
| `series_id`, `game_id`, `map`, `event`, `started_at` | `string` | Series/game identity and ISO timestamp |
| `team_id`, `team_name`, `team_score`, `opponent_score`, `won` | `string` / `int` / `bool` | Team result for this game |
| `player_id`, `player_name`, `agent` | `string` | Canonicalized agent id |
| `kills`, `deaths`, `assists`, `damage_dealt`, `headshots`, `first_kills`, `casts`, `rounds_played` | `int` | Box-score totals for the game |

#### New FastAPI Endpoints
- `GET /api/games?map={map}&team={team}&limit={50}`
  Returns `list[GameSummary]`:
  ```json
  {
    "seriesId": "2877137",
    "gameId": "game-123",
    "map": "lotus",
    "event": "Game Changers NA - Split 1 2026",
    "startedAt": "2026-04-12T20:19:00Z",
    "rounds": 21,
    "lowRate": false,
    "teams": [
      { "id": "t1", "name": "Cloud9 White", "score": 13, "won": true },
      { "id": "t2", "name": "Opponent", "score": 8, "won": false }
    ]
  }
  ```
- `GET /api/games/{game_id}`
  Returns `GameDetail`: `{ summary: GameSummary, players: PlayerGameStat[], rounds: RoundSummary[] }` where:
  - `PlayerGameStat`: `{ playerId, name, teamId, agent, agentName, kills, deaths, assists, adr, hsPct, firstKills, casts }`
  - `RoundSummary`: `{ roundNo, attackerId, defenderId, winnerId, winnerSide, outcome: "elimination" | "detonation" | "defuse" | "time", planted, defused, kills, casts, durationMs }`
- `GET /api/replay/{series_id}/{game_id}/{round_no}`
  Returns `RoundReplay`:
  ```ts
  interface RoundReplay {
    synthetic?: boolean;
    seriesId: string;
    gameId: string;
    map: string;
    roundNo: number;
    lowRate: boolean;
    freezeStartMs: number;   // relative to freeze_end_ts (typically <= 0)
    durationMs: number;      // end_ts - freeze_end_ts
    attackerId: string;
    defenderId: string;
    winnerId: string | null;
    scoreBefore: { attacker: number; defender: number };
    players: ReplayPlayerMeta[]; // id, name, teamId, side, agent, agentName
    frames: ReplayFrame[];       // sorted by tMs; each has tMs + 10 player states
    events: ReplayEvent[];       // sorted by tMs: cast | kill | damage | plant | defuse_start | defuse_stop | defuse_complete | explode
  }
  ```

#### Frontend Interpolation Contract (`web/src/replay.ts`)
- `interpolateRoundAt(replay: RoundReplay, tMs: number): InterpolatedSnapshot`
  - Uses binary search over `replay.frames` to find bracketing frames `(f0, f1)`.
  - Linearly interpolates `(x, y)` for alive players; freezes coordinates at the last alive or victim position once `alive === false`.
  - Computes active overlays at `tMs`: `activeCasts` (`[e.tMs - 200, e.tMs + 2500]`), `activeKills` (`[e.tMs, e.tMs + 2000]`), `spikeState` (`carried` | `planted` | `defused` | `exploded`), and `recentEvents` (`e.tMs <= tMs`).

### File Structure
- **Backend (modified)**:
  - `src/preread/ingest/series.py` (extract `player_games` alongside existing tables)
  - `scripts/extract.py` (persist `player_games.parquet`)
  - `src/preread/service/api.py` (register `/api/games`, `/api/games/{game_id}`, `/api/replay/{series_id}/{game_id}/{round_no}`)
- **Backend (added)**:
  - `src/preread/ingest/replay.py` (streaming single-series replay parser + supplement aim join)
  - `src/preread/service/stats.py` (match list, scoreboard, and round summary queries)
  - `src/preread/service/replay.py` (LRU + disk cache and static bundle loader)
  - `scripts/export_replays.py` (curated offline bundle exporter to `PREREAD_CACHE/export/replays/`)
  - `tests/test_stats.py`, `tests/test_replay.py`
- **Frontend (modified)**:
  - `web/src/data.ts`, `web/src/aim.ts`, `web/src/api.ts` (rich `roundRefs`, stats/replay API types & loaders)
  - `web/src/App.tsx` (fourth tab, URL sync, clickable round chips, "Watch in 2D replay" CTA)
  - `web/src/styles.css` (replay player, scrubber, scoreboard, roster HUD, and mobile responsive rules)
- **Frontend (added)**:
  - `web/src/replay.ts` (interpolation math, event windows, `useReplayClock` hook)
  - `web/src/demoReplay.ts` (labelled synthetic Lotus game + replay fixtures)
  - `web/src/components/ReplayLayers.tsx` (SVG layers rendered inside `MapView`)
  - `web/src/components/ReplayPlayer.tsx` (transport controls, scrubber, roster HUD, event feed)
  - `web/src/components/GameStatsPanel.tsx` (game picker, scoreboard table, round strip)
  - `web/src/components/ReplayTab.tsx` (top-level tab container)
  - `web/src/replay.test.ts`
- **Docs (modified)**:
  - `designs.decisions.md`, `changelog.md`

### Architecture Diagram
```mermaid
graph TD
  ZST[GRID series zst + ability supplement] --> Extract[scripts/extract.py]
  Extract --> PQ[PREREAD_CACHE Parquet incl player_games]
  ZST -.on-demand stream.-> ReplayIngest[ingest/replay.py]
  ReplayIngest --> ReplayCache[service/replay.py LRU + disk JSON]
  PQ --> StatsSvc[service/stats.py]
  StatsSvc --> API[service/api.py FastAPI]
  ReplayCache --> API
  API --> Client[web/src/api.ts + demoReplay fallback]
  Client --> App[App.tsx tabs + round-chip deep links]
  App --> ReplayTab[ReplayTab.tsx]
  ReplayTab --> StatsUI[GameStatsPanel.tsx]
  ReplayTab --> Player[ReplayPlayer.tsx + useReplayClock]
  Player --> Engine[web/src/replay.ts interpolator]
  Engine --> Layers[ReplayLayers.tsx inside MapView SVG]
```

### Risks
- **Raw feeds absent in hosted Option B/C deployments**: If `STL_DATA_DIR` is not mounted, on-demand zstd streaming will not find the source file. *Mitigation*: `service/replay.py` checks `PREREAD_CACHE/export/replays/` and `PREREAD_CACHE/replays/` before attempting to open `STL_DATA_DIR`, and returns a structured 404 (`replay_unavailable`) so the UI shows a clear explanation while keeping Game Stats fully usable.
- **Event-driven position gaps during quiet round segments**: GRID updates player positions on round events (~50 keyframes/round) rather than a fixed tick clock, so quiet flanks between events interpolate in a straight line. *Mitigation*: Label the player with an explicit "Event-keyframe interpolation" info badge so coaches never mistake interpolated straight segments for raw 128-tick server demos.
- **Coordinate alignment across maps**: Official `valorant-api.com` minimaps use `(y * xMultiplier + xScalarToAdd, x * yMultiplier + yScalarToAdd)`, while fallback outlines use `shape_for(map).project(x, y)`. *Mitigation*: Return both raw `(x, y)` and fallback `(mx, my)` on replay frames/events and route all frontend rendering through `resolvePoint(mapMeta, mx, my, x, y)`.
- **Unregenerated cache**: Developers or judges running with an older `PREREAD_CACHE` may lack `player_games.parquet`. *Mitigation*: `service/stats.py` detects missing `player_games.parquet` and seamlessly falls back to computing match list, kills, deaths, ADR, and casts from the existing 4 Parquet tables.

# Testing

### Validation Approach
Verify backend ingestion, caching, and API contracts with `pytest` over synthetic JSONL/zstd fixtures (never touching licensed GRID data in tests), verify frontend interpolation math and deep-link helpers with `vitest`, run static checks (`ruff check`, `tsc --noEmit`, `vite build`, `scripts/check_no_data.sh`), and visually validate both live local data and `VITE_DEMO=1` synthetic mode in desktop (`1280x800`, `1440x900`) and mobile (`390x844`) viewports.

### Key Scenarios
1. **Deep-link from scouted placement**: In Rehearsed placements, click a round chip under "Rounds to watch" (or "Watch in 2D replay"). Confirm the app switches to the Replay & Stats tab, loads the exact game and round, seeks to ~2s before the cast timestamp, highlights the scouted ability cast on the map and timeline scrubber, and updates URL query parameters.
2. **Match browsing & scoreboard**: Filter by map and team, select a game from the Game Browser, and verify the 10-player scoreboard displays accurate agent portraits, K/D/A, ADR, HS%, first kills, and casts, and that clicking any round pill in the Round Strip loads that round's replay.
3. **2D playback & overlays**: Play a round at `0.5x`, `1x`, and `2x`; scrub backward and forward; use `Space` and `ArrowLeft`/`ArrowRight`. Verify smooth 10-player interpolation, death X locking at death location, pulsing ability casts with aim rays, kill tracer lines, spike carrier-to-plant-to-defuse transitions, and synchronized 5v5 Roster HUD + Event Feed.
4. **Synthetic demo mode (`VITE_DEMO=1`)**: Build and run with `VITE_DEMO=1`. Confirm the Replay & Stats tab shows the amber `Synthetic demo data` badge, renders the synthetic Lotus scoreboard and round strip, and plays the full 10-player synthetic round replay cleanly.
5. **Cache & licence hygiene**: Run `bash scripts/check_no_data.sh` and confirm zero tracked data or cache artifacts in the repo.

### Edge Cases
- **Buy-phase casts (`clockMs < 0`)**: Clicking a buy-phase round chip seeks cleanly into the negative-time buy window (`freezeStartMs..0`) without clamping away the cast.
- **Rolled-back / multi-session GRID feeds**: Series containing `grid-invalidated-game` or two `grid-started-feed` sessions exclude invalidated games and parse the valid session cleanly.
- **Missing ability supplement or unaligned cast**: A cast present in GRID without an ability-supplement match still renders at the caster's keyframe `(x, y)` without crashing (omitting only the aim ray).
- **Missing `player_games.parquet` or missing `STL_DATA_DIR`**: `/api/games` degrades gracefully to the 4 existing Parquet tables; `/api/replay/...` returns a structured 404 handled by an inline notice in `ReplayPlayer` without breaking the scoreboard or other tabs.
- **Low-rate 1 Hz VCT 2025 games**: Replay displays the `1 Hz positions (VCT 2025)` limit badge automatically.
- **Reduced motion (`prefers-reduced-motion: reduce`)**: Disables pulse animations while preserving crisp position updates and scrubbing.

### Test Changes
- **Add `tests/test_stats.py`**: Synthetic Parquet tests for `list_games`, `game_detail` (K/D/A, ADR, HS%, round outcomes), and fallback when `player_games.parquet` is absent.
- **Add `tests/test_replay.py`**: Synthetic zstd feed + supplement tests for `extract_game_replay`, multi-session/rollback handling, aim-vector join, spike state events, and LRU/disk cache + static export resolution.
- **Extend `tests/test_series.py`**: Verify `player_games` rows emitted by `extract_series`.
- **Add `web/src/replay.test.ts`**: Vitest unit tests for `interpolateRoundAt` (linear movement, death freeze, active cast/kill windows, spike transitions, boundary clamping) and `fromApi` / `groupRoundsByGame` preserving `seriesId`, `gameId`, and `clockMs`.

# Delivery Steps

### ✓ Step 1: Build player_games extraction and Game Stats API
FastAPI serves team/map match lists, full match scoreboards, and round-by-round summaries from derived Parquet tables without requiring raw meta CSVs at runtime.

- Extend `src/preread/ingest/series.py` to capture per-game player box-score rows (`player_games`: `series_id`, `game_id`, `map`, `team_id`, `team_name`, `player_id`, `player_name`, `agent`, `kills`, `deaths`, `assists`, `damage_dealt`, `headshots`, `first_kills`, `casts`, `rounds_played`, `team_score`, `opponent_score`, `won`, `started_at`, `event`) from the final game state and round summaries.
- Update `scripts/extract.py` to write `player_games.parquet` alongside existing Parquet tables under `PREREAD_CACHE`.
- Create `src/preread/service/stats.py` to compute filtered game lists (`list_games`) and detailed game scoreboards plus round summaries (`game_detail`: ADR, K/D, HS%, cast count, plant/defuse/outcome per round), with graceful fallback when `player_games.parquet` is not yet regenerated.
- Register `GET /api/games` and `GET /api/games/{game_id}` in `src/preread/service/api.py`.
- Add unit tests in `tests/test_stats.py` and extend `tests/test_series.py` using synthetic feed fixtures to verify box-score aggregation, rolled-back game exclusion, and missing-table fallback.

### ✓ Step 2: Build on-demand 2D round replay extractor and API
FastAPI streams any requested round from its series `.jsonl.zst` and ability supplement into a cached 10-player replay payload, with optional static JSON bundle support for hosted demos.

- Create `src/preread/ingest/replay.py` to stream a single series feed (`zstandard.open(..., "rt")`) and matching ability supplement, extracting per-round keyframes (all 10 players' `position`, `alive`, `hp`, `armor`, `weapon`, `hasSpike`, `ultPoints`, `abilities`), discrete combat/utility/spike events (casts with 3D aim vectors, kills with killer/victim positions, damage ticks, plant, begin/stop/complete defuse, explode), and round clock boundaries.
- Create `src/preread/service/replay.py` with an in-memory LRU cache plus `PREREAD_CACHE/replays/{series_id}_{game_id}.json` disk cache (and static bundle lookup path for Option B hosted deployments), projecting map coordinates with `shape_for(map_name)` as fallback alongside raw game `(x, y)`.
- Register `GET /api/replay/{series_id}/{game_id}/{round_no}` in `src/preread/service/api.py`, returning 404 for unknown rounds or unavailable source feeds with a clear reason code.
- Add `scripts/export_replays.py` CLI helper to pre-export compact replay JSON bundles for curated showcase games into `PREREAD_CACHE/export/replays/` (never committed).
- Add synthetic unit tests in `tests/test_replay.py` covering multi-session feeds, rolled-back games, ability-supplement aim joining, buy-phase timestamps, spike carrier tracking, and cache hit/miss behavior.

### ✓ Step 3: Implement frontend replay engine, API client, and demo fixtures
The web client has typed API loaders, pure frame interpolation math, a `requestAnimationFrame` playback clock hook, and labelled synthetic demo game/replay fixtures.

- Update `web/src/data.ts`, `web/src/api.ts`, and `web/src/aim.ts` so `Placement.roundRefs` and `groupRoundsByGame` preserve `seriesId`, `gameId`, `gameLabel`, `round`, `clockMs`, and formatted `clock`.
- Add TypeScript contracts and fetch helpers (`loadGames`, `loadGameDetail`, `loadReplay`) in `web/src/api.ts` with automatic fallback to labelled synthetic fixtures when `VITE_DEMO=1` or the API is offline.
- Create `web/src/demoReplay.ts` containing a synthetic Lotus game scoreboard, round strip, and multi-keyframe 10-player round replay (including casts with aim rays, kills, and spike plant) clearly marked `synthetic: true`.
- Create `web/src/replay.ts` with pure, unit-tested helpers: binary-search keyframe lookup, linear `(x, y)` player position interpolation (frozen at death position after death), active pulse windows for ability casts and kill tracer lines, spike state resolution (carried, planted, defused, detonated), and `useReplayClock` (`requestAnimationFrame` hook with play/pause, speed `0.5x`/`1x`/`2x`, scrub, and `prefers-reduced-motion` support).
- Add Vitest unit tests in `web/src/replay.test.ts` covering interpolation accuracy, death freeze, event window pulsing, seek clamping, and `roundRefs` preservation.

### ✓ Step 4: Build Replay & Stats tab UI and MapView playback layers
Coaches can browse matches, inspect full scoreboards and round timelines, and watch smooth 60fps 2D tactical replays with all four overlays in a new Replay & Stats tab.

- Create `web/src/components/ReplayLayers.tsx` rendering SVG layers inside `MapView`: interpolated 10-player markers (agent portraits, attack/defense team rings, HP arc, spike carrier badge, death X markers), pulsing ability casts with 3D-to-2D aim rays (with accent ring on a deep-linked scouted cast), brief kill tracer lines, and planted/defused spike indicator.
- Create `web/src/components/ReplayPlayer.tsx` combining `MapView`, playback transport controls (play/pause, `0.5x`/`1x`/`2x` speed, step prev/next event, scrubber with cast/kill/plant markers, Space/Left/Right keyboard shortcuts), a live 5v5 Roster HUD (HP, armor, primary weapon, ultimate pips, ability charges), and a synced Round Event Feed.
- Create `web/src/components/GameStatsPanel.tsx` showing the filterable Game Browser (filtered by current map/team), Match Scoreboard table (agent, K/D/A, ADR, HS%, first kills, utility casts), and interactive Round Strip (winner side, plant/defuse icon, click to load round).
- Create `web/src/components/ReplayTab.tsx` coordinating Game Browser, Scoreboard, Round Strip, and `ReplayPlayer`, including explicit data-limit badges (e.g., event-keyframe interpolation notice, 1 Hz VCT 2025 badge when applicable, synthetic demo badge).
- Add styles in `web/src/styles.css` following existing dark tactical tokens, 8 px spacing grid, WCAG AA contrast, visible focus rings, and 140-240ms named transitions.

### ✓ Step 5: Wire round-chip deep links, polish responsive layout, and verify
Every "Rounds to watch" chip in Rehearsed placements jumps directly into the corresponding 2D replay at the exact cast timestamp, and the full app passes tests, licence checks, and responsive layout checks.

- Add the fourth `replay` tab ("Replay & Stats") to `TABS` in `web/src/App.tsx`, synced with URL query parameters (`tab`, `series`, `game`, `round`, `t`).
- Convert static `.round-chip` spans in `PlacementInspector` (`web/src/App.tsx`) into interactive buttons that switch to the Replay tab, load `(seriesId, gameId, round)`, seek to `Math.max(0, clockMs - 2000)` (2s lead-in before the cast), and highlight the scouted ability cast on the map and scrubber.
- Replace the disabled "Watch rounds in VOD" placeholder box in `PlacementInspector` with a working "Watch in 2D replay" primary action (opening the first reference round) plus a secondary note about VOD sync remaining gated.
- Record architectural decisions in `designs.decisions.md` and update `changelog.md`.
- Run `pytest`, `ruff check`, `cd web && pnpm test && pnpm build`, `bash scripts/check_no_data.sh`, and verify desktop (`1280x800`, `1440x900`) and mobile (`390x844`) layouts for zero overflow or clipped text.