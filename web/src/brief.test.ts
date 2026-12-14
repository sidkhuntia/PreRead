import { describe, expect, it } from "vitest";
import {
  assessRepetition, auditRows, baselineOf, chainLaterSentence, chainOf, chainSentence, checkOf, curateRounds, habitSentence,
  rankFindings, repetitionSentence, summariseAudit,
} from "./brief";
import { demoCloud9Placements, demoOpponentPlacements, demoPlacementsFor, type Placement, type RoundRef, type SequenceEvidence } from "./data";

const ref = (gameId: string, round: number): RoundRef => ({ game: gameId, gameId, seriesId: "s", round, clock: "0:06", clockMs: 6000 });

function placement(over: Partial<Placement> = {}): Placement {
  return {
    id: 1, label: "Viper Toxic Screen", agent: "Viper", ability: "Toxic Screen", agentSlug: "viper", abilitySlug: "toxic-screen",
    side: "Attack", x: 40, y: 40, aim: null, casts: 12, games: 3, rounds: 12, buyPhase: false, landing: "aim only",
    teamHits: 12, teamTrials: 30, leagueRate: 0.14, interval: [0.25, 0.58], distinctive: true, leadSeconds: null, visibleFrom: null,
    roundRefs: [ref("g1", 1), ref("g2", 2)], ...over,
  };
}

const seq = (over: Partial<SequenceEvidence> = {}): SequenceEvidence => ({
  label: "Dark Cover then Toxic Screen", hits: 8, rounds: 10, site: 2, teamRate: 0.4, validated: true, adjustedP: 0.01,
  later: { hits: 3, rounds: 4, games: 1 }, members: [1, 2], roundRefs: [], ...over,
});

describe("rankFindings", () => {
  it("never returns more than three and drops what the backend did not mark distinctive", () => {
    const items = [
      placement({ id: 1 }),
      placement({ id: 2, agentSlug: "sova", abilitySlug: "recon", teamHits: 9, interval: [0.17, 0.48], leagueRate: 0.06 }),
      placement({ id: 3, agentSlug: "omen", abilitySlug: "dark-cover", leagueRate: 0.05, interval: [0.2, 0.5] }),
      placement({ id: 4, agentSlug: "kj", abilitySlug: "alarm", leagueRate: 0.04, interval: [0.2, 0.5] }),
      placement({ id: 5, agentSlug: "jett", abilitySlug: "dash", distinctive: false }),
    ];
    const f = rankFindings(items);
    expect(f.length).toBeLessThanOrEqual(3);
    expect(f.map((x) => x.placement.id)).not.toContain(5);
  });

  it("does not pad when fewer qualify", () => {
    expect(rankFindings([placement({ distinctive: false })])).toEqual([]);
    expect(rankFindings([placement()])).toHaveLength(1);
  });

  it("adds no thresholds of its own: the backend flag decides, not game counts or rate gaps", () => {
    expect(rankFindings([placement({ games: 1 })])).toHaveLength(1);
    expect(rankFindings([placement({ peerRate: 0.3 })])).toHaveLength(1);
    expect(rankFindings([placement({ peerRate: 0.3, distinctive: false })])).toEqual([]);
  });

  it("a baseline that could not be built is not a zero baseline", () => {
    expect(rankFindings([placement({ leagueRate: null })])).toEqual([]);
    const f = rankFindings([placement({ leagueRate: null, eligibleRate: 0.18 })]);
    expect(f).toHaveLength(1);
    expect(f[0].baseline).toBe(0.18);
  });

  it("ranks a held chain above a bigger plain habit", () => {
    const plain = placement({ id: 1, agentSlug: "a", abilitySlug: "a", teamHits: 14, interval: [0.3, 0.62] });
    const withChain = placement({ id: 2, agentSlug: "b", abilitySlug: "b", teamHits: 11, interval: [0.22, 0.52], sequence: seq() });
    const [first] = rankFindings([plain, withChain]);
    expect(first.placement.id).toBe(2);
    expect(first.kind).toBe("chain");
  });

  it("keeps one finding per agent and ability", () => {
    expect(rankFindings([placement({ id: 1 }), placement({ id: 2, x: 60 })])).toHaveLength(1);
  });

  it("shows a chain on one finding only, so it is not counted twice", () => {
    const shared = seq({ members: [1, 2] });
    const a = placement({ id: 1, agentSlug: "a", abilitySlug: "a", teamHits: 14, interval: [0.3, 0.62], sequence: shared });
    const b = placement({ id: 2, agentSlug: "b", abilitySlug: "b", teamHits: 11, interval: [0.22, 0.52], sequence: shared });
    const [first, second] = rankFindings([b, a]);
    expect(first.placement.id).toBe(1);
    expect(first.chain?.seq.label).toBe("Dark Cover then Toxic Screen");
    expect(second.placement.id).toBe(2);
    expect(second.chain).toBeNull();
    expect(second.kind).toBe("habit");
    expect(second.chainElsewhere).toBe(1);
    const rows = auditRows([a, b]);
    const s = summariseAudit([a, b], rows);
    expect(s.chains).toBe(1);
    expect(s.chainsHeld).toBe(1);
    expect(rows.filter((r) => r.chain).length).toBe(1);
  });

  it("tells the synthetic Rivals story: the held chain leads, the common cover is left out", () => {
    const f = rankFindings(demoPlacementsFor("demo-opp", "attack"));
    expect(f.map((x) => x.placement.label)).toEqual(["Viper Toxic Screen", "Sova Recon Bolt"]);
    expect(f[0].kind).toBe("chain");
    expect(f[0].chain?.check).toBe("held");
    expect(f[1].chain?.check).toBe("not-held");
    expect(rankFindings(demoPlacementsFor("demo-opp", "defense")).map((x) => x.placement.label)).toEqual(["Killjoy Alarmbot", "Viper Snake Bite"]);
  });
});

