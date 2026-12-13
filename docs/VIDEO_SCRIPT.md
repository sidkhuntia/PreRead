# Video script: under 3 minutes

Story line: **Know their habits. Find your own tells.**

One finding: Cloud9 Game Changers on Lotus, attacking. The Viper smoke wall is read first the way an opponent's analyst would read it, checked against other teams and against later games, then turned on ourselves in Mirror, where the Audit asks two questions separately: "Do you repeat it?" and "Is it followed by one site?". Audience: judges who do not play VALORANT. The voiceover below is about 320 words, about 2:10 at a relaxed pace, which leaves room for pauses and stays under 3:00. Every number comes from `docs/gates/lotus_case.md`, which has the command to reproduce it.

## Rules for this video

- Every number spoken is on screen at that moment and matches `docs/gates/lotus_case.md`. If the screen differs from that file, fix the screen or cut the line. Do not use the earlier "66 of 76" figure or the old screenshots in `docs/screens/`.
- Real data appears only as aggregates: counts, rates, ranges. No event-level rows, no raw files, no real replay frames, no real round lists. Keep every round list collapsed or off screen in the real-data shots.
- The Brief and the Audit show only the backend's `repeated` and `sequence.validated` flags (true is held, false is not held, null is not checked). The web app adds no rule or threshold of its own (`web/src/brief.ts`). The Audit tiles therefore equal the `lotus_case.md` counts (7 of 13 setups repeat), but the video does not need them. Speak only the verdict wording for the one setup on screen.
- No sequence view and no attack-destination claim for this team. Cloud9 GC has no sequence evidence (0 of 18 placements carry one), Gate 5 found no sequence it could test on later games, and the video suggests none.
- No "Last 10 to 20 seconds" panel: it is a map-level result, not a Cloud9 result, and there is no time for it.
- Before any replay is clicked, cut to the synthetic demo (`cd web && pnpm demo`, "Synthetic demo data" badge visible). The click happens there, never on real data.
- Do not mention the judges' build unless it is deployed and tested. If it is, say only that it serves aggregates and has no replay.
- No password, no judge URL, no Riot or broadcast footage.
- Do not describe PreRead as evaluated or validated by coaches or analysts. It has not been.

## Recording setup

- Browser window 1280 x 800, default zoom.
- Real-data shots (1 to 5): API running on the real cache, team Cloud9 GC, map Lotus, side Attack. Beats 2 to 4 read from the Brief finding and its "Show the evidence" panel; beat 5 from Mirror, Audit view.
- The Brief ranks its findings by its own score, and the Audit orders setups by verdict, then repeat rate, and lists six until "Show all" is pressed. If the Viper wall is not first in either, select its card (in the Audit, press "Show all" first) or open it from "All placements", and say nothing about ranking.
- Synthetic shot (6): the public demo or `pnpm demo`, badge visible.
- Record the voiceover separately, read aloud once; trim breaths. Captions on for the whole video.

## Shots

| Beat | On screen |
|---|---|
| 1 | Title card "PreRead", then the team and map selected, the Brief open, nothing else. |
| 2 | The Viper Toxic Screen finding: "Used in 42 of 76 attack rounds", 7 games, the range bracket 44 to 66 percent, the "Placed before the round" badge. Then open "Show the evidence". |
| 3 | In the evidence panel, the three comparison lines: all other teams 2.1 percent of 6,933 rounds; other teams that had this agent 4.7 percent of 3,201 rounds; comparable teams in the same competitions 0.0 percent of 33 rounds. The 33 is a small sample and is said aloud. |
| 4 | The later-games line in the same panel: "Later games kept aside: 10 of 20 rounds over 2 games" and "Held on later games". Round lists collapsed. |
| 5 | Mirror on Cloud9, Audit view, the same setup, two columns. "Do you repeat it?" with "Repeats, and held on later games". "Is it followed by one site?" with "No chain of casts including this setup was followed by one site often enough." |
| 6 | Hard cut to the synthetic demo, badge visible, then open a replay from there. |
| 7 | Limits text, then the end card with the repo link. |

## Voiceover (about 320 words)

Before a match, an analyst wants two answers. What does this team keep doing? And what are we giving away ourselves? PreRead answers both. Know their habits. Find your own tells.

Here is Cloud9 Game Changers, attacking on Lotus, over seven games. Their Viper put the same smoke wall, from the same spot, aimed the same way, in 42 of 76 rounds. That is 55 percent, with a range of 44 to 66 percent. Most of those walls go down before the round clock starts.

