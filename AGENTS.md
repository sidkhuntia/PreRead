# AGENTS.md

Standing instructions for every agent and subagent working on PreRead. The owner (sidkhuntia) is a solo builder and does not want to be asked for routine input. Follow these rules without asking.

## Product
- PreRead is a VALORANT utility scouting tool for Cloud9 staff (primary user: Cloud9 Game Changers and VCT analysts). Concept and method: `docs/PLAN.md`. It is built for the Cloud9 x JetBrains hackathon but is meant to grow into a commercial product, so favour clean architecture, tests and a path to a hosted, multi-team version over throwaway hackathon shortcuts. Do not build anything that would block commercialisation (for example hard-coded paths, single-user assumptions).
- No timelines from agents. Do not schedule, estimate dates or propose calendars. The only external fixed date is the hackathon deadline (12 Jan 2027, 11:00 PST).

## Git workflow
- Commit and push directly to `main`. Only use another branch, preview environment or preview URL when the owner asks for it.
- Every agent or subagent pushes to `main` when its work is done.
- Before every commit run `git diff --cached --name-only` and check the staged files. Never `git add -A` blindly.
- End commit messages with the attribution lines the harness provides.

## Data licence (strict)
- GRID data is licensed for the hackathon only. Never commit data, decompressed copies, extracts, caches or databases built from it, even to a private repo. Never upload it anywhere outside the owner's machine (cloud sandboxes included).
- Keep the data clone outside the repo (`STL_DATA_DIR`, default `../stl-hackathon-2026-grid-starter`), derived data in an ignored cache (`PREREAD_CACHE`). Trained weights count as derived data.
- Tests use synthetic fixtures only. `scripts/check_no_data.sh` must pass before every push.
- Code, charts, screenshots and aggregate results may be committed.
- Turn on the "do not train on or retain my inputs" opt-out in every AI tool.
- **Narrow owner exception (recorded 13 Dec 2026, explicit owner instruction; superseded the same day, KV replaces R2):** the curated aggregate snapshot made by `scripts/export_aggregates.py` (one JSON pack plus `index.json`, bounded by `deploy/option-b/selection.toml`, optionally split losslessly into fixed-size chunks) may be uploaded to ONE private Workers KV namespace (`preread-judge-aggregates`, no public access, no custom domain, free plan only) on the owner's own Cloudflare account, and served only through the password-gated Worker `preread-judge-r2` for judging. The earlier R2 permission is replaced and no R2 bucket is to be created. Nothing else is covered: no raw GRID files, no Parquet, no frames or keyframes, no replays, no weights, no cache or database files, no identifiers outside the approved snapshot format, no data to AI tools or logs. The snapshot, namespace, Worker and password are torn down (`deploy/option-b/teardown.sh`) when winners are announced or the licence ends. The judge password lives outside the repo and cache and is never printed, committed or put in Notes.

## Decisions and manual actions go to Notes, not chat
- Use the Notes MCP, folder `projects/preread`. One note per item.
- Anything the owner must do (give credits, deploy, create or grant a repo, click something, run something on their machine, answer a Discord question) is a note titled `ACTION: ...` with exact steps. The owner will tell you when it is done. Do not wait on it; continue with other work.
- Anything that needs an owner decision is a note titled `DECISION: ...` with options and a recommendation. Proceed with the recommended option meanwhile unless it cannot be undone.
- Do not ask the owner for input in chat for these.

## Documentation to maintain
- `designs.decisions.md`: every product and design decision, with the reason. Append as you decide.
- `changelog.md`: every notable change, newest first. Update with each push.
- `docs/PLAN.md`: the plan. Update when a gate result or decision changes it.

## Design rules (strict)
- No em dashes anywhere: code comments, docs, UI copy, commit messages. Use commas, colons or hyphens.
- Do not use the "card with a coloured accent stripe on its left edge" pattern, or other generic AI-looking UI (gradient hero blobs, glassmorphism, emoji bullets, decorative icons in circles, identical rounded card grids).
- Follow Google's Material 3 guidance and any installed front-end design skill (check the available skills before UI work). Use a real type scale, an 8 px spacing grid, WCAG AA contrast, visible focus states, and semantic colour tokens.
- UI copy is plain language for coaches. Every number shows counts, a league comparison and a link to the rounds behind it. Data limits are labelled with badges (see `docs/PLAN.md` section 5).
- Do not ship Riot art by default; map outlines are rebuilt from player positions.

## Engineering
- Python 3.12+, `src/preread` package, pytest, ruff. Frontend (TypeScript, React, Vite) in `web/` when started.
- Stream data (`zstandard.open(path, "rt")`), never load whole files.
- Use JetBrains tools (PyCharm, DataGrip, WebStorm, Air, Junie) where practical and record real use in `docs/AI_WORKFLOW.md`. Only claim what happened.
- Never write secrets to the repo.