describe("curateRounds", () => {
  it("takes one round per game before a second from any game", () => {
    const refs = [ref("g1", 1), ref("g1", 2), ref("g1", 3), ref("g2", 5), ref("g3", 9), ref("g3", 10)];
    const picks = curateRounds(refs);
    expect(picks).toHaveLength(3);
    expect(new Set(picks.map((r) => r.gameId))).toEqual(new Set(["g1", "g2", "g3"]));
  });

  it("puts the newest game first and fills from one game when there is only one", () => {
    expect(curateRounds([ref("100", 1), ref("200", 1)])[0].gameId).toBe("200");
    const one = curateRounds([ref("g1", 1), ref("g1", 2), ref("g1", 3), ref("g1", 4), ref("g1", 5)]);
    expect(one).toHaveLength(3);
    expect(new Set(one.map((r) => r.round)).size).toBe(3);
  });

  it("handles empty lists", () => {
    expect(curateRounds([])).toEqual([]);
  });
});

describe("verdicts come from the backend", () => {
  it("maps true, false and null to held, not held and unchecked", () => {
    expect(checkOf(true)).toBe("held");
    expect(checkOf(false)).toBe("not-held");
    expect(checkOf(null)).toBe("unchecked");
    expect(checkOf(undefined)).toBe("unchecked");
  });

  it("a chain verdict ignores how many rounds or what share it has", () => {
    expect(chainOf(placement())).toBeNull();
    expect(chainOf(placement({ sequence: seq({ hits: 3, rounds: 3, validated: false }) }))?.check).toBe("not-held");
    expect(chainOf(placement({ sequence: seq({ hits: 1, rounds: 10, validated: true }) }))?.check).toBe("held");
    expect(chainOf(placement({ sequence: seq({ hits: 9, rounds: 10, validated: null }) }))?.check).toBe("unchecked");
  });

  it("a setup's repeat verdict is the backend's, whatever the held-out counts say", () => {
    expect(assessRepetition(placement({ repeated: true, heldOut: { hits: 0, rounds: 10, games: 1 } })).check).toBe("held");
    expect(assessRepetition(placement({ repeated: false, heldOut: { hits: 9, rounds: 10, games: 2 } })).check).toBe("not-held");
    expect(assessRepetition(placement({ repeated: null, heldOut: { hits: 9, rounds: 10, games: 2 } })).check).toBe("unchecked");
    expect(assessRepetition(placement({ games: 1 })).check).toBe("unchecked");
  });

  it("separates a repeated wall from a weaker setup without inferring a destination", () => {
    const haunt = demoCloud9Placements.find((p) => p.abilitySlug === "haunt")!;
    expect(assessRepetition(haunt).check).toBe("not-held");
    expect(chainOf(haunt)).toBeNull();
    const toxic = demoCloud9Placements.find((p) => p.abilitySlug === "toxic-screen")!;
    expect(assessRepetition(toxic).check).toBe("held");
    expect(chainOf(toxic)).toBeNull();
    const trap = demoCloud9Placements.find((p) => p.abilitySlug === "trapwire")!;
    expect(assessRepetition(trap).check).toBe("held");
    expect(chainOf(trap)).toBeNull();
  });
});

describe("baselines", () => {
  it("beats the strictest baseline and carries the rounds behind it", () => {
    expect(baselineOf(placement({ peerRate: 0.2 }))).toMatchObject({ label: "Comparable teams, same competitions", rate: 0.2 });
    const b = baselineOf(placement({ eligibleRate: 0.18, peerRate: 0.1, baselineRounds: { league: 640, eligible: 410, peer: 220 } }));
    expect(b).toEqual({ rate: 0.18, label: "Other teams with this agent", rounds: 410 });
    expect(baselineOf(placement({ peerRate: undefined }))).toMatchObject({ label: "All other teams, any agent", rate: 0.14 });
    expect(baselineOf(placement({ peerRate: 0.5 })).rate).toBe(0.5);
  });

  it("keeps a missing rate missing", () => {
    expect(baselineOf(placement({ leagueRate: null }))).toEqual({ rate: null, label: "All other teams, any agent", rounds: null });
    const snake = demoOpponentPlacements.concat(demoCloud9Placements).find((p) => p.peerRate === null)!;
    expect(baselineOf(snake)).toMatchObject({ rate: 0.05, label: "Other teams with this agent", rounds: 330 });
    expect(habitSentence(placement({ leagueRate: null }))).toContain("No other-team comparison was available.");
  });
});

