# PreRead | Which habits are worth reviewing?

**Approved direction, 14 December 2026.** This is the working plan for the submission. The changes below are planned unless explicitly marked as built. [PLAN.md, section 0.4](PLAN.md#04-approved-focus-plan) sets precedence over earlier proposals.

### Preview status

The preview implements the revised evidence check, Mirror entry, opponent Brief, round review, copy action and synthetic walkthrough. Use [the synthetic script](VIDEO_SCRIPT.md) and the README screenshots for this branch. Section 2 describes the historical real-data example. No human session or revised real-data result is claimed. The private judge build has not been updated.

## 1. The whole idea in plain English

A coach preparing for a match has hours of recordings. A play that keeps showing up might be something almost every team does. It might also be something this team stopped doing. Which clips deserve a closer look?

PreRead looks for a team doing the same thing from the same place, compares it with other teams, and checks whether it happened again in later games. The coach gets a short list, the rounds behind it and a note they can take into preparation.

**The decision we help with is what to review first.** A useful result can also be a reason to leave a weak claim out of the report. Whether this saves time or changes coaching decisions still needs testing.

## 2. What a judge should see

Open with **“If Cloud9 were scouting Cloud9, what would stand out?”**

Start the judges' link on Cloud9 Game Changers, Lotus, attack, in Mirror. Mirror means looking at your own team through an opponent's eyes. Lotus is the playing field. Each game has many rounds. Viper is a character who can put up a long wall that blocks vision.

Use one picture of the map. Mark where the player stood and the direction they aimed. Explain that the data does not show the exact finished wall. Keep the explanation beside the picture so a judge can follow it with the sound off.

| Question | Current worked example | Why it matters |
|---|---|---|
| What did Cloud9 keep doing? | Aimed the wall from the same spot in the same direction in 42 of 76 attacking rounds across 7 games. | That is more than half their rounds. |
| Does everyone do that? | Other teams playing Viper on this map and side did it in 149 of 3,201 rounds, about 5%. | Even teams with the same ability rarely used it this way. |
| Did it happen again? | In the last 2 of those 7 games, it happened in 10 of 20 rounds. | It was still worth reviewing. Two games are limited evidence. |
| What should we do? | Open the matching rounds and copy a note for the coach. | Review the setup before deciding whether it matters. The wall alone does not tell us where the attack will finish. |

These are [the recorded Lotus results](gates/lotus_case.md), pending the checks in section 4. The last 20 rounds are part of the 76. Never add them together. If the checks change a number, update every surface before recording.

Then switch to an opponent and show the same questions in the Brief, the short list of findings. Use one weaker example to show why a coach might leave it out. Use an actual supported result or a clearly labelled synthetic example. Never invent a failed check.

**Success test:** after the demonstration, someone unfamiliar with VALORANT can explain what Cloud9 did, why it stood out, what the coach can do next and what the evidence cannot tell them.

## 3. What exists and what changes

| Already built | Planned change |
|---|---|
| Opponent Brief with up to three findings and Mirror Audit for self-review | Give judges a direct link to the worked example. Keep ordinary opponent scouting available. |
| Map, comparison counts, later-game checks and round lists | Put the three questions above in everyday language first. Keep the detailed evidence one click away. |
| Private judge site with match statistics and no replay frames | Make every primary action work without replay. |
| Public demo with invented matches and replay | Keep it clearly labelled and use it for usability sessions. |
| Research on where attacks finish, changes between competitions and where abilities land | Keep useful detail available without asking judges to learn every research feature. |
| Written case study and video draft | Verify the figures, add a copyable note, replace stale screenshots and record the simpler story. |

## 4. Work in order

### A. Start two different usability checks

Run these independently of engineering. Use only the public synthetic demo and already public aggregate case study. Never share judge credentials, private screenshots or unpublished data.

- **Someone unfamiliar with the game:** show the opening without coaching. Ask them to explain the difference between Cloud9 and other teams, whether the habit continued and what they would click next. Record any unfamiliar words or mistaken conclusions. Revise and try again if they think PreRead predicts the next attack.
- **One analyst or coach:** ask them to prepare a short opponent note, choose one finding to include and one to leave out, and explain why. Observe whether they find the rounds and distinguish common plays from unusual ones. Ask what they would need before acting and how they currently do this task.

Record task completion, help needed, misunderstandings, the resulting note and changes made in `docs/ANALYST_FEEDBACK.md` when a session happens. Keep participants anonymous unless they consent. Obtain permission for quotes. A single session is qualitative feedback. Report estimated effort separately from measured savings. If nobody is available, say so and continue. A non-player test cannot establish analyst usefulness.

### B. Check the evidence before polishing the story

**Why:** imagine choosing a pattern after seeing the final games, then using those same games as proof that the choice was good. We must distinguish finding an interesting example in the full history from testing an earlier observation.

The current [scout service](../src/preread/service/scout.py) finds displayed setups across all games and matches them to earlier setups for later counts. Its comparison rate comes from the full-history setup. The [Brief](../web/src/brief.ts) also uses later results to order findings. This warrants an audit. It does not establish that the published counts are wrong.

1. Define the setup using earlier games alone. Use that same position, aim, matching rules and eligible comparison population for the later check and its comparison rates. Document the dates covered by comparison data. Reserve claims about what was knowable at the time for checks using only information available then.
2. Keep full-history counts clearly separate. If the two definitions differ, label the difference or show counts for one consistent definition. Keep earlier candidates that disappear in the evaluation totals. Retrospective ordering is fine for review, but cannot prove how well an earlier shortlist performed.
3. Check that every round counted had usable ability data. [Extraction](../src/preread/ingest/series.py) can return rounds with no casts when a supplement is missing. Distinguish unavailable observations from a genuine round with no cast. Apply the same eligibility rules to Cloud9 and comparison teams. Check [whole-series failures](../scripts/extract.py) separately.
4. Use synthetic tests for changed later games, a shifted aim, a disappearing habit, missing supplements, genuine zero casts, rolled-back games, unavailable comparisons and tied game times. Changing later games must leave the earlier candidates and their fixed criteria unchanged.
5. Recheck [Gate 5](gates/gate5_sequences.md) and Lotus locally if the measurements change. Reconcile old and new figures, document why they differ and update the case study. Keep published claims descriptive if any independence question remains unresolved.

**Done when** a reviewer can trace every headline count to a consistent definition, and missing observations cannot silently count as failures. No claim of future accuracy.

### C. Make the first visit understandable

- Verify a direct judge link selects Mirror, Cloud9 GC, Lotus and attack on a fresh visit and reload. Mirror opens the Audit. Switching to opponent mode opens the Brief. These are two ways to use the tool, not four consecutive screens.
- Lead each finding with frequency, comparison and later evidence. Say “10 of 20 rounds in the last 2 games” before showing technical labels. Explain why the comparison uses teams able to make the same play.
- Show games and rounds used, earlier and later game counts when known, and links to supporting rounds. Keep all three comparison groups in the evidence panel. Flag the small same-competition sample of 0 in 33. It does not prove nobody else does this. Keep low-frequency feed and aim-only limitations visible where relevant.
- Use backend verdicts. Distinguish “cleared the comparison again”, “did not clear it again” and “could not check”. A setup can appear again without clearing the comparison. Missing earlier matches do not necessarily mean there were no later games.
- Remove the two “Before site hits” links from the Brief and move that view from the main tabs to Guide > Research results. Preserve old `?tab=window` links. Keep Split changes under Explore and the six supported landing badges in context.
- On the judge site, use “Match stats” and remove replay controls everywhere, including round lists. Keep the public synthetic replay. Make empty results useful by explaining what is missing and how to change the selection.

**Where did the attack end?** Do not put a second verdict on every finding. For attacks without sequence evidence, explain once that no link to a particular plant site was established. A plant site is where the attacking team placed the objective. Where a sequence exists, explain whether it held, failed the later check or lacked enough evidence. Use shared wording in Brief and Audit, including when multiple setups share a sequence. Omit this question on defence.

The recorded study found 11 candidate sequences and too few later examples to check any of them. Zero were tested and rejected. Cloud9's seven Lotus games fall outside that study's eight-game minimum. Neither result proves that a setup gives nothing away.

### D. Give the coach something usable

Add **Copy scouting note** beside **View supporting rounds** in both views. Generate plain text from the same displayed evidence, without an AI service or external sharing. Include team, map, side, setup, comparison, later evidence and limits. Example pending verification:

> Cloud9 GC, Lotus, attack. Review Viper's repeated wall setup from the same position and aim. It appeared in 42 of 76 rounds across 7 games. Other teams playing Viper used it in 149 of 3,201 rounds. It appeared in 10 of 20 rounds in Cloud9's last 2 games. The data shows aim only. No link to a particular attack destination was established.

Use aggregate text only. Exclude identifiers, coordinates, round lists, credentials and private links. Keep evidence links inside the app. Copy only on an explicit click. Provide selectable text if clipboard access fails and accessible confirmation on success. Test missing comparisons, unchecked findings, defence and synthetic labelling. Never turn a missing value into zero.

**Done when** a judge can find the example, inspect its rounds, take away an accurate note and repeat the process for an opponent without a narrated walkthrough.

### E. Verify the submission and tell one story

- Test the actual journey on a synthetic judge build, including direct entry, reload, mode changes, evidence, rounds, copy fallback, empty states and older links. Check keyboard access, visible focus, contrast and layout at 1280x800, 1440x900 and 390x844. Follow the repository's Material 3 and frontend design rules.
- Check requests made by that journey against the export. [Deployment smoke tests](../deploy/option-b/smoke.mjs) verify requests and authentication. They cannot prove a person can complete the screen flow.
- Refresh all four screenshots and README embeds with verified aggregates and real round lists collapsed. Update [methodology](METHODOLOGY.md), [Devpost](DEVPOST.md), [video script](VIDEO_SCRIPT.md), deployment instructions and the case study together. Replace obsolete claims outside clearly labelled history.
- Keep the video under three minutes. Open with the Cloud9 question, explain the wall visually, compare teams, check later games, copy the note, then show opponent scouting. Explain one limitation. Include feedback only with consent. Keep any synthetic cut clearly labelled.
- Record actual JetBrains and AI use in [AI workflow](AI_WORKFLOW.md). Make the technical evidence easy to inspect without requiring the audience to learn statistical terminology.

## 5. What each judging criterion gets

| Criterion | Evidence to show |
|---|---|
| Technical implementation | One traceable result, fair comparisons, tests for missing data and later-game independence, documented tool use. |
| Design | A first visit that makes sense without game knowledge, with evidence available on demand. |
| Potential impact | A usable coaching note and observed task results if available. No invented time savings. |
| Quality of idea | Show why a common play or a disappearing habit deserves less attention. |
| Presentation | One Cloud9 example from question to action, with the limits explained. |

For technical readers only, the recorded study counted 4,129 placements with later evidence. Of those, 1,556 appeared again and 688 cleared every available comparison. This illustrates why a simple repeat count can mislead. It is not an accuracy score, an estimate of wasted analyst time or a Cloud9 result. Recheck after section 4B.

## 6. Scope and release rules

**Defer** the full exclusion ledger, new snapshot coverage fields, pistol and spending splits, position sliders, new tabs, new models and infrastructure changes. A missing game with unknown team or map cannot support “0 games left out” for a selected team. Show only coverage we can verify. Correct any denominator errors now.

For implementation changes, run Python tests and lint, web tests and builds, including the judge build when affected. Rehearse deployment with synthetic fixtures. Update the changelog and decision log, inspect staged names and diffs, run `scripts/check_no_data.sh`, then commit and push to main. Deploy only affected builds after verification.

The public demo stays synthetic. Keep licensed data, caches and weights local. Use only the existing approved aggregate format, selection, private KV namespace and password-gated Worker under [AGENTS.md](../AGENTS.md). Skip snapshot replacement for UI-only changes. If corrected figures require a refresh, verify the approved export locally before replacing it and check authentication, all exported requests and the verified example afterward. Never expand permission by adding fields silently. Follow [teardown instructions](../deploy/option-b/teardown.sh) when winners are announced or rights expire.

## 7. After the submission

First establish rights and cost for official-match scouting separately from private practice analysis. Test repeated use with analysts, comparing preparation effort and report quality on equivalent tasks. Learn where notes need to go. Design customer isolation, access controls and audit records before accepting any private practice data. Private matches must never influence another customer's comparisons.

Consider incremental imports, exclusion reasons, versioned outputs and contract tests as needs emerge. The original [grid-minion](https://github.com/Iznardo/grid-minion) and [gridExtractor](https://github.com/Iznardo/gridExtractor) comparison is preserved in git history at the proposal revision. Those projects offer engineering ideas. Customer evidence should determine the architecture and next features.
