# Devpost submission pack

Copy-ready text and a checklist for the Cloud9 x JetBrains "Sky's The Limit" Devpost form (Category 1, VALORANT). Do not put the judge password anywhere in this repository. It goes only in the Devpost "testing instructions" field, which only judges see.

## Requirements and status

| Requirement | Status | Where |
|---|---|---|
| Working project judges can access | Public synthetic demo live; judges' real-aggregate build needs the owner steps in `docs/DEPLOYMENT.md` section 6 | https://preread-ilg.pages.dev |
| Public code repository with source | Done | https://github.com/sidkhuntia/preread |
| Open-source licence at repo root | Done (MIT) | `LICENSE` |
| Methodology write-up | Done | `docs/METHODOLOGY.md` |
| Public YouTube video, 3 minutes or less | Owner to record | `docs/VIDEO_SCRIPT.md` |
| At least one JetBrains tool, declared with evidence | Junie and PyCharm, declared | `docs/AI_SHOWCASE.md`, `docs/AI_WORKFLOW.md`, `.idea/`, `.junie/` |
| Data licence respected | CI check passes | `scripts/check_no_data.sh` |
| Riot non-endorsement notice | In the app footer and README | `README.md` |

## Short description (about 60 words)

PreRead is a scouting tool for VALORANT Game Changers staff. It finds which of an opponent's utility placements are rehearsed and rarely used by other teams, shows what appeared in the 10 to 20 seconds before a site was attacked, flags what changed between two splits, and mirrors the view onto Cloud9. Every number shows counts, a league comparison and the rounds behind it, and it says when it cannot tell.

## Inspiration and what it does

Scouts watch hours of video to find an opponent's habits. PreRead counts them from the match data instead. The headline example: Cloud9 Game Changers put the same Viper wall from the same spot in 66 of 76 attack rounds on Lotus, while other teams do it in about 2 percent of rounds. Four tabs: Rehearsed placements, Last 10 to 20 seconds, Change Radar, Replay & Stats (2D round replay). Mirror on Cloud9 shows what an opponent can read about Cloud9.

## How it was built

Python 3.12 (FastAPI, pandas and Parquet tables, Wilson intervals), React, TypeScript and Vite. Four feasibility gates were run on the real data before the interface was built; one gate failed and changed the product. 48 Python tests and 24 web tests use synthetic fixtures only.

## Built with

Python, FastAPI, pandas, Parquet, React, TypeScript, Vite, Cloudflare Pages and Workers, Hugging Face Spaces, valorant-api.com (live minimaps and agent art, never committed), GRID starter data.

## JetBrains tooling (declare exactly this, then add your own verdict)

Used: Junie (UI revamp, minimaps, deployment guide, web CI, Replay & Stats tab, about two days) and PyCharm (debugging). Evidence: committed `.idea/`, `.junie/plans/replay-and-game-stats.md`, five commits with a Junie trailer. Also used Claude Code and opencode. Details: `docs/AI_SHOWCASE.md`.

## Challenges and limits (say these, judges like honesty)

1 Hz positions for VCT 2025; cast position, not landing, for most abilities; sites are numbered, not named; few games per team; past rounds, not a live warning; VOD sync was tried and dropped (Gate 4).

## Testing instructions (judges only; fill in before submitting)

1. Open https://judge.preread.sidkhuntia.in (replace if the host differs).
2. Sign in with user `judge` and password `<PASSWORD GOES HERE, Devpost field only>`.
3. Try: Scout tab, Cloud9 GC, Lotus, Attack, pick pin 1; then "Last 10 to 20 seconds"; then Change Radar (Ghost Gaming, Haven); then Mirror on Cloud9.
4. No password needed for the public synthetic build: https://preread-ilg.pages.dev (every screen shows a "Synthetic demo data" badge).
5. The hosted data is small derived aggregates only. It will be deleted when winners are announced.

## Final pre-submit checks

- [ ] YouTube video is public and 3 minutes or less; link added.
- [ ] Judge URL and password tested from a private browser window.
- [ ] README has no password; `git log -p | grep -i judge_pass` finds nothing but variable names.
- [ ] AI opt-out confirmed in each AI tool (see `docs/AI_WORKFLOW.md`).
- [ ] Bonus: link `docs/AI_SHOWCASE.md` on the form and add the owner's JetBrains AI feedback.