describe("audit summary", () => {
  it("separates repetition from the chain and counts each chain once", () => {
    const attack = demoPlacementsFor("demo-opp", "attack");
    const rows = auditRows(attack);
    const s = summariseAudit(attack, rows);
    expect(rows[0].placement.abilitySlug).toBe("toxic-screen");
    expect(s.setups).toBe(2);
    expect(s.repeatHeld).toBe(1);
    expect(s.repeatNotHeld).toBe(1);
    expect(s.repeatUnchecked).toBe(0);
    expect(s.chains).toBe(2);
    expect(s.chainsHeld).toBe(1);
    expect(s.chainsNotHeld).toBe(1);
    expect(s.hidden).toBe(1);
    expect(s.headline).toContain("cleared the comparison again on later games");
    const defense = demoPlacementsFor("demo", "defense");
    const d = summariseAudit(defense, auditRows(defense), "Defense");
    expect(d.chains).toBe(0);
    expect(d.repeatHeld).toBe(1);
    expect(d.repeatUnchecked).toBe(1);
    expect(d.headline).toBe("1 setup repeats and cleared the comparison again on later games. Chains that lead to a site are only checked for attacks.");
  });

  it("says when a chain failed or could not be checked, never that it held", () => {
    const failed = [demoOpponentPlacements[1]];
    expect(summariseAudit(failed, auditRows(failed)).headline).toContain("did not clear the comparison again on later games");
    const unchecked = [placement({ sequence: seq({ validated: null, later: null }) })];
    const s = summariseAudit(unchecked, auditRows(unchecked));
    expect(s.chainsHeld).toBe(0);
    expect(s.headline).toContain("too few rounds to check");
    const noVerdict = [placement()];
    expect(summariseAudit(noVerdict, auditRows(noVerdict)).headline).toBe("No setup is confirmed as clearing the comparison again. 1 setup could not be checked on later games.");
    const notHeld = [placement({ repeated: false })];
    expect(summariseAudit(notHeld, auditRows(notHeld)).headline).toBe("Nothing here is confirmed as clearing the comparison again.");
  });

  it("reviews the chain's planted rounds unless the chain failed", () => {
    const planted = [ref("g9", 4)];
    const held = auditRows([placement({ sequence: seq({ roundRefs: planted }) })]);
    expect(held[0].refs).toEqual(planted);
    const failed = auditRows([placement({ sequence: seq({ roundRefs: planted, validated: false }) })]);
    expect(failed[0].refs).toEqual(failed[0].placement.roundRefs);
  });
});

describe("copy", () => {
  it("states counts first, with the baseline's rounds, and never uses an em dash", () => {
    const p = demoOpponentPlacements[0];
    expect(habitSentence(p)).toBe("Used in 12 of 30 attack rounds (40%). Comparable teams, same competitions: 20% of 220 rounds.");
    const chain = chainOf(p)!;
    const dash = String.fromCharCode(8212);
    for (const text of [habitSentence(p), repetitionSentence(p), chainSentence(chain, "Site B"), chainLaterSentence(chain, "Site B")]) {
      expect(text).not.toContain(dash);
    }
  });

  it("describes the chain and the planted rounds against the team's own plant share, without predicting", () => {
    const chain = chainOf(demoOpponentPlacements[0])!;
    const text = chainSentence(chain, "Site B");
    expect(text).toContain("After Dark Cover then Toxic Screen");
    expect(text).toContain("planted on Site B in 10 of 12 planted rounds with this chain (83%)");
    expect(text).toContain("plants on Site B 40% of the time");
    expect(chainLaterSentence(chain, "Site B")).toBe("Cleared the comparison again on later games. 5 of 6 planted rounds with the chain over 1 later game went to Site B.");
    expect(text).not.toMatch(/predict|will |going to|expect/i);
    expect(chainSentence(chainOf(placement({ sequence: seq({ teamRate: null }) }))!, "Site B")).not.toContain("plants on");
  });

  it("separates not held from not checked", () => {
    const failed = chainOf(demoOpponentPlacements[1])!;
    expect(chainLaterSentence(failed, "Site B")).toContain("Did not clear the comparison again on later games.");
    const thin = chainOf(placement({ sequence: seq({ validated: null, later: { hits: 1, rounds: 2, games: 1 } }) }))!;
    expect(chainLaterSentence(thin, "Site B")).toBe("Too few later rounds to check. 1 of 2 planted rounds with the chain over 1 later game went to Site B.");
    const none = chainOf(placement({ sequence: seq({ validated: null, later: null }) }))!;
    expect(chainLaterSentence(none, "Site B")).toContain("Could not check");
    expect(repetitionSentence(placement({ repeated: null, heldOut: null }))).toContain("Later games could not be checked");
    expect(repetitionSentence(demoOpponentPlacements[0])).toBe("Cleared the comparison again on later games. It appeared in 6 of 10 rounds (60%) over 1 later game.");
  });
});
