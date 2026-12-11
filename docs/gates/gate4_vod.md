# Gate 4: VOD

Status: **closed, dropped (12 Dec 2026)**. The owner decided PreRead will not embed or sync VOD. Evidence round lists open in the built-in 2D replay (Replay & Stats tab). The notes below are kept as history.

What was checked: web search for sample GC NA 2026 matches (Cloud9 GC vs FlyQuest Red, Kickoff 2026 matches). Strafe, VLR and The Spike list the matches, and Strafe says its Stage 1 and 2 matches are streamed on strafe.com, Twitch and YouTube. No search result showed a public full-match VOD link for any sampled match, and VOD availability per match could not be confirmed from search alone.

Not checked: whether maps are separable in a VOD, and whether one sync point per map holds within 3 s through tactical pauses.

Prepared: `scripts/gates/gate4_vod_sheet.py` writes a local sheet (cache, not committed) of round freeze-end offsets for 5 sample series (2972877, 2972883 and 2972926 are Cloud9 GC; 2888824 and 2888826 are Kickoff 2026). The owner compares these against the video. See the ACTION note in Notes (projects/preread).