Is that just where everyone puts it? Across all other teams on this map and side, that spot shows up in 2 percent of rounds. Among other teams that had a Viper, 4.7 percent: 149 of 3,201 rounds. Comparable teams in the same competitions: none in 33 rounds, but that is a small sample, so we lean on the 4.7.

Does it last? PreRead found the habit in the first five games, then counted only the later games it kept aside. In those two games it appears in 10 of 20 rounds, and PreRead marks it as held on later games.

So this is a habit: repeated, unusual, and still there later. It is not a forecast. PreRead shows where the smoke was cast and aimed, not where it landed.

Now turn it around. Mirror shows our own habits the way an opponent would read them. Same setup, two questions, asked separately. Do you repeat it? Yes, and it held on later games. Is it followed by one site? No chain of casts including it was followed by one site often enough. A habit is easy to read. It is not automatically a tell, and PreRead will not call it one.

So the decision is ours: change the habit, or keep it and prepare a second plan.

Our public demo is synthetic and labelled, because real match data cannot be shown in public. Round lists open in a 2D replay there.

Know their habits. Find your own tells.

## Before recording

- Rerun the script in `docs/gates/lotus_case.md`. If a number changed, change the voiceover, the shot table and the numbers table together.
- Check each beat's screen exists and shows the values in `lotus_case.md`: the Brief finding, the evidence panel with the three comparison lines, the later-games line and the Audit view for this setup. Do not record a beat until its screen matches.
- Check the Audit wording on screen for this setup. The voiceover says "held on later games" for repetition and "no chain of casts including it was followed by one site often enough" for the site question. If the screen says anything else, change the line to match the screen.
- Check the word count of the voiceover stays under 350 and time a read-through: it must come in under 2:45 with pauses.

## If a screen is missing or the evidence is weak

Cut the line, do not improvise a replacement. Cut lists:

- Placement no longer clears the strictest baseline: say so on screen, show PreRead hiding it, and move to the next placement that clears it. Rewrite the numbers from `lotus_case.md`.
- No later-games check on screen: cut the whole "Does it last?" paragraph and the sentence that begins "So this is a habit", and say "repeated and unusual".
- Same-event peer figure not on screen: cut that sentence and the words "so we lean on the 4.7".
- Audit not on screen: cut the two questions and the "Do you repeat it" lines, and keep the decision sentence only if Mirror itself is on screen. If Mirror is not on screen, do not record. It is the second half of the story.

## Numbers (all from `docs/gates/lotus_case.md`)

| Figure | Value |
|---|---|
| Viper Toxic Screen, Cloud9 GC, Lotus attack | 42 of 76 rounds, 7 games, 55.3 percent, range 44.1 to 65.9 percent |
| League baseline (all other teams, this map and side) | 149 of 6,933 rounds, 2.1 percent |
| Agent-eligible baseline (other teams that had a Viper) | 149 of 3,201 rounds, 4.7 percent |
| Same-event peer baseline | 0 of 33 rounds, thin, not relied on |
| Later games (the last 2 of 7) | 10 of 20 rounds, 50.0 percent. The range (29.9 to 70.1 percent) is in `lotus_case.md`, not on screen and not spoken |
| Whole Cloud9 GC Lotus attack brief | 18 placements, 13 distinctive, 7 repeated in later games, 0 with a sequence |

Not used anywhere in the video: the earlier "66 of 76 rounds (87 percent)" figure, which the current endpoint does not reproduce, the Audit's summary tiles, the map-level destination model, and any Gate 5 rate.

## Spoken-style notes

- Say "range" not "confidence interval", and "later games" not "held-out"; the screen says "later games".
- Say "habit" for repetition and "tell" only for destination evidence. There is none for this team, so "tell" appears in the tagline and in the closing Audit line that says a habit is not automatically a tell.
- Say "teams that had a Viper" for the agent-eligible baseline, "same competitions" for the peer baseline, and "league baseline" for the pooled figure.
- Seven games is below the 8-game minimum used for the Gate 5 checks. Do not quote Gate 5 rates as results for this team.

## Limits text (final shot)

Cast position, not where the utility lands (landing only for 6 abilities). Seven games on this map, and a two-game later check. Same-event peer sample is small. Repetition, not destination: no sequence evidence for this team. Past rounds, not a live warning. No VOD sync. The public replay is synthetic. Not endorsed by Riot Games, Cloud9, GRID or JetBrains.
