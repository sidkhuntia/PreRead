# Gate 5: fair baselines, held-out persistence, utility sequences

Population: every team and map with at least 8 games (134 pairs), both sides, all events, 1 Hz and 5 Hz feeds together. Aggregate counts only; no team or game is named.

## Baselines (all placements)

- Placements: 6359. Distinctive against the league rate alone: 5041 (79%). Distinctive against the strictest of league, agent-eligible and same-competition peer rates: 3925 (62%).
- Median league / eligible / peer rate: 0.005 / 0.009 / 0.008. Peer rate unavailable for 57 placements (an event name was missing).
- The eligible and peer rates are higher than the league rate because they leave out teams that could not have cast the ability (wrong agent) and other competitions. A placement now has to beat the highest.

## Held-out persistence (discover on earlier games, count on later games)

- Placements with a held-out count: 4129 of 6359 (65%). The rest have fewer than 3 games, tied start times, or no matching spot in the earlier games.
- Seen again in at least one later round: 1556 (38%). Marked repeated (lower end of the later-rounds interval above every baseline): 688 (17%).
- Pooled later-round rate 0.035 against mean rate on all games 0.066: the drop is the selection effect that the held-out count removes from the claim.
- Of the 2643 distinctive placements with a held-out count, 977 were seen again and 650 are marked repeated.

## Sequences (attacking, pairs and triples, followed by the planted site)

- (Team, map) pairs with a chronological split: 134. Hypotheses tested after the support rule: 306.
- Placements carrying a sequence: 11. Distinct sequence rows attached: 11.
- Validated on later games: 0; tested and not confirmed: 0; not testable (fewer than 3 later rounds with the sequence): 11.
- Null control: site labels shuffled across the team's planted rounds, 3 shuffles per pair. 3 of 402 runs produced any finding (1%). The Holm-adjusted rule targets at most 5% of runs.

Honest limit: sequences describe where the spike went after these utility spots in past rounds. They are not a forecast, and rounds within one game are not independent, so game support and the later-games check carry the weight.
