# Changelog

Newest first.

## 2026-12-10
- Added local API (`preread.service`): `/api/maps`, `/api/teams`, `/api/scout` over the extracted cache. `scout` returns rehearsed placements with team rate, league baseline (other teams, same map and side, same spot and aim), Wilson interval and round references. UI now loads real data when the API is running and falls back to the labelled synthetic demo. CI installs the analysis and serve extras.
- Ran the four feasibility gates locally. Added `preread.ingest.series` (round, cast, damage, kill extraction), `scripts/extract.py`, gate scripts in `scripts/gates/`, and aggregate results in `docs/gates/`. Gate 4 (VOD) is open and needs the owner.

## 2026-12-10
- Added `web/` UI shell (Vite, React, TypeScript): filters, map with numbered placements, placement list, evidence panel with counts, league comparison, badges and rounds to watch. Synthetic demo data only. Vitest tests.
- PLAN.md updated with gate results: Detect headline, Landing for 6 abilities, Interpret as evidence panel.

## 2026-12-09
- Added `preread.evidence`: Wilson intervals, reliability levels by games, league comparison, round references and a plain-language description. Synthetic tests.
- Added `preread.model` (Cast, Placement) and `preread.detect.placements`: rehearsed-placement clustering (stationary, tight position and aim, repeated across games) with synthetic tests.
- Added project scaffold: AGENTS.md, designs.decisions.md, LICENSE (MIT), .gitignore, README, docs/PLAN.md.
- Added CI workflow (data guard, ruff, pytest).
- Added `preread.config` (data and cache paths), `preread.ingest.stream` (streaming reader for GRID series files) and synthetic-fixture tests.
- Added `scripts/check_no_data.sh` guard against committing licensed data.
