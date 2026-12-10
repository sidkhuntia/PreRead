# Video script: 3 minutes

Audience: judges who are not VALORANT specialists. One idea: a team's habits show in where it puts its utility, and PreRead counts them, compares them with everyone else, and says when it cannot tell. All numbers are from the real data on the owner's machine; record from the real UI (API running), not demo mode, except shot 8.

Recording setup: 1280 x 800 browser window, API running, League "Game Changers NA", Season 2026. Aggregate screens only; do not open any event-level data.

| Time | Screen to record | Voiceover |
|---|---|---|
| 0:00 to 0:15 | Title card, then the app on the "Rehearsed placements" tab, Cloud9 GC, Lotus, Attack, nothing selected | "In VALORANT, teams practise where they place their abilities. Scouts watch hours of video to find those habits. PreRead counts them from the match data." |
| 0:15 to 0:50 | State 1: pin 1 selected, "Viper Toxic Screen". Point at the counts, the team bar (87 percent) and the league bar (2 percent). Show the "Placed before the round" badge | "This is Cloud9 Game Changers on Lotus. Their Viper puts the same smoke wall from the same spot in 66 of 76 attack rounds, across 7 games. Other teams do it in 2 percent of rounds. That is a habit, and it happens in the buy phase, before the round starts." |
| 0:50 to 1:10 | Same screen: hover the interval text "77 percent to 93 percent", then scroll to "Rounds to watch" | "Every number carries its counts, a confidence interval, and the exact rounds behind it, so a coach can check us in the video." |
| 1:10 to 1:25 | Toggle "Hide spots most teams use" off, then on | "Many spots are just popular. We compare each placement with every other team and hide the common ones by default." |
| 1:25 to 1:55 | State 2: tab "Last 10 to 20 seconds", Lotus, site 1 selected, the verdict box visible | "We also ask what showed up in the last 10 to 20 seconds before an attack reached a site. On Lotus this beats guessing from the map's usual split on held-out games. This is evidence from past rounds, not a live warning." |
| 1:55 to 2:10 | State 3: same tab, switch map to Bind, so the "No reliable tell on this map" box shows | "On Bind it does not hold up, so the tool says no reliable tell. We would rather show that than a pattern that is not there." |
| 2:10 to 2:35 | State 4: tab "Change Radar", Ghost Gaming, Haven, Attack, Kickoff 2026 against Split 1 2026. Show the "Window too thin" box, the New list and the Dropped list | "Change Radar shows what a team started and stopped doing between two splits. Fifteen new placements, three dropped. The earlier window is only 24 rounds, so the tool flags it as thin. Treat it as a lead." |
| 2:35 to 2:55 | State 5: click "Mirror on Cloud9", pick Cloud9 (VCT 2025), Lotus, Attack. Show the banner and the "1 Hz positions" badge | "Flip it around: this is what an opponent can read about Cloud9. For the 2025 pro season the data is recorded once per second, so we label it, and treat it with more caution." |
| 2:55 to 3:00 | Closing card with the limits line | "PreRead tells you what is rehearsed, what changed, and when it cannot tell." |

## UI states to record, exactly

1. Scout tab, Cloud9 GC, Lotus, Attack, pin 1 selected (Viper Toxic Screen), "Hide spots most teams use" on.
2. Same screen with "Rounds to watch" scrolled into view.
3. Same screen with the toggle off, then on again.
4. "Last 10 to 20 seconds", Cloud9 GC, Lotus, "Held-out check passed" box, Site 1 selected, row 1 selected.
5. "Last 10 to 20 seconds", Bind (any team): "No reliable tell on this map".
6. "Change Radar", Ghost Gaming, Haven, Attack, Kickoff 2026 as reference and Split 1 2026 as current: thin-window box, New and Dropped lists, one New row selected.
7. Mirror on Cloud9, "Cloud9 (45 games)", Lotus, Attack: banner with the 1 Hz badge.
8. Optional, for the "judges can run it" line: a terminal with `npm run demo` and the page showing the "Synthetic demo data" badge.

Check before recording: the numbers on screen match the voiceover (66 of 76, 87 percent, 2 percent, 15 new, 3 dropped, 24 rounds). If the cache is rebuilt they may move; update the script, not the screen.

## Honest limits line (on the closing card)

1 Hz positions for VCT 2025. Cast position only, not where the utility lands (landing only for 6 abilities). Sites are numbered, not named. Few games per team. Past rounds, not a live warning. VOD sync is not built.
