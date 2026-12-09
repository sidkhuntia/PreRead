# Design and product decisions

Append new decisions at the top. Format: date, decision, reason.

## 2026-12-09
- **Primary user is Cloud9 staff (GC first).** Chosen by the owner. GC data is current and 5 Hz precise; VCT 2025 data is used for league-wide training and the Cloud9 mirror, flagged as low precision.
- **Solo build, no agent-proposed timelines.** Owner preference. Plan keeps ordering (gates, thin slice, depth, packaging) without dates.
- **Local-first, commercial-minded architecture.** Data and derived tables stay local for the licence. The code is structured (package, API, separate frontend) so a hosted multi-team product is possible later.
- **Map visuals default to outlines rebuilt from player positions.** Avoids Riot art and policy risk. Official minimap overlay stays optional and local.
- **Evidence-first UI.** Every number shows counts, a league comparison and the rounds behind it. Reason: judges include ML engineers and non-specialists; coaches need to trust it.
- **Visual rules.** No left accent stripe cards, no em dashes, Material 3 guidance. Reason: owner preference, avoids generic AI look.
